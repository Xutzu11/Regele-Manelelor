import type { Server as SocketIOServer } from 'socket.io';
import {
  CreateRoomPayloadSchema,
  DistributeSipsPayloadSchema,
  JoinRoomPayloadSchema,
  KickPlayerPayloadSchema,
  ReconnectPayloadSchema,
  SubmitGuessPayloadSchema,
  SubmitOptionPayloadSchema,
  SubmitRatingPayloadSchema,
  SubmitYearPayloadSchema,
  UpdateSettingsPayloadSchema,
  UsePowerUpPayloadSchema,
  type JoinSuccessData,
  type RoomActionAck,
} from '@regele/shared';
import { extractClientIp, hashClientIp } from '../game/DailyChallengeService.js';
import type { RoomManager } from '../game/RoomManager.js';
import {
  MAX_ACTIVE_ROOMS,
  MAX_ROOMS_PER_IP_PER_WINDOW,
  ROOM_CREATE_WINDOW_MS,
  type InMemoryRateLimiters,
} from '../http/security.js';

export function registerRoomSocket(
  io: SocketIOServer,
  roomManager: RoomManager,
  limiters: InMemoryRateLimiters
) {
  io.on('connection', (socket) => {
    const detachFromOtherRoom = (targetRoomCode?: string) => {
      const prevRoom = roomManager.getRoomForSocket(socket.id);
      if (prevRoom && prevRoom.code !== targetRoomCode) {
        socket.leave(`room:${prevRoom.code}`);
        roomManager.handleLeave(socket.id);
      }
    };

    const detachReplacedSocket = (roomCode: string, replacedSocketId: string | null) => {
      if (!replacedSocketId) return;
      roomManager.unbindSocket(replacedSocketId);
      const oldSock = io.sockets.sockets.get(replacedSocketId);
      oldSock?.leave(`room:${roomCode}`);
      io.to(replacedSocketId).emit('room:session-replaced', { roomCode });
    };

    socket.on(
      'room:create',
      (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
        const parsed = CreateRoomPayloadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return ack?.({ ok: false, error: 'Introdu un nume valid (1-20 caractere).' });
        }

        if (roomManager.getActiveRoomCount() >= MAX_ACTIVE_ROOMS) {
          return ack?.({
            ok: false,
            error: 'Serverul este ocupat momentan. Încearcă din nou într-un minut.',
          });
        }

        const clientIp = extractClientIp(
          socket.handshake.headers as Record<string, string | string[] | undefined>,
          socket.handshake.address
        );
        const ipKey = hashClientIp(clientIp);
        const now = Date.now();
        const recent = (limiters.roomCreateHits.get(ipKey) ?? []).filter(
          (ts) => now - ts < ROOM_CREATE_WINDOW_MS
        );
        if (recent.length >= MAX_ROOMS_PER_IP_PER_WINDOW) {
          return ack?.({
            ok: false,
            error: 'Ai creat prea multe camere într-un minut. Așteaptă câteva secunde.',
          });
        }
        recent.push(now);
        limiters.roomCreateHits.set(ipKey, recent);
        if (limiters.roomCreateHits.size > 1000) {
          for (const [k, list] of limiters.roomCreateHits.entries()) {
            if (list.every((ts) => now - ts >= ROOM_CREATE_WINDOW_MS)) {
              limiters.roomCreateHits.delete(k);
            }
          }
        }

        detachFromOtherRoom();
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
      }
    );

    socket.on(
      'room:join',
      (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
        const parsed = JoinRoomPayloadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return ack?.({ ok: false, error: 'Cod cameră sau nume invalid.' });
        }

        const room = roomManager.getRoom(parsed.data.roomCode);
        if (!room) {
          return ack?.({ ok: false, error: 'Nu am găsit nicio cameră cu acest cod.' });
        }

        detachFromOtherRoom(room.code);

        if (parsed.data.sessionToken) {
          const reconnected = room.reconnectPlayer(socket.id, parsed.data.sessionToken);
          if (reconnected) {
            detachReplacedSocket(room.code, reconnected.replacedSocketId);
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
      }
    );

    socket.on(
      'room:reconnect',
      (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
        const parsed = ReconnectPayloadSchema.safeParse(rawPayload);
        if (!parsed.success) return ack?.({ ok: false, error: 'Sesiune invalidă.' });

        const room = roomManager.getRoom(parsed.data.roomCode);
        if (!room) return ack?.({ ok: false, error: 'Camera s-a închis.' });

        detachFromOtherRoom(room.code);
        const reconnected = room.reconnectPlayer(socket.id, parsed.data.sessionToken);
        if (!reconnected) return ack?.({ ok: false, error: 'Sesiunea a expirat.' });

        detachReplacedSocket(room.code, reconnected.replacedSocketId);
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
      }
    );

    socket.on('room:sync', (ack?: (res: { ok: boolean; inRoom: boolean }) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: true, inRoom: false });
      const player = room.getPlayerBySocket(socket.id);
      if (player) {
        socket.emit('room:state', room.getSnapshotForPlayer(player.id));
      }
      ack?.({ ok: true, inRoom: Boolean(player) });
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
      try {
        const res = await room.startGame(socket.id);
        ack?.(res);
      } catch (err) {
        console.error('[socket] room:start error:', err);
        ack?.({ ok: false, error: 'Nu s-a putut porni jocul. Încearcă din nou.' });
      }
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
        io.to(res.kickedSocketId).emit('room:kicked', {
          reason: 'Ai fost scos din cameră de gazdă.',
        });
        io.sockets.sockets.get(res.kickedSocketId)?.leave(`room:${room.code}`);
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
      if (!parsed.success) return ack?.({ ok: false, error: 'Șmecherie invalidă.' });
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

    socket.on('game:year', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = SubmitYearPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'An invalid.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.submitYear(socket.id, parsed.data.year);
      ack?.(res);
    });

    socket.on('game:rating', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = SubmitRatingPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Notă invalidă.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.submitRating(socket.id, parsed.data.rating);
      ack?.(res);
    });

    socket.on('party:distribute-sips', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = DistributeSipsPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Distribuție invalidă.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.distributePartySips(socket.id, parsed.data.allocations);
      ack?.(res);
    });

    socket.on('party:skip-sips', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.skipPartySipDistribution(socket.id);
      ack?.(res);
    });

    socket.on('party:intro-start', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.startAfterPartyIntro(socket.id);
      ack?.(res);
    });

    socket.on('party:finale-next', (ack?: (res: RoomActionAck) => void) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.advancePartyFinale(socket.id);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
}
