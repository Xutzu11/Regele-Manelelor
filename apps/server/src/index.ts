import dotenv from 'dotenv';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();
import {
  CreateRoomPayloadSchema,
  JoinRoomPayloadSchema,
  KickPlayerPayloadSchema,
  ReconnectPayloadSchema,
  SubmitGuessPayloadSchema,
  SubmitOptionPayloadSchema,
  UpdateSettingsPayloadSchema,
  UsePowerUpPayloadSchema,
  type JoinSuccessData,
  type RoomActionAck,
} from '@regele/shared';
import { CatalogRepository, initDatabase } from './db/index.js';
import { AudioPreviewResolver } from './services/audioResolver.js';
import { RoomManager } from './game/RoomManager.js';
import type { GameRoom } from './game/GameRoom.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

function getLocalLanIp(): string | null {
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return null;
}

async function main() {
  const appDb = initDatabase();
  const catalog = new CatalogRepository(appDb);
  const resolver = new AudioPreviewResolver();

  const fastify = Fastify({ logger: false });
  await fastify.register(cors, { origin: true });

  const io = new SocketIOServer(fastify.server, {
    cors: { origin: true, credentials: true },
    pingInterval: 10_000,
    pingTimeout: 20_000,
  });

  const broadcastRoomState = (room: GameRoom) => {
    for (const player of room.getPlayers()) {
      if (!player.socketId || !player.isConnected) continue;
      io.to(player.socketId).emit('room:state', room.getSnapshotForPlayer(player.id));
    }
  };

  const roomManager = new RoomManager(catalog, resolver, {
    onBroadcastState: broadcastRoomState,
    onToast: (roomCode, payload) => {
      io.to(`room:${roomCode}`).emit('room:toast', payload);
    },
    onPlayerFeedback: (socketId, evaluation) => {
      io.to(socketId).emit('guess:feedback', evaluation);
    },
  });

  // REST Endpoints
  fastify.get('/api/health', async () => ({
    ok: true,
    songs: catalog.getTotalActiveSongs(),
    activeRooms: roomManager.getActiveRoomCount(),
    lanIp: getLocalLanIp(),
  }));

  fastify.get('/api/playlists', async () => ({
    playlists: catalog.getPlaylists(),
    totalSongs: catalog.getTotalActiveSongs(),
  }));

  fastify.get('/api/rooms/:code', async (req, reply) => {
    const { code } = req.params as { code: string };
    const room = roomManager.getRoom(code);
    if (!room) {
      return reply.code(404).send({ exists: false, error: 'Camera nu există.' });
    }
    return {
      exists: true,
      code: room.code,
      phase: room.getPhase(),
      playerCount: room.getConnectedCount(),
    };
  });

  // Serve built web frontend in production
  const webDistPath = path.resolve(
    process.cwd().endsWith(path.join('apps', 'server'))
      ? path.join(process.cwd(), '..', 'web', 'dist')
      : path.join(process.cwd(), 'apps', 'web', 'dist')
  );

  if (fs.existsSync(webDistPath)) {
    await fastify.register(fastifyStatic, {
      root: webDistPath,
      prefix: '/',
    });
    fastify.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.code(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  // Socket.IO realtime events
  io.on('connection', (socket) => {
    socket.on('room:create', (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
      const parsed = CreateRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Introdu un nume valid (1-20 caractere).' });
      }

      const room = roomManager.createRoom();
      const added = room.addPlayer(socket.id, parsed.data.playerName, parsed.data.avatar, true);
      if ('error' in added) {
        return ack?.({ ok: false, error: added.error });
      }

      roomManager.bindSocket(socket.id, room.code);
      socket.join(`room:${room.code}`);
      ack?.({
        ok: true,
        data: {
          roomCode: room.code,
          playerId: added.player.id,
          sessionToken: added.player.sessionToken,
        },
      });
    });

    socket.on('room:join', (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
      const parsed = JoinRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Cod cameră sau nume invalid.' });
      }

      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room) {
        return ack?.({ ok: false, error: 'Nu am găsit nicio cameră cu acest cod.' });
      }

      // Attempt session reconnect first if token provided
      if (parsed.data.sessionToken) {
        const reconnected = room.reconnectPlayer(socket.id, parsed.data.sessionToken);
        if (reconnected) {
          if (reconnected.replacedSocketId) {
            roomManager.unbindSocket(reconnected.replacedSocketId);
            const oldSock = io.sockets.sockets.get(reconnected.replacedSocketId);
            oldSock?.leave(`room:${room.code}`);
            io.to(reconnected.replacedSocketId).emit('room:session-replaced', {
              roomCode: room.code,
            });
          }
          roomManager.bindSocket(socket.id, room.code);
          socket.join(`room:${room.code}`);
          return ack?.({
            ok: true,
            data: {
              roomCode: room.code,
              playerId: reconnected.player.id,
              sessionToken: reconnected.player.sessionToken,
            },
          });
        }
      }

      const added = room.addPlayer(socket.id, parsed.data.playerName, parsed.data.avatar, false);
      if ('error' in added) {
        return ack?.({ ok: false, error: added.error });
      }

      roomManager.bindSocket(socket.id, room.code);
      socket.join(`room:${room.code}`);
      ack?.({
        ok: true,
        data: {
          roomCode: room.code,
          playerId: added.player.id,
          sessionToken: added.player.sessionToken,
        },
      });
    });

    socket.on('room:reconnect', (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
      const parsed = ReconnectPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Sesiune invalidă.' });

      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room) return ack?.({ ok: false, error: 'Camera s-a închis.' });

      const reconnected = room.reconnectPlayer(socket.id, parsed.data.sessionToken);
      if (!reconnected) return ack?.({ ok: false, error: 'Sesiunea a expirat.' });

      if (reconnected.replacedSocketId) {
        roomManager.unbindSocket(reconnected.replacedSocketId);
        const oldSock = io.sockets.sockets.get(reconnected.replacedSocketId);
        oldSock?.leave(`room:${room.code}`);
        io.to(reconnected.replacedSocketId).emit('room:session-replaced', {
          roomCode: room.code,
        });
      }

      roomManager.bindSocket(socket.id, room.code);
      socket.join(`room:${room.code}`);
      ack?.({
        ok: true,
        data: {
          roomCode: room.code,
          playerId: reconnected.player.id,
          sessionToken: reconnected.player.sessionToken,
        },
      });
    });

    socket.on('room:settings', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = UpdateSettingsPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Setări invalide.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.updateSettings(socket.id, parsed.data);
      ack?.(res);
    });

    socket.on('room:start', async (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = await room.startGame(socket.id);
      ack?.(res);
    });

    socket.on('room:next-round', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.skipReveal(socket.id);
      ack?.(res);
    });

    socket.on('room:return-lobby', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.returnToLobby(socket.id);
      ack?.(res);
    });

    socket.on('room:leave', () => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (room) socket.leave(`room:${room.code}`);
      roomManager.handleLeave(socket.id);
    });

    socket.on('room:kick', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = KickPlayerPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Jucător invalid.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.kickPlayer(socket.id, parsed.data.targetPlayerId);
      if (res.ok && res.kickedSocketId) {
        roomManager.unbindSocket(res.kickedSocketId);
        io.to(res.kickedSocketId).emit('room:kicked', { reason: 'Ai fost scos din cameră de gazdă.' });
        const kickedSocket = io.sockets.sockets.get(res.kickedSocketId);
        kickedSocket?.leave(`room:${room.code}`);
      }
      ack?.({ ok: res.ok, error: res.error });
    });

    socket.on('game:give-up', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.giveUp(socket.id);
      ack?.(res);
    });

    socket.on('game:guess', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = SubmitGuessPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Scrie numele piesei.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.submitGuess(socket.id, parsed.data.guess);
      ack?.({ ok: res.ok, error: res.error });
    });

    socket.on('game:powerup', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = UsePowerUpPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Power-up invalid.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.usePowerUp(socket.id, parsed.data.type, parsed.data.targetPlayerId);
      ack?.(res);
    });

    socket.on('game:option', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = SubmitOptionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Opțiune invalidă.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.submitOption(socket.id, parsed.data.option);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });

  await fastify.listen({ port: PORT, host: HOST });
  const lanIp = getLocalLanIp();
  console.log(`\n👑 Regele Manelelor Server pornit!`);
  console.log(`   Local:  http://localhost:${PORT}`);
  if (lanIp) {
    console.log(`   Wi-Fi:  http://${lanIp}:${PORT}`);
  }
  console.log(`   DB:     ${appDb.dbPath} (${catalog.getTotalActiveSongs()} piese active)\n`);
}

main().catch((err) => {
  console.error('Eroare pornire server:', err);
  process.exit(1);
});
