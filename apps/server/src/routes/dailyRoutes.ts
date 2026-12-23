import type { FastifyInstance } from 'fastify';
import {
  DailyArchiveResultPayloadSchema,
  DailyFinishPayloadSchema,
  DailyGuessPayloadSchema,
  DailyStartPayloadSchema,
} from '@regele/shared';
import type { DailyChallengeService } from '../game/DailyChallengeService.js';
import { resolveDailyIdentity } from '../http/security.js';

export function registerDailyRoutes(
  fastify: FastifyInstance,
  dailyService: DailyChallengeService
) {
  fastify.get('/api/daily/archive', async (req, reply) => {
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      return await dailyService.getArchiveSummary(playerKey);
    } catch (err) {
      return reply.code(500).send({
        error: err instanceof Error ? err.message : 'Eroare la încărcarea arhivei.',
      });
    }
  });

  fastify.get('/api/daily/status', async (req, reply) => {
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      const q = req.query as { date?: string } | undefined;
      const requestedDate = typeof q?.date === 'string' && q.date.trim() ? q.date.trim() : undefined;
      return await dailyService.getStatus(playerKey, requestedDate);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Eroare la încărcarea Manelei Zilei.';
      const status = msg.includes('invalidă') || msg.includes('disponibilă') ? 400 : 500;
      return reply.code(status).send({ error: msg });
    }
  });

  fastify.post('/api/daily/archive-result', async (req, reply) => {
    const parsed = DailyArchiveResultPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Date invalide pentru arhivă.' });
    }
    try {
      const { playerKey } = resolveDailyIdentity(req, reply);
      const result = await dailyService.getArchiveResult(playerKey, parsed.data);
      return { result };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nu s-a putut încărca rezultatul.';
      const status =
        msg.includes('invalidă') || msg.includes('disponibilă') || msg.includes('azi') ? 400 : 500;
      return reply.code(status).send({ error: msg });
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
        clientIpHash,
        parsed.data.dateKey
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nu am putut porni Maneaua Zilei.';
      const status = msg.includes('limita zilnică')
        ? 429
        : msg.includes('invalidă') || msg.includes('disponibilă')
          ? 400
          : 500;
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
}
