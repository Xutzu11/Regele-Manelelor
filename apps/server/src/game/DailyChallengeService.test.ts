import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase, CatalogRepository, type CatalogSong } from '../db/index.js';
import { SqliteDailyStore } from '../db/dailyStore.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';
import {
  DailyChallengeService,
  getBucharestDateKey,
  hashClientIp,
} from './DailyChallengeService.js';

const tempFiles: string[] = [];

function createFixture() {
  const catalogPath = path.join(os.tmpdir(), `regele-cat-${Date.now()}-${Math.random()}.db`);
  const dailyPath = path.join(os.tmpdir(), `regele-daily-${Date.now()}-${Math.random()}.db`);
  tempFiles.push(catalogPath, dailyPath);

  const appDb = initDatabase(catalogPath);
  const now = new Date().toISOString();
  appDb.sqlite
    .prepare(
      `INSERT INTO songs
        (title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
         era, release_year, popularity_rank, audio_provider, external_id, external_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'Saint Tropez',
      'Saint Tropez',
      'saint tropez',
      JSON.stringify(['Marrakech Saint-Tropez']),
      'Florin Salam',
      JSON.stringify(['Florin Salam']),
      '2010s',
      2013,
      500000,
      'deezer',
      '999',
      'https://www.deezer.com/track/999',
      now
    );

  const catalog = new CatalogRepository(appDb);
  const store = new SqliteDailyStore(dailyPath);
  const fakeResolver = {
    async resolve(song: CatalogSong) {
      return {
        url: `https://example.test/audio/${song.externalId}.mp3`,
        provider: 'deezer' as const,
        externalUrl: song.externalUrl,
        coverUrl: 'https://example.test/cover.jpg',
        expiresAt: Date.now() + 600_000,
      };
    },
  } as unknown as AudioPreviewResolver;

  return {
    appDb,
    catalog,
    store,
    fakeResolver,
    service: new DailyChallengeService(catalog, fakeResolver, store, {
      countdownMs: 0,
      guessCooldownMs: 0,
    }),
  };
}

afterEach(() => {
  while (tempFiles.length > 0) {
    const f = tempFiles.pop()!;
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(`${f}${suffix}`);
      } catch {}
    }
  }
});

describe('DailyChallengeService (Maneaua Zilei)', () => {
  it('enforces one attempt per IP per day and immediately returns stats + Top 10 on replay', async () => {
    const { appDb, store, service } = createFixture();
    await store.init();

    const ipHash = hashClientIp('86.120.10.1');

    // Initial status: not played
    const initial = await service.getStatus(ipHash);
    assert.equal(initial.alreadyPlayed, false);
    assert.equal(initial.stats.totalPlayers, 0);

    // Start session
    const started = await service.start(ipHash, 'Alex', 'av1:m:1:0:1:0');
    assert.equal(started.alreadyPlayed, false);
    assert.ok(started.session?.token);
    const token = started.session!.token;

    // Starting again while active resumes the exact same session (cannot reset clock)
    const resumed = await service.start(ipHash, 'Alex', 'av1:m:1:0:1:0');
    assert.equal(resumed.alreadyPlayed, false);
    assert.equal(resumed.session?.token, token);
    assert.equal(resumed.session?.startedAt, started.session?.startedAt);

    // Wrong guess does not finish session
    const wrong = await service.submitGuess(ipHash, token, 'Alta piesa complet diferita');
    assert.equal(wrong.finished, false);
    assert.equal(wrong.evaluation.status, 'wrong');

    // Correct guess completes session and returns stats + Top 10
    const right = await service.submitGuess(ipHash, token, 'saint tropez');
    assert.equal(right.finished, true);
    assert.equal(right.evaluation.status, 'correct');
    assert.equal(right.result?.attempt.guessed, true);
    assert.equal(right.result?.attempt.rank, 1);
    assert.equal(right.result?.stats.totalPlayers, 1);
    assert.equal(right.result?.stats.guessedCount, 1);
    assert.equal(right.result?.top5.length, 1);
    assert.equal(right.result?.top5[0].isCurrentUser, true);

    // Second visit from same IP returns alreadyPlayed=true + full results immediately
    const secondStatus = await service.getStatus(ipHash);
    assert.equal(secondStatus.alreadyPlayed, true);
    assert.equal(secondStatus.result?.attempt.playerName, 'Alex');
    assert.equal(secondStatus.result?.top5.length, 1);

    // Second start attempt from same IP also returns alreadyPlayed=true (no replay)
    const secondStart = await service.start(ipHash, 'FakeName', 'av1:m:2:0:1:0');
    assert.equal(secondStart.alreadyPlayed, true);
    assert.equal(secondStart.result?.attempt.playerName, 'Alex');

    await store.close();
    appDb.sqlite.close();
  });

  it('computes exact Top 5, rank outside Top 5, guess rate, and average time across 12 players', async () => {
    const { appDb, store, service } = createFixture();
    await store.init();

    const dateKey = getBucharestDateKey();
    // 11 players guessed (times 1500ms..11500ms) + 1 player missed
    for (let i = 1; i <= 11; i++) {
      await store.saveAttempt({
        dateKey,
        ipHash: hashClientIp(`10.0.0.${i}`),
        playerName: `Jucator${i}`,
        avatar: 'av1:m:1:0:1:0',
        guessed: true,
        timeMs: i * 1000 + 500,
      });
    }
    await store.saveAttempt({
      dateKey,
      ipHash: hashClientIp('10.0.0.12'),
      playerName: 'MissedPlayer',
      avatar: 'av1:f:1:0:1:0',
      guessed: false,
      timeMs: null,
    });

    // Check 11th fastest player -> outside Top 5, rank = 11
    const status11 = await service.getStatus(hashClientIp('10.0.0.11'));
    assert.equal(status11.alreadyPlayed, true);
    assert.equal(status11.result?.top5.length, 5);
    assert.equal(status11.result?.top5[0].playerName, 'Jucator1');
    assert.equal(status11.result?.top5[4].playerName, 'Jucator5');
    assert.equal(status11.result?.attempt.rank, 11);
    assert.equal(status11.result?.stats.totalPlayers, 12);
    assert.equal(status11.result?.stats.guessedCount, 11);
    assert.equal(status11.result?.stats.guessRatePct, 92);
    assert.equal(status11.result?.stats.avgTimeMs, 6500);

    // Check missed player -> rank = null, sees full Top 5
    const statusMissed = await service.getStatus(hashClientIp('10.0.0.12'));
    assert.equal(statusMissed.alreadyPlayed, true);
    assert.equal(statusMissed.result?.attempt.guessed, false);
    assert.equal(statusMissed.result?.attempt.rank, null);
    assert.equal(statusMissed.result?.top5.length, 5);

    await store.close();
    appDb.sqlite.close();
  });

  it('deduplicates concurrent start requests from two tabs on the same IP', async () => {
    const { appDb, store } = createFixture();
    await store.init();
    const slowResolver = {
      async resolve(song: CatalogSong) {
        await new Promise((r) => setTimeout(r, 35));
        return {
          url: `https://example.test/audio/${song.externalId}.mp3`,
          provider: 'deezer' as const,
          externalUrl: song.externalUrl,
          coverUrl: 'https://example.test/cover.jpg',
          expiresAt: Date.now() + 600_000,
        };
      },
    } as unknown as AudioPreviewResolver;
    const service = new DailyChallengeService(new CatalogRepository(appDb), slowResolver, store, {
      countdownMs: 0,
      guessCooldownMs: 0,
    });
    const ipHash = hashClientIp('86.120.10.99');

    const [s1, s2] = await Promise.all([
      service.start(ipHash, 'Tab1', 'av1:m:1:0:1:0'),
      service.start(ipHash, 'Tab2', 'av1:m:1:0:1:0'),
    ]);

    assert.equal(s1.alreadyPlayed, false);
    assert.equal(s2.alreadyPlayed, false);
    assert.ok(s1.session?.token);
    assert.equal(s1.session?.token, s2.session?.token);
    assert.equal(s1.session?.startedAt, s2.session?.startedAt);

    await store.close();
    appDb.sqlite.close();
  });

  it('persists daily song in DB across restarts, enforces guess cooldown, and supports shared Wi-Fi devices with IP cap', async () => {
    const { appDb, catalog, store, fakeResolver } = createFixture();
    await store.init();

    const service = new DailyChallengeService(catalog, fakeResolver, store, {
      countdownMs: 0,
      guessCooldownMs: 300,
      maxAttemptsPerIp: 2,
    });

    const sharedIpHash = hashClientIp('86.120.10.50');
    const devA = hashClientIp('dev:device-a');
    const devB = hashClientIp('dev:device-b');
    const devC = hashClientIp('dev:device-c');

    // Device A starts and hits anti-script cooldown on immediate second guess
    const startA = await service.start(devA, 'Maria', 'av1:f:1:0:1:0', sharedIpHash);
    assert.equal(startA.alreadyPlayed, false);
    const tokenA = startA.session!.token;
    await service.submitGuess(devA, tokenA, 'Gresit 1');
    await assert.rejects(() => service.submitGuess(devA, tokenA, 'Saint Tropez'), /Prea repede/);

    // Verify daily song was persisted in daily_songs table
    const persistedId = await store.getDailySongId(getBucharestDateKey());
    assert.ok(persistedId !== null && persistedId > 0);

    // Finish Device A as missed -> Device B on the SAME Wi-Fi IP can still play independently!
    await service.finishMissed(devA, tokenA);
    const statusB = await service.getStatus(devB);
    assert.equal(statusB.alreadyPlayed, false);

    const startB = await service.start(devB, 'Alex', 'av1:m:1:0:1:0', sharedIpHash);
    assert.equal(startB.alreadyPlayed, false);
    const winB = await service.submitGuess(devB, startB.session!.token, 'saint tropez');
    assert.equal(winB.finished, true);
    assert.ok(winB.result?.song.audioUrl, 'result should include audioUrl for result loop');

    // Device C exceeds maxAttemptsPerIp (2) on the same shared IP -> rejected cleanly
    await assert.rejects(
      () => service.start(devC, 'Spammer', 'av1:m:1:0:1:0', sharedIpHash),
      /limita zilnică/
    );

    await store.close();
    appDb.sqlite.close();
  });

  it('supports Archive Calendar & past-day replays without mutating official leaderboards or live sessions', async () => {
    const { appDb, catalog, fakeResolver, store, service } = createFixture();
    await store.init();

    const pastDate = '2026-12-19';
    const livePlayedPastDate = '2026-12-18';
    const me = hashClientIp('dev:archive-user');
    const rivalFast = hashClientIp('dev:rival-fast');
    const rivalSlow = hashClientIp('dev:rival-slow');

    // Seed real official leaderboard on 2026-12-19 (2 players: 300ms and 15000ms)
    await store.saveAttempt({
      dateKey: pastDate,
      ipHash: rivalFast,
      playerName: 'Rapid',
      avatar: 'av1:m:1:0:1:0',
      guessed: true,
      timeMs: 300,
    });
    await store.saveAttempt({
      dateKey: pastDate,
      ipHash: rivalSlow,
      playerName: 'Lent',
      avatar: 'av1:m:2:0:1:0',
      guessed: true,
      timeMs: 15_000,
    });
    // Seed a past day that THIS player actually played live on 2026-12-18
    await store.saveAttempt({
      dateKey: livePlayedPastDate,
      ipHash: me,
      playerName: 'Alex',
      avatar: 'av1:m:1:0:1:0',
      guessed: true,
      timeMs: 5_200,
    });

    // 1. Archive summary returns launchDateKey + liveDays for this user
    const summary = await service.getArchiveSummary(me);
    assert.equal(summary.launchDateKey, '2026-12-18');
    assert.equal(summary.liveDays.length, 1);
    assert.equal(summary.liveDays[0].dateKey, livePlayedPastDate);
    assert.equal(summary.liveDays[0].guessed, true);

    // 2. Rejects out-of-range dates (pre-launch or future)
    await assert.rejects(() => service.start(me, 'Alex', 'av1:m:1:0:1:0', me, '2026-12-17'));
    await assert.rejects(() => service.start(me, 'Alex', 'av1:m:1:0:1:0', me, '2099-01-01'));

    // 3. Opening a past day already played LIVE returns real live result (isArchive: false)
    const livePast = await service.start(me, 'Alex', 'av1:m:1:0:1:0', me, livePlayedPastDate);
    assert.equal(livePast.alreadyPlayed, true);
    assert.equal(livePast.result?.isArchive, false);
    assert.equal(livePast.result?.attempt.rank, 1);

    // 4. Playing an unplayed past day runs as an Archive replay (isArchive: true),
    //    NEVER writes to daily_attempts, and computes virtual rank against official Top 5!
    const started = await service.start(me, 'Alex', 'av1:m:1:0:1:0', me, pastDate);
    assert.equal(started.alreadyPlayed, false);
    assert.equal(started.session?.isArchive, true);
    assert.equal(started.session?.dateKey, pastDate);

    const won = await service.submitGuess(me, started.session!.token, 'saint tropez');
    assert.equal(won.finished, true);
    assert.equal(won.result?.isArchive, true);
    assert.equal(won.result?.attempt.guessed, true);
    assert.equal(won.result?.attempt.rank, null);
    // Official board stays strictly 2 players and does NOT mark archive player as isCurrentUser
    assert.equal(won.result?.stats.totalPlayers, 2);
    assert.equal(won.result?.top5.length, 2);
    assert.equal(won.result?.top5.some((e) => e.isCurrentUser), false);

    // Confirm DB still has zero attempt for `me` on pastDate
    assert.equal(await store.findAttemptByIp(pastDate, me), null);

    // 5. getArchiveResult serves saved local replay cleanly without mutating DB
    const replayedView = await service.getArchiveResult(me, {
      dateKey: pastDate,
      playerName: 'Alex',
      avatar: 'av1:m:1:0:1:0',
      guessed: true,
      timeMs: 4_500,
    });
    assert.equal(replayedView.isArchive, true);
    assert.equal(replayedView.attempt.rank, null);
    assert.equal(replayedView.stats.totalPlayers, 2);

    // 6. Archive replay never interfered with today's live availability!
    const todayStatus = await service.getStatus(me);
    assert.equal(todayStatus.alreadyPlayed, false);

    // 7. Regression: after playing TODAY live, an archive replay whose in-memory session
    //    is lost (e.g. server restart / late finishMissed) MUST NEVER fall back to today's result!
    const todayStart = await service.start(me, 'Alex', 'av1:m:1:0:1:0', me);
    assert.equal(todayStart.alreadyPlayed, false);
    const todayWin = await service.submitGuess(me, todayStart.session!.token, 'saint tropez');
    assert.equal(todayWin.finished, true);
    assert.equal(todayWin.result?.isArchive, false);

    const archStart = await service.start(me, 'Alex', 'av1:m:1:0:1:0', me, pastDate);
    assert.equal(archStart.alreadyPlayed, false);
    assert.ok(archStart.session?.token.startsWith(`arch:${pastDate}:`));
    const archToken = archStart.session!.token;

    // Simulate server restart wiping RAM archive sessions completely
    const freshService = new DailyChallengeService(
      catalog,
      fakeResolver,
      store,
      { countdownMs: 0, guessCooldownMs: 0, maxAttemptsPerIp: 2 }
    );
    const missedAfterRestart = await freshService.finishMissed(me, archToken);
    assert.equal(missedAfterRestart.dateKey, pastDate);
    assert.equal(missedAfterRestart.isArchive, true);
    assert.equal(missedAfterRestart.attempt.guessed, false);

    const lateGuessAfterRestart = await freshService.submitGuess(me, archToken, 'anything');
    assert.equal(lateGuessAfterRestart.finished, true);
    assert.equal(lateGuessAfterRestart.result?.dateKey, pastDate);
    assert.equal(lateGuessAfterRestart.result?.isArchive, true);

    // 8. Admin Daily Details returns live (guessed/missed) AND archive replay (guessed/missed) players
    const archLoser = hashClientIp('dev:archive-loser');
    const archLoseStart = await service.start(archLoser, 'Hori', 'av1:m:2:0:1:0', archLoser, pastDate);
    await service.finishMissed(archLoser, archLoseStart.session!.token);

    const adminDay = await service.getAdminDailyDetails(pastDate);
    assert.equal(adminDay.dateKey, pastDate);
    assert.equal(adminDay.liveGuessed.length, 2);
    assert.deepEqual(
      adminDay.liveGuessed.map((p) => p.playerName),
      ['Rapid', 'Lent']
    );
    assert.equal(adminDay.liveMissed.length, 0);
    assert.equal(adminDay.archiveGuessed.length, 1);
    assert.equal(adminDay.archiveGuessed[0].playerName, 'Alex');
    assert.equal(adminDay.archiveMissed.length, 1);
    assert.equal(adminDay.archiveMissed[0].playerName, 'Hori');
    assert.ok(adminDay.availableDays.some((d) => d.dateKey === pastDate && d.archiveTotal === 2));

    await store.close();
    appDb.sqlite.close();
  });
});
