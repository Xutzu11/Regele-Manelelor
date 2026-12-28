import dotenv from 'dotenv';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import path from 'node:path';
import fs from 'node:fs';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

import { CatalogRepository, initDatabase } from './db/index.js';
import { createDailyStore } from './db/dailyStore.js';
import { createAdminStore } from './db/adminStore.js';
import { closeSharedPgPools } from './db/pgPool.js';
import { AudioPreviewResolver } from './services/audioResolver.js';
import { DailyChallengeService } from './game/DailyChallengeService.js';
import { RoomManager } from './game/RoomManager.js';
import type { GameRoom } from './game/GameRoom.js';
import {
  CANONICAL_HOST,
  getLocalLanIp,
  InMemoryRateLimiters,
  isInternalOrLocalHost,
} from './http/security.js';
import { registerDailyRoutes } from './routes/dailyRoutes.js';
import { registerAdminAndReportRoutes } from './routes/adminRoutes.js';
import { registerRoomSocket } from './socket/registerRoomSocket.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function main() {
  const appDb = initDatabase();
  const catalog = new CatalogRepository(appDb);
  const resolver = new AudioPreviewResolver();
  await resolver.loadPersistedOverrides();
  const dailyStore = await createDailyStore();
  const adminStore = await createAdminStore();
  const dailyService = new DailyChallengeService(catalog, resolver, dailyStore);
  void dailyService.warmupPersistedTodaySong();

  const fastify = Fastify({ logger: false });
  const corsOrigin =
    process.env.NODE_ENV === 'production' && CANONICAL_HOST
      ? [`https://${CANONICAL_HOST}`]
      : true;
  await fastify.register(cors, { origin: corsOrigin, credentials: true });

  // Permanent canonical host redirect in production
  fastify.addHook('onRequest', async (req, reply) => {
    if (process.env.NODE_ENV !== 'production' || !CANONICAL_HOST) return;
    if (req.url === '/api/health') return;

    const rawHost = (req.headers.host || '').trim().toLowerCase();
    const hostWithoutPort = rawHost.startsWith('[')
      ? rawHost.slice(1, rawHost.indexOf(']'))
      : rawHost.split(':')[0] || '';

    if (hostWithoutPort === CANONICAL_HOST || isInternalOrLocalHost(hostWithoutPort)) {
      return;
    }

    const safePath = req.url.startsWith('/') && !req.url.startsWith('//') ? req.url : '/';
    const statusCode = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
    return reply.redirect(`https://${CANONICAL_HOST}${safePath}`, statusCode);
  });

  // Security & PWA cache headers
  fastify.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    const urlPath = req.url.split('?')[0] || '';
    if (urlPath.startsWith('/api/admin/') || /^\/adminpanel(\/|$)/i.test(urlPath)) {
      reply.header('X-Robots-Tag', 'noindex, nofollow');
      if (urlPath.startsWith('/api/admin/')) {
        reply.header('Cache-Control', 'no-store, private');
      }
    } else if (urlPath.startsWith('/api/')) {
      reply.header('X-Robots-Tag', 'noindex, nofollow');
    } else if (urlPath === '/robots.txt' || urlPath === '/sitemap.xml') {
      reply.header('Cache-Control', 'public, max-age=3600');
    } else if (
      urlPath === '/favicon.ico' ||
      urlPath === '/favicon-48x48.png' ||
      urlPath === '/favicon-96x96.png' ||
      urlPath === '/icon-192.png' ||
      urlPath === '/icon-512.png' ||
      urlPath === '/apple-touch-icon.png' ||
      urlPath === '/crown.svg' ||
      urlPath === '/og-image.jpg'
    ) {
      reply.header('Cache-Control', 'public, max-age=86400');
    } else if (urlPath === '/' || urlPath === '/index.html' || urlPath === '/sw.js') {
      reply.header('Cache-Control', 'no-cache, must-revalidate');
    } else if (urlPath.startsWith('/assets/')) {
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
    }
    return payload;
  });

  const limiters = new InMemoryRateLimiters();

  const io = new SocketIOServer(fastify.server, {
    cors: { origin: corsOrigin, credentials: true },
    pingInterval: 6_000,
    pingTimeout: 8_000,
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
    onMatchCompleted: (summary) => {
      void adminStore.recordCompletedGame(summary).catch((err) => {
        console.error('Failed to record completed game:', err);
      });
    },
  });

  // Core REST endpoints
  fastify.get('/api/health', async () => {
    const payload: { ok: boolean; songs: number; activeRooms: number; lanIp?: string | null } = {
      ok: true,
      songs: catalog.getTotalActiveSongs(),
      activeRooms: roomManager.getActiveRoomCount(),
    };
    if (process.env.NODE_ENV !== 'production') {
      payload.lanIp = getLocalLanIp();
    }
    return payload;
  });

  fastify.get('/api/playlists', async () => ({
    playlists: catalog.getPlaylists(),
    totalSongs: catalog.getTotalActiveSongs(),
  }));

  fastify.get('/api/rooms/:code', async (req, reply) => {
    const { code } = req.params as { code: string };
    if (!/^[A-Za-z0-9]{3,8}$/.test(code || '')) {
      return reply.code(400).send({ exists: false, error: 'Cod cameră invalid.' });
    }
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

  registerDailyRoutes(fastify, dailyService);
  registerAdminAndReportRoutes(fastify, {
    catalog,
    adminStore,
    dailyService,
    roomManager,
    limiters,
  });
  registerRoomSocket(io, roomManager, limiters);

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
      const urlPath = (req.url || '/').split('?')[0] || '/';
      if (urlPath.startsWith('/api/') || urlPath.startsWith('/socket.io/')) {
        return reply.code(404).send({ error: 'Not found' });
      }
      // Only serve SPA entry for real client routes so unknown paths return clean 404 (no Soft 404s for SEO)
      if (urlPath === '/' || /^\/adminpanel(\/|$)/i.test(urlPath)) {
        if (/^\/adminpanel(\/|$)/i.test(urlPath)) {
          reply.header('X-Robots-Tag', 'noindex, nofollow');
        }
        reply.header('Cache-Control', 'no-cache, must-revalidate');
        return reply.sendFile('index.html');
      }
      return reply.code(404).type('text/plain; charset=utf-8').send('404 Not Found');
    });
  }

  const shutdown = async () => {
    limiters.stop();
    await fastify.close().catch(() => {});
    await dailyStore.close().catch(() => {});
    await adminStore.close().catch(() => {});
    await closeSharedPgPools().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());

  await fastify.listen({ port: PORT, host: HOST });
  const lanIp = getLocalLanIp();
  console.log(`\n👑 Regele Manelelor Server pornit!`);
  console.log(`   Local:  http://localhost:${PORT}`);
  if (lanIp) {
    console.log(`   Wi-Fi:  http://${lanIp}:${PORT}`);
  }
  console.log(`   DB:     ${appDb.dbPath} (${catalog.getTotalActiveSongs()} piese active)`);
  console.log(`   Daily:  ${dailyStore.backendLabel}\n`);
}

main().catch((err) => {
  console.error('Eroare pornire server:', err);
  process.exit(1);
});
