import type { FastifyInstance } from 'fastify';
import {
  AdminChangePasswordPayloadSchema,
  AdminLoginPayloadSchema,
  ReportCategorySchema,
  ReportStatusSchema,
  SubmitReportPayloadSchema,
  UpdateReportStatusPayloadSchema,
  type AdminCatalogResponse,
  type AdminOverviewResponse,
} from '@regele/shared';
import type { CatalogRepository } from '../db/index.js';
import type { AdminUserPublic, IAdminStore } from '../db/adminStore.js';
import { extractClientIp, hashClientIp, type DailyChallengeService } from '../game/DailyChallengeService.js';
import type { RoomManager } from '../game/RoomManager.js';
import {
  ADMIN_COOKIE_NAME,
  buildAdminCookie,
  isRequestHttps,
  parseCookie,
  type InMemoryRateLimiters,
} from '../http/security.js';

interface AdminRoutesDeps {
  catalog: CatalogRepository;
  adminStore: IAdminStore;
  dailyService: DailyChallengeService;
  roomManager: RoomManager;
  limiters: InMemoryRateLimiters;
}

export function registerAdminAndReportRoutes(
  fastify: FastifyInstance,
  { catalog, adminStore, dailyService, roomManager, limiters }: AdminRoutesDeps
) {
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

  // Public rate-limited report endpoint with server-side song context lookup
  fastify.post('/api/reports', async (req, reply) => {
    const parsed = SubmitReportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Date raport invalide.' });
    }

    const ipHash = hashClientIp(extractClientIp(req.headers, req.ip));
    const now = Date.now();
    const windowMs = 10 * 60_000;
    const recent = (limiters.reportHits.get(ipHash) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 10) {
      return reply
        .code(429)
        .send({ error: 'Prea multe raportări într-un timp scurt. Încearcă mai târziu.' });
    }

    const data = parsed.data;
    let songId: number | null = null;
    let songTitle: string | null = data.songTitle ?? null;
    let songArtist: string | null = data.songArtist ?? null;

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
      if (!songTitle && info) {
        songId = info.songId;
        songTitle = info.songTitle;
        songArtist = info.songArtist;
      } else if (info && songTitle === info.songTitle) {
        songId = info.songId;
      }
    }

    const dedupKey = `${ipHash}:${data.category}:${data.contextScreen}:${songId ?? songTitle ?? 'none'}`;
    const lastSame = limiters.reportDedup.get(dedupKey);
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
      limiters.reportHits.set(ipHash, recent);
      limiters.reportDedup.set(dedupKey, now);
      if (limiters.reportDedup.size > 1000) {
        for (const [k, ts] of limiters.reportDedup.entries()) {
          if (now - ts > 180_000) limiters.reportDedup.delete(k);
        }
      }

      return { ok: true, id: saved.id };
    } catch {
      return reply.code(500).send({ error: 'Nu am putut salva raportarea.' });
    }
  });

  fastify.post('/api/admin/login', async (req, reply) => {
    const ipHash = hashClientIp(extractClientIp(req.headers, req.ip));
    const now = Date.now();

    const failState = limiters.loginFailures.get(ipHash);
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
      limiters.loginFailures.set(ipHash, { count: nextCount, resetAt: now + 15 * 60_000 });
      return reply.code(401).send({ error: 'Utilizator sau parolă incorectă.' });
    }

    limiters.loginFailures.delete(ipHash);
    const { token } = await adminStore.createSession(admin);
    reply.header('Set-Cookie', buildAdminCookie(token, 7 * 24 * 60 * 60, isRequestHttps(req.headers)));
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
    reply.header('Set-Cookie', buildAdminCookie('', 0, isRequestHttps(req.headers)));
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

    const [reports, dailySummary, completedGames] = await Promise.all([
      adminStore.getReportCounts(),
      dailyService.getAdminTodaySummary(),
      adminStore.getCompletedGamesHeadlineCounts(),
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
      completedGames,
      storageBackend: adminStore.backendLabel,
    };
    return payload;
  });

  fastify.get('/api/admin/daily', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const q = (req.query || {}) as { date?: string };
    const requestedDate = typeof q.date === 'string' && q.date.trim() ? q.date.trim() : undefined;
    try {
      return await dailyService.getAdminDailyDetails(requestedDate);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Eroare la încărcarea datelor zilnice.';
      return reply.code(msg.includes('invalidă') || msg.includes('disponibilă') ? 400 : 500).send({
        error: msg,
      });
    }
  });

  fastify.get('/api/admin/games', async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;

    const q = (req.query || {}) as { limit?: string };
    const limitNum = q.limit ? Number(q.limit) : 50;
    const safeLimit = Number.isFinite(limitNum) ? Math.min(200, Math.max(1, Math.floor(limitNum))) : 50;
    return adminStore.getCompletedGamesStats(safeLimit);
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
}
