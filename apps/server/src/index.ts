import crypto from 'node:crypto';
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
  AdminChangePasswordPayloadSchema,
  AdminLoginPayloadSchema,
  CreateRoomPayloadSchema,
  DailyFinishPayloadSchema,
  DailyGuessPayloadSchema,
  DailyStartPayloadSchema,
  JoinRoomPayloadSchema,
  KickPlayerPayloadSchema,
  ReconnectPayloadSchema,
  ReportCategorySchema,
  ReportStatusSchema,
  SubmitGuessPayloadSchema,
  SubmitOptionPayloadSchema,
  SubmitReportPayloadSchema,
  SubmitYearPayloadSchema,
  UpdateReportStatusPayloadSchema,
  UpdateSettingsPayloadSchema,
  UsePowerUpPayloadSchema,
  type AdminCatalogResponse,
  type AdminOverviewResponse,
  type JoinSuccessData,
  type RoomActionAck,
} from '@regele/shared';
import { CatalogRepository, initDatabase } from './db/index.js';
import { createDailyStore } from './db/dailyStore.js';
import { createAdminStore, type AdminUserPublic } from './db/adminStore.js';
import { closeSharedPgPools } from './db/pgPool.js';
import { AudioPreviewResolver } from './services/audioResolver.js';
import { DailyChallengeService, extractClientIp, hashClientIp } from './game/DailyChallengeService.js';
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

const ADMIN_COOKIE_NAME = 'rm_admin_session';
const DAILY_DEVICE_COOKIE_NAME = 'rm_daily_uid';
const MAX_ACTIVE_ROOMS = 120;
const ROOM_CREATE_WINDOW_MS = 60_000;
const MAX_ROOMS_PER_IP_PER_WINDOW = 6;

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

function buildAdminCookie(token: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function buildDailyDeviceCookie(deviceId: string, isHttps: boolean): string {
  const parts = [
    `${DAILY_DEVICE_COOKIE_NAME}=${encodeURIComponent(deviceId)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${365 * 24 * 60 * 60}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function isRequestHttps(headers: Record<string, string | string[] | undefined>): boolean {
  const proto = headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return process.env.NODE_ENV === 'production';
}

const CANONICAL_HOST = (process.env.CANONICAL_HOST || 'regelemanelelor.ro')
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '');

function isInternalOrLocalHost(hostWithoutPort: string): boolean {
  if (!hostWithoutPort) return true;
  return (
    hostWithoutPort === 'localhost' ||
    hostWithoutPort === '127.0.0.1' ||
    hostWithoutPort === '::1' ||
    hostWithoutPort.startsWith('10.') ||
    hostWithoutPort.startsWith('192.168.') ||
    hostWithoutPort.startsWith('172.') ||
    hostWithoutPort.startsWith('fdaa:') ||
    hostWithoutPort.endsWith('.internal')
  );
}

async function main() {
  const appDb = initDatabase();
  const catalog = new CatalogRepository(appDb);
  const resolver = new AudioPreviewResolver();
  const dailyStore = await createDailyStore();
  const adminStore = await createAdminStore();
  const dailyService = new DailyChallengeService(catalog, resolver, dailyStore);

  const fastify = Fastify({ logger: false });
  const corsOrigin =
    process.env.NODE_ENV === 'production' && CANONICAL_HOST
      ? [`https://${CANONICAL_HOST}`]
      : true;
  await fastify.register(cors, { origin: corsOrigin, credentials: true });

  // Provider-agnostic permanent canonical host redirect (blocks direct *.fly.dev / *.onrender.com / www access in prod)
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

    // Guard against open-redirect protocol-relative paths like "//evil.com"
    const safePath = req.url.startsWith('/') && !req.url.startsWith('//') ? req.url : '/';
    const statusCode = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
    return reply.redirect(`https://${CANONICAL_HOST}${safePath}`, statusCode);
  });

  // Baseline security headers on all HTTP responses
  fastify.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.url.startsWith('/api/admin/')) {
      reply.header('Cache-Control', 'no-store, private');
    }
    return payload;
  });

  // In-memory rate limiters (login brute-force, report anti-spam & room creation cap)
  const loginFailures = new Map<string, { count: number; resetAt: number }>();
  const reportHits = new Map<string, number[]>();
  const reportDedup = new Map<string, number>();
  const roomCreateHits = new Map<string, number[]>();

  const resolveDailyIdentity = (
    req: { headers: Record<string, string | string[] | undefined>; ip?: string },
    reply: { header: (name: string, value: string) => unknown }
  ): { playerKey: string; clientIpHash: string } => {
    const cookieHeader = typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined;
    let deviceId = parseCookie(cookieHeader, DAILY_DEVICE_COOKIE_NAME);
    if (!deviceId || !/^[a-f0-9]{32}$/i.test(deviceId)) {
      deviceId = crypto.randomBytes(16).toString('hex');
      reply.header('Set-Cookie', buildDailyDeviceCookie(deviceId, isRequestHttps(req.headers)));
    }
    const playerKey = hashClientIp(`dev:${deviceId}`);
    const clientIpHash = hashClientIp(extractClientIp(req.headers, req.ip));
    return { playerKey, clientIpHash };
  };

  const requireAdmin = async (
    req: { headers: Record<string, string | string[] | undefined> },
    reply: { code: (c: number) => { send: (body: unknown) => unknown } }
  ): Promise<AdminUserPublic | null> => {
    const token = parseCookie(
      typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
      ADMIN_COOKIE_NAME
    );
    if (!token) {
      reply.code(401).send({ error: 'Autentificare necesară.' });
      return null;
    }
    const admin = await adminStore.getSession(token);
    if (!admin) {
      reply.code(401).send({ error: 'Sesiune expirată. Autentifică-te din nou.' });
      return null;
    }
    return admin;
  };

  const io = new SocketIOServer(fastify.server, {
    cors: { origin: corsOrigin, credentials: true },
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

  // ---- Maneaua Zilei (Daily Challenge) REST Endpoints ----
  fastify.get('/api/daily/status', async (req, reply) => {
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      return await dailyService.getStatus(playerKey);
    } catch (err) {
      return reply.code(500).send({
        error: err instanceof Error ? err.message : 'Eroare la încărcarea Manelei Zilei.',
      });
    }
  });

  fastify.post('/api/daily/start', async (req, reply) => {
    const parsed = DailyStartPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Introdu numele tău înainte să începi.' });
    }
    try {
      const { playerKey, clientIpHash } = resolveDailyIdentity(req, reply);
      return await dailyService.start(
        playerKey,
        parsed.data.playerName,
        parsed.data.avatar,
        clientIpHash
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nu am putut porni Maneaua Zilei.';
      const status = msg.includes('limita zilnică') ? 429 : 500;
      return reply.code(status).send({ error: msg });
    }
  });

  fastify.post('/api/daily/guess', async (req, reply) => {
    const parsed = DailyGuessPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Scrie numele piesei.' });
    }
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      return await dailyService.submitGuess(playerKey, parsed.data.token, parsed.data.guess);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Eroare la verificarea răspunsului.';
      const status = msg.includes('Prea repede') || msg.includes('limita') ? 429 : 400;
      return reply.code(status).send({ error: msg });
    }
  });

  fastify.post('/api/daily/finish', async (req, reply) => {
    const parsed = DailyFinishPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Sesiune invalidă.' });
    }
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      const result = await dailyService.finishMissed(playerKey, parsed.data.token);
      return { result };
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Nu s-a putut finaliza sesiunea.',
      });
    }
  });

  // ---- Problem Reporting Endpoint (Public, Rate-Limited, Server-Resolved Song Context) ----
  fastify.post('/api/reports', async (req, reply) => {
    const parsed = SubmitReportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Date raport invalide.' });
    }

    const ipHash = hashClientIp(extractClientIp(req.headers, req.ip));
    const now = Date.now();

    // Anti-spam: max 10 reports per IP per 10 minutes
    const windowMs = 10 * 60_000;
    const recent = (reportHits.get(ipHash) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 10) {
      return reply.code(429).send({ error: 'Prea multe raportări într-un timp scurt. Încearcă mai târziu.' });
    }

    const data = parsed.data;
    let songId: number | null = null;
    let songTitle: string | null = data.songTitle ?? null;
    let songArtist: string | null = data.songArtist ?? null;

    // Resolve song server-side so mid-round reports capture the exact song without leaking titles to clients!
    if ((data.contextScreen === 'playing' || data.contextScreen === 'reveal') && data.roomCode) {
      const room = roomManager.getRoom(data.roomCode);
      const info = room?.getSongInfoForRound(data.roundNumber);
      if (info) {
        songId = info.songId;
        songTitle = info.songTitle;
        songArtist = info.songArtist;
      }
    } else if (data.contextScreen === 'daily') {
      const info = dailyService.getTodaySongInfo();
      if (info) {
        songId = info.songId;
        songTitle = info.songTitle;
        songArtist = info.songArtist;
      }
    }

    // Dedup identical report from same IP within 2 minutes (silently succeed so UX feels clean)
    const dedupKey = `${ipHash}:${data.category}:${data.contextScreen}:${songId ?? songTitle ?? 'none'}`;
    const lastSame = reportDedup.get(dedupKey);
    if (lastSame && now - lastSame < 120_000) {
      return { ok: true, duplicate: true };
    }

    try {
      const uaHeader = req.headers['user-agent'];
      const userAgent = typeof uaHeader === 'string' ? uaHeader : null;
      const saved = await adminStore.createReport({
        category: data.category,
        contextScreen: data.contextScreen,
        songId,
        songTitle,
        songArtist,
        roomCode: data.roomCode ? data.roomCode.toUpperCase() : null,
        reporterName: data.reporterName ?? null,
        details: data.details ?? null,
        ipHash,
        userAgent,
      });

      recent.push(now);
      reportHits.set(ipHash, recent);
      reportDedup.set(dedupKey, now);
      if (reportDedup.size > 1000) {
        for (const [k, ts] of reportDedup.entries()) {
          if (now - ts > 180_000) reportDedup.delete(k);
        }
      }

      return { ok: true, id: saved.id };
    } catch {
      return reply.code(500).send({ error: 'Nu am putut salva raportarea.' });
    }
  });

  // ---- Secret Admin Panel API (/adminpanel) ----
  fastify.post('/api/admin/login', async (req, reply) => {
    const ipHash = hashClientIp(extractClientIp(req.headers, req.ip));
    const now = Date.now();

    const failState = loginFailures.get(ipHash);
    if (failState && failState.resetAt > now && failState.count >= 6) {
      const minsLeft = Math.max(1, Math.ceil((failState.resetAt - now) / 60_000));
      return reply
        .code(429)
        .send({ error: `Prea multe încercări eșuate. Reîncearcă în ${minsLeft} min.` });
    }

    const parsed = AdminLoginPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Utilizator sau parolă invalidă.' });
    }

    const admin = await adminStore.verifyCredentials(parsed.data.username, parsed.data.password);
    if (!admin) {
      const nextCount = failState && failState.resetAt > now ? failState.count + 1 : 1;
      loginFailures.set(ipHash, { count: nextCount, resetAt: now + 15 * 60_000 });
      return reply.code(401).send({ error: 'Utilizator sau parolă incorectă.' });
    }

    loginFailures.delete(ipHash);
    const { token } = await adminStore.createSession(admin);
    const isHttps = isRequestHttps(req.headers);
    reply.header('Set-Cookie', buildAdminCookie(token, 7 * 24 * 60 * 60, isHttps));
    return { ok: true, admin };
  });

  fastify.post('/api/admin/logout', async (req, reply) => {
    const token = parseCookie(
      typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
      ADMIN_COOKIE_NAME
    );
    if (token) {
      await adminStore.deleteSession(token);
    }
    const isHttps = isRequestHttps(req.headers);
    reply.header('Set-Cookie', buildAdminCookie('', 0, isHttps));
    return { ok: true };
  });

  fastify.get('/api/admin/me', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;
    return { authenticated: true, admin };
  });

  fastify.post('/api/admin/change-password', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const parsed = AdminChangePasswordPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Parola nouă trebuie să aibă minim 8 caractere.' });
    }

    const ok = await adminStore.changePassword(
      admin.id,
      parsed.data.currentPassword,
      parsed.data.newPassword
    );
    if (!ok) {
      return reply.code(401).send({ error: 'Parola curentă este incorectă.' });
    }

    const { token } = await adminStore.createSession(admin);
    reply.header('Set-Cookie', buildAdminCookie(token, 7 * 24 * 60 * 60, isRequestHttps(req.headers)));
    return { ok: true };
  });

  fastify.get('/api/admin/overview', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const [reports, dailySummary] = await Promise.all([
      adminStore.getReportCounts(),
      dailyService.getAdminTodaySummary(),
    ]);
    const liveRooms = roomManager.listActiveRoomsSummary();
    const connectedPlayers = liveRooms.reduce((sum, r) => sum + r.connectedCount, 0);
    const artistPlaylists = catalog.getPlaylists().filter((p) => p.category === 'artist').length;

    const payload: AdminOverviewResponse = {
      admin,
      reports,
      catalog: {
        totalSongs: catalog.getTotalActiveSongs(),
        artistPlaylists,
      },
      live: {
        activeRooms: liveRooms.length,
        connectedPlayers,
        rooms: liveRooms,
      },
      daily: {
        dateKey: dailySummary.dateKey,
        dayNumber: dailySummary.dayNumber,
        songTitle: dailySummary.songTitle,
        songArtist: dailySummary.songArtist,
        stats: dailySummary.stats,
        top5: dailySummary.top5,
      },
      storageBackend: adminStore.backendLabel,
    };
    return payload;
  });

  fastify.get('/api/admin/catalog', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const payload: AdminCatalogResponse = {
      totalActiveSongs: catalog.getTotalActiveSongs(),
      albums: catalog.getCatalogBreakdown(),
    };
    return payload;
  });

  fastify.get('/api/admin/reports', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const query = (req.query || {}) as { status?: string; category?: string; limit?: string };
    const statusParsed =
      query.status && query.status !== 'all'
        ? ReportStatusSchema.safeParse(query.status)
        : null;
    const categoryParsed =
      query.category && query.category !== 'all'
        ? ReportCategorySchema.safeParse(query.category)
        : null;
    const limitNum = query.limit ? Number(query.limit) : 100;

    const [reports, counts] = await Promise.all([
      adminStore.listReports({
        status: statusParsed?.success ? statusParsed.data : 'all',
        category: categoryParsed?.success ? categoryParsed.data : 'all',
        limit: Number.isFinite(limitNum) ? Math.min(200, Math.max(1, Math.floor(limitNum))) : 100,
      }),
      adminStore.getReportCounts(),
    ]);
    return { reports, counts };
  });

  fastify.patch('/api/admin/reports/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const rawId = (req.params as { id?: string }).id ?? '';
    if (!/^\d+$/.test(rawId)) {
      return reply.code(400).send({ error: 'ID raport invalid.' });
    }
    const parsed = UpdateReportStatusPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status invalid.' });
    }

    const updated = await adminStore.updateReportStatus(
      Number(rawId),
      parsed.data.status,
      admin.username
    );
    if (!updated) {
      return reply.code(404).send({ error: 'Raportul nu a fost găsit.' });
    }
    return { ok: true, report: updated };
  });

  fastify.delete('/api/admin/reports/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const rawId = (req.params as { id?: string }).id ?? '';
    if (!/^\d+$/.test(rawId)) {
      return reply.code(400).send({ error: 'ID raport invalid.' });
    }

    const deleted = await adminStore.deleteReport(Number(rawId));
    if (!deleted) {
      return reply.code(404).send({ error: 'Raportul nu a fost găsit.' });
    }
    return { ok: true };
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
    const detachFromOtherRoom = (targetRoomCode?: string) => {
      const prevRoom = roomManager.getRoomForSocket(socket.id);
      if (prevRoom && prevRoom.code !== targetRoomCode) {
        socket.leave(`room:${prevRoom.code}`);
        roomManager.handleLeave(socket.id);
      }
    };

    socket.on('room:create', (rawPayload: unknown, ack?: (res: RoomActionAck<JoinSuccessData>) => void) => {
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
      const recent = (roomCreateHits.get(ipKey) ?? []).filter(
        (ts) => now - ts < ROOM_CREATE_WINDOW_MS
      );
      if (recent.length >= MAX_ROOMS_PER_IP_PER_WINDOW) {
        return ack?.({
          ok: false,
          error: 'Ai creat prea multe camere într-un minut. Așteaptă câteva secunde.',
        });
      }
      recent.push(now);
      roomCreateHits.set(ipKey, recent);
      if (roomCreateHits.size > 1000) {
        for (const [k, list] of roomCreateHits.entries()) {
          if (list.every((ts) => now - ts >= ROOM_CREATE_WINDOW_MS)) {
            roomCreateHits.delete(k);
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

      detachFromOtherRoom(room.code);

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

      detachFromOtherRoom(room.code);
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

    socket.on('game:year', (rawPayload: unknown, ack?: (res: RoomActionAck) => void) => {
      const parsed = SubmitYearPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'An invalid.' });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: 'Nu ești într-o cameră.' });
      const res = room.submitYear(socket.id, parsed.data.year);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });

  const shutdown = async () => {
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
