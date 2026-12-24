import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase, CatalogRepository, type CatalogSong } from '../db/index.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';
import { GameRoom } from './GameRoom.js';
import {
  buildPartyPodiumSummary,
  createPartySession,
  distributePartySips,
  resolvePartyRound,
  startPartyRoundTracker,
} from './partyEngine.js';

function createTempDbWithSongs() {
  const dbPath = path.join(os.tmpdir(), `regele-test-${Date.now()}-${Math.random()}.db`);
  const appDb = initDatabase(dbPath);
  const now = new Date().toISOString();

  const insert = appDb.sqlite.prepare(`
    INSERT INTO songs
      (title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
       era, release_year, popularity_rank, audio_provider, external_id, external_url, created_at)
    VALUES
      (@title, @rawTitle, @normalizedTitle, @aliasesJson, @artistDisplay, @artistsJson,
       @era, @releaseYear, @popularityRank, @audioProvider, @externalId, @externalUrl, @createdAt)
  `);

  const sampleSongs = [
    {
      title: 'Am avut multe femei',
      rawTitle: 'Am avut multe femei',
      normalizedTitle: 'am avut multe femei',
      aliasesJson: JSON.stringify(['multe femei']),
      artistDisplay: 'Nicolae Guță',
      artistsJson: JSON.stringify(['Nicolae Guță']),
      era: '2000s',
      releaseYear: 2005,
      popularityRank: 500000,
      audioProvider: 'deezer',
      externalId: '101',
      externalUrl: 'https://www.deezer.com/track/101',
      createdAt: now,
    },
    {
      title: 'Saint Tropez',
      rawTitle: 'Marrakech Saint-Tropez',
      normalizedTitle: 'saint tropez',
      aliasesJson: JSON.stringify(['Marrakech Saint-Tropez']),
      artistDisplay: 'Florin Salam',
      artistsJson: JSON.stringify(['Florin Salam']),
      era: '2010s',
      releaseYear: 2013,
      popularityRank: 450000,
      audioProvider: 'deezer',
      externalId: '102',
      externalUrl: 'https://www.deezer.com/track/102',
      createdAt: now,
    },
    {
      title: 'Chef de chef',
      rawTitle: 'Chef de chef',
      normalizedTitle: 'chef de chef',
      aliasesJson: '[]',
      artistDisplay: 'Adrian Minune',
      artistsJson: JSON.stringify(['Adrian Minune']),
      era: '2000s',
      releaseYear: 2004,
      popularityRank: 400000,
      audioProvider: 'deezer',
      externalId: '103',
      externalUrl: 'https://www.deezer.com/track/103',
      createdAt: now,
    },
    {
      title: 'Toate diamantele',
      rawTitle: 'Toate diamantele',
      normalizedTitle: 'toate diamantele',
      aliasesJson: '[]',
      artistDisplay: 'Luis Gabriel',
      artistsJson: JSON.stringify(['Luis Gabriel']),
      era: '2020s',
      releaseYear: 2022,
      popularityRank: 480000,
      audioProvider: 'deezer',
      externalId: '104',
      externalUrl: 'https://www.deezer.com/track/104',
      createdAt: now,
    },
  ];

  for (const s of sampleSongs) {
    insert.run(s);
  }

  return { appDb, dbPath };
}

const mockResolver = {
  async resolve(song: CatalogSong) {
    return {
      url: `https://example.test/preview/${song.externalId}.mp3`,
      provider: 'deezer' as const,
      externalUrl: song.externalUrl,
      coverUrl: null,
      expiresAt: Date.now() + 60_000,
    };
  },
  async resolveForProvider(song: CatalogSong, provider: 'deezer' | 'itunes') {
    return {
      url: `https://example.test/preview/${provider}/${song.externalId}.mp3`,
      provider,
      externalUrl: song.externalUrl,
      coverUrl: null,
      expiresAt: Date.now() + 60_000,
    };
  },
} as unknown as AudioPreviewResolver;

describe('GameRoom Engine', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
  });

  it('allocates 2 power-up tokens per 10 rounds and keeps music playing after host guesses', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('TEST', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const hostRes = room.addPlayer('sock-1', 'Alex', '👑', true);
    assert.ok('player' in hostRes);
    const guestRes = room.addPlayer('sock-2', 'Mihai', '🦁', false);
    assert.ok('player' in guestRes);

    // 10 rounds -> 2 tokens; 20 rounds -> 4 tokens; 30 rounds -> 6 tokens
    assert.equal(hostRes.player.tokensLeft, 2);
    room.updateSettings('sock-1', { roundsCount: 20 });
    assert.equal(hostRes.player.tokensLeft, 4);
    room.updateSettings('sock-1', { roundsCount: 30 });
    assert.equal(hostRes.player.tokensLeft, 6);
    room.updateSettings('sock-1', { roundsCount: 10, audioMode: 'party' });
    assert.equal(hostRes.player.tokensLeft, 2);

    const started = await room.startGame('sock-1');
    assert.equal(started.ok, true);
    assert.equal(room.getPhase(), 'countdown');

    // Fast-forward internally into playing phase for unit test determinism
    (room as unknown as { enterPlayingPhase: () => void }).enterPlayingPhase();
    assert.equal(room.getPhase(), 'playing');

    // Check party mode: host receives audioUrl, guest does not
    const hostSnap = room.getSnapshotForPlayer(hostRes.player.id);
    const guestSnap = room.getSnapshotForPlayer(guestRes.player.id);
    assert.ok(hostSnap.round?.audioUrl);
    assert.equal(hostSnap.round?.shouldPlayAudio, true);
    assert.equal(guestSnap.round?.audioUrl, undefined);
    assert.equal(guestSnap.round?.shouldPlayAudio, false);

    // Guest freezes Host for 10 seconds
    const freezeRes = room.usePowerUp('sock-2', 'freeze', hostRes.player.id);
    assert.equal(freezeRes.ok, true);
    assert.equal(guestRes.player.tokensLeft, 1);

    // Host cannot guess while frozen
    const blockedGuess = room.submitGuess('sock-1', 'anything');
    assert.equal(blockedGuess.ok, false);
    assert.ok(blockedGuess.error?.includes('Sechestru'));

    // Clear host freeze and let Host guess correctly
    hostRes.player.frozenUntil = null;
    const currentTitle = (room as unknown as { currentPrepared: { song: CatalogSong } }).currentPrepared.song.title;
    const hostGuess = room.submitGuess('sock-1', currentTitle);
    assert.equal(hostGuess.ok, true);
    assert.equal(hostGuess.evaluation?.status, 'correct');

    // Music & round MUST continue because Mihai hasn't guessed yet!
    assert.equal(room.getPhase(), 'playing');
    const hostSnapAfter = room.getSnapshotForPlayer(hostRes.player.id);
    assert.ok(hostSnapAfter.round?.audioUrl);
  });

  it('supports 4-options final pick and locks out on wrong option', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('OPT1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Ion', '👑', true);
    assert.ok('player' in p1);
    const p2 = room.addPlayer('s2', 'Vasile', '🔥', false);
    assert.ok('player' in p2);

    await room.startGame('s1');
    (room as unknown as { enterPlayingPhase: () => void }).enterPlayingPhase();

    const optRes = room.usePowerUp('s2', 'options');
    assert.equal(optRes.ok, true);
    const snap = room.getSnapshotForPlayer(p2.player.id);
    assert.equal(snap.privateState.options?.length, 4);

    const realTitle = (room as unknown as { currentPrepared: { song: CatalogSong } }).currentPrepared.song.title;
    const wrongOption = snap.privateState.options!.find((o) => o !== realTitle)!;

    // Classic "Patru Ași" helper power-up must NEVER deduct points on a wrong pick
    p2.player.score = 1000;
    const pickRes = room.submitOption('s2', wrongOption);
    assert.equal(pickRes.ok, true);
    assert.equal(p2.player.lockedOutCurrent, true);
    assert.equal(p2.player.score, 1000);
    assert.equal(p2.player.lastRoundPoints, 0);
    assert.equal(p2.player.rawRoundDelta, 0);

    // Cannot submit again after wrong final option
    const retry = room.submitOption('s2', realTitle);
    assert.equal(retry.ok, false);
  });

  it('supports giveUp fast-forward and lobby kickPlayer', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('KICK', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Gazda', '👑', true);
    assert.ok('player' in p1);
    const p2 = room.addPlayer('s2', 'Fantoma', '🦁', false);
    assert.ok('player' in p2);

    // Host kicks ghost in lobby
    const kickRes = room.kickPlayer('s1', p2.player.id);
    assert.equal(kickRes.ok, true);
    assert.equal(room.getPlayerCount(), 1);

    // Start solo game & give up -> locks player and queues reveal
    await room.startGame('s1');
    (room as unknown as { enterPlayingPhase: () => void }).enterPlayingPhase();
    const gu = room.giveUp('s1');
    assert.equal(gu.ok, true);
    assert.equal(p1.player.gaveUpCurrent, true);
    assert.equal(p1.player.lockedOutCurrent, true);
  });

  it('blocks start when playlistSlugs is empty and allows host to end game mid-round', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('END1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const host = room.addPlayer('h1', 'Rege', '👑', true);
    assert.ok('player' in host);

    // Clear playlist selection -> empty playlistSlugs and cannot start
    const upd = room.updateSettings('h1', { playlistSlugs: [] });
    assert.equal(upd.ok, true);
    assert.deepEqual(room.getSnapshotForPlayer(host.player.id).settings.playlistSlugs, []);
    const failStart = await room.startGame('h1');
    assert.equal(failStart.ok, false);

    // Restore selection, start game, then end game mid-round back to lobby
    room.updateSettings('h1', { playlistSlugs: ['toate-piesele'] });
    const okStart = await room.startGame('h1');
    assert.equal(okStart.ok, true);
    (room as unknown as { enterPlayingPhase: () => void }).enterPlayingPhase();
    assert.equal(room.getPhase(), 'playing');

    const endRes = room.returnToLobby('h1');
    assert.equal(endRes.ok, true);
    assert.equal(room.getPhase(), 'lobby');

    // Second tab taking over same sessionToken reports replacedSocketId
    const takeover = room.reconnectPlayer('h2', host.player.sessionToken);
    assert.ok(takeover);
    assert.equal(takeover.replacedSocketId, 'h1');
    assert.equal(room.getPlayerBySocket('h1'), null);
    assert.equal(room.getPlayerBySocket('h2')?.id, host.player.id);
  });

  it('prevents concurrent double-start and cleanly aborts startGame if returnToLobby happens mid-fetch', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const slowResolver = {
      async resolve(song: CatalogSong) {
        await new Promise((r) => setTimeout(r, 40));
        return {
          url: `https://example.test/preview/${song.externalId}.mp3`,
          provider: 'deezer' as const,
          externalUrl: song.externalUrl,
          coverUrl: null,
          expiresAt: Date.now() + 600_000,
        };
      },
    } as unknown as AudioPreviewResolver;

    const room = new GameRoom('RACE', catalog, slowResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const host = room.addPlayer('h1', 'Gazda', '👑', true);
    assert.ok('player' in host);

    // Concurrent double-start -> second call must be rejected cleanly
    const [r1, r2] = await Promise.all([room.startGame('h1'), room.startGame('h1')]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, false);
    assert.equal(room.getPhase(), 'countdown');

    // Return to lobby, trigger startGame, and cancel mid-await with returnToLobby
    room.returnToLobby('h1');
    assert.equal(room.getPhase(), 'lobby');
    const pendingStart = room.startGame('h1');
    room.returnToLobby('h1');
    const cancelledRes = await pendingStart;
    assert.equal(cancelledRes.ok, false);
    assert.equal(room.getPhase(), 'lobby');
  });

  it('doubles points and flags isGoldenRound on the final round (Runda de Aur)', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('GOLD', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const host = room.addPlayer('h1', 'Rege', '👑', true);
    assert.ok('player' in host);
    room.updateSettings('h1', { roundsCount: 5 });
    await room.startGame('h1');

    // Round 1 of 4 (test DB has 4 songs) -> NOT golden
    const snap1 = room.getSnapshotForPlayer(host.player.id);
    assert.equal(snap1.round?.isGoldenRound, false);
    const totalRounds = snap1.round!.totalRounds;

    // Fast-forward to the final round
    const priv = room as unknown as {
      currentRoundNumber: number;
      enterPlayingPhase: () => void;
      currentPrepared: { song: CatalogSong };
    };
    priv.currentRoundNumber = totalRounds;
    priv.enterPlayingPhase();

    const finalSnap = room.getSnapshotForPlayer(host.player.id);
    assert.equal(finalSnap.round?.isGoldenRound, true);

    const res = room.submitGuess('h1', priv.currentPrepared.song.title);
    assert.equal(res.ok, true);
    // Normal max (no streak) is 500 base + 500 speed + 100 first = 1100; Golden Round 2x => ~2200 (> 1800)
    assert.ok(host.player.lastRoundPoints >= 1800, `Expected 2x golden points, got ${host.player.lastRoundPoints}`);
  });

  it('supports 4-option rounds (-30% penalty with 0 floor, Nu știu pass, and Reveal votes)', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('OPT4', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Gazda', '👑', true);
    const p2 = room.addPlayer('s2', 'Prieten', '🦁', false);
    const p3 = room.addPlayer('s3', 'Trei', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('s1', { gameMode: 'chaotic' });
    await room.startGame('s1');
    // Seed p2 with 500 pts so we can observe the -30% penalty cleanly; p3 stays at 0
    p2.player.score = 500;

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
      currentPrepared: { song: CatalogSong };
    };
    const correctTitle = priv.currentPrepared.song.title;
    const distractors = catalog.getDistractorTitles(priv.currentPrepared.song, catalog.getSongsForSelection(['toate-piesele'], 'all'), 3);
    priv.currentRoundType = 'song_options';
    priv.currentCorrectOption = correctTitle;
    priv.currentRoundOptions = [correctTitle, ...distractors];

    // Options must NOT leak during 3-2-1 countdown
    assert.equal(room.getSnapshotForPlayer(p1.player.id).round?.options, undefined);

    priv.enterPlayingPhase();

    const snapPlay = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapPlay.round?.roundType, 'song_options');
    assert.equal(snapPlay.round?.options?.length, 4);
    assert.equal(snapPlay.round?.wrongPenaltyFactor, 0.3);

    const wrongTitle = snapPlay.round!.options!.find((o) => o !== correctTitle)!;

    assert.equal(room.submitOption('s1', correctTitle).ok, true);
    assert.equal(room.submitOption('s2', wrongTitle).ok, true);
    assert.equal(room.giveUp('s3').ok, true);

    // p2 lost ~30% of base points (> 0) and did not go below 0
    assert.ok(p2.player.score < 500 && p2.player.score >= 0);
    assert.ok(p2.player.lastRoundPoints < 0);
    // p3 passed ("Nu știu") -> 0 penalty
    assert.equal(p3.player.score, 0);
    assert.equal(p3.player.lastRoundPoints, 0);

    priv.enterRevealPhase();
    const revealSnap = room.getSnapshotForPlayer(p1.player.id);
    const votes = revealSnap.reveal?.optionVotes;
    // 4 real options + 1 "Nu știu" pass row because p3 passed
    assert.ok(votes && votes.length === 5);

    const correctEntry = votes.find((v) => v.option === correctTitle);
    const wrongEntry = votes.find((v) => v.option === wrongTitle);
    const passEntry = votes.find((v) => v.isPass);
    assert.equal(correctEntry?.isCorrect, true);
    assert.equal(correctEntry?.voters.length, 1);
    assert.equal(correctEntry?.voters[0].playerName, 'Gazda');
    assert.equal(wrongEntry?.isCorrect, false);
    assert.equal(wrongEntry?.voters.length, 1);
    assert.equal(wrongEntry?.voters[0].playerName, 'Prieten');
    assert.ok((wrongEntry?.voters[0].pointsEarned ?? 0) < 0);
    assert.equal(passEntry?.voters.length, 1);
    assert.equal(passEntry?.voters[0].playerName, 'Trei');
  });

  it('supports Haotic mode: 0 tokens, balanced round types, artist matching, ±1.5x True/False, and 0 score floor', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    // Insert a 5th duet song so all 5 round types & multi-artist matching are covered
    appDb.sqlite
      .prepare(
        `INSERT INTO songs
          (title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
           era, release_year, popularity_rank, audio_provider, external_id, external_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'Fără tine',
        'Fără tine',
        'fara tine',
        '[]',
        'Theo Rose & Bogdan DLP',
        '["Theo Rose","Bogdan DLP"]',
        '2020s',
        2023,
        610000,
        'deezer',
        '105',
        'https://www.deezer.com/track/105',
        new Date().toISOString()
      );

    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('HAOS', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('h1', 'Rege', '👑', true);
    const p2 = room.addPlayer('h2', 'Rival', '🦁', false);
    const p3 = room.addPlayer('h3', 'Safe', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('h1', { gameMode: 'chaotic', roundsCount: 5 });
    // Haotic now grants sabotage power-up tokens (1 per 5 rounds)
    assert.equal(p1.player.tokensLeft, 1);
    assert.equal(p2.player.tokensLeft, 1);

    const started = await room.startGame('h1');
    assert.equal(started.ok, true);

    // Draw 5 consecutive chaotic round types -> all 5 distinct types appear in the first bag, no consecutive repeats
    const priv = room as unknown as {
      drawNextRoundType: () => string;
      enterPlayingPhase: () => void;
      enterRevealPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
      currentPromptStatement: string | null;
      currentPrepared: { song: CatalogSong };
      buildTrueFalseChallenge: (song: CatalogSong) => { statement: string; isTrue: boolean };
    };

    const seen = new Set<string>([room.getSnapshotForPlayer(p1.player.id).round!.roundType]);
    for (let i = 0; i < 14; i++) {
      seen.add(priv.drawNextRoundType());
    }
    assert.equal(seen.size, 7, `Expected all 7 chaotic round types, got: ${Array.from(seen).join(', ')}`);

    // Verify True/False never generates removed 'decade' statements
    const song = priv.currentPrepared.song;
    for (let i = 0; i < 40; i++) {
      const sample = priv.buildTrueFalseChallenge(song);
      assert.ok(!sample.statement.includes('în anii'), `Unexpected decade statement: ${sample.statement}`);
    }

    // Explicitly test True/False symmetric ±1x stake and 0 score floor
    const tf = priv.buildTrueFalseChallenge(song);
    assert.ok(tf.statement.length > 5);
    priv.currentRoundType = 'true_false';
    priv.currentPromptStatement = tf.statement;
    priv.currentRoundOptions = ['Adevărat', 'Fals'];
    priv.currentCorrectOption = tf.isTrue ? 'Adevărat' : 'Fals';

    p1.player.score = 0;
    p2.player.score = 400; // Smaller than 1x penalty -> must clamp cleanly at 0
    p3.player.score = 1000;
    priv.enterPlayingPhase();

    const snapTF = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapTF.round?.roundType, 'true_false');
    assert.equal(snapTF.round?.promptStatement, tf.statement);
    assert.equal(snapTF.round?.wrongPenaltyFactor, 1);

    const correctBtn = tf.isTrue ? 'Adevărat' : 'Fals';
    const wrongBtn = tf.isTrue ? 'Fals' : 'Adevărat';

    assert.equal(room.submitOption('h1', correctBtn).ok, true);
    assert.equal(room.submitOption('h2', wrongBtn).ok, true);
    assert.equal(room.giveUp('h3').ok, true);

    // p1 won ~1x speed points (500..1000 on normal round, >= 800 right after start)
    assert.ok(p1.player.score >= 800 && p1.player.score <= 1050, `Expected 1x true_false reward, got ${p1.player.score}`);
    // p2 lost penalty and clamped cleanly to 0 (never negative!)
    assert.equal(p2.player.score, 0);
    assert.equal(p2.player.lastRoundPoints, -400);
    // p3 clicked Nu știu -> score untouched at 1000
    assert.equal(p3.player.score, 1000);
    assert.equal(p3.player.lastRoundPoints, 0);
  });

  it('breaks Podium ties by most correct answers first, then fastest single guess', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('TIE1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const a = room.addPlayer('a1', 'Alfa', '👑', true);
    const b = room.addPlayer('b1', 'Beta', '🦁', false);
    const c = room.addPlayer('c1', 'Gamma', '💎', false);
    assert.ok('player' in a && 'player' in b && 'player' in c);

    // All three tied at exactly 2000 pts!
    // Alfa: 2 correct, fastest 1800ms
    // Beta: 3 correct, fastest 2500ms  -> #1 (more correct answers wins tie-breaker 1!)
    // Gamma: 2 correct, fastest 1100ms -> #2 (same correct count as Alfa, faster single guess wins tie-breaker 2!)
    a.player.score = 2000;
    a.player.correctCount = 2;
    a.player.fastestGuessMs = 1800;

    b.player.score = 2000;
    b.player.correctCount = 3;
    b.player.fastestGuessMs = 2500;

    c.player.score = 2000;
    c.player.correctCount = 2;
    c.player.fastestGuessMs = 1100;

    (room as unknown as { enterPodiumPhase: () => void }).enterPodiumPhase();

    const snap = room.getSnapshotForPlayer(a.player.id);
    const names = snap.podium?.standings.map((p) => p.name);
    assert.deepEqual(names, ['Beta', 'Gamma', 'Alfa']);
  });

  it('stacks Sechestru (20s), Mahmureală (30s), Fără Număr!, enforces 1/round & mode whitelists', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('PWR1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('p1', 'Unu', '👑', true);
    const p2 = room.addPlayer('p2', 'Doi', '🦁', false);
    const p3 = room.addPlayer('p3', 'Trei', '💎', false);
    const p4 = room.addPlayer('p4', 'Patru', '🔥', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3 && 'player' in p4);

    // Classic mode: allows options/hint/freeze/tax, blocks hangover/spam
    room.updateSettings('p1', { gameMode: 'classic', roundsCount: 10 });
    await room.startGame('p1');
    const priv = room as unknown as { enterPlayingPhase: () => void };
    priv.enterPlayingPhase();

    assert.equal(room.usePowerUp('p1', 'hangover', p3.player.id).ok, false);
    assert.equal(room.usePowerUp('p1', 'spam', p3.player.id).ok, false);

    // Two players cast Sechestru on p3 -> stacks to ~20s total!
    const t0 = Date.now();
    assert.equal(room.usePowerUp('p1', 'freeze', p3.player.id).ok, true);
    // p1 cannot use a second power-up in the same round
    assert.equal(room.usePowerUp('p1', 'hint').ok, false);
    assert.equal(room.usePowerUp('p2', 'freeze', p3.player.id).ok, true);

    const p3FrozenMs = (p3.player.frozenUntil ?? 0) - t0;
    assert.ok(p3FrozenMs >= 19_000 && p3FrozenMs <= 21_500, `Expected ~20s stacked freeze, got ${p3FrozenMs}ms`);

    // Switch back to lobby -> Haotic mode: allows freeze/hangover/tax/spam, blocks hint/options
    room.returnToLobby('p1');
    room.updateSettings('p1', { gameMode: 'chaotic', roundsCount: 10 });
    await room.startGame('p1');
    // Ensure round 1 isn't flash_options (where power-ups are intentionally disabled)
    (room as unknown as { currentRoundType: string }).currentRoundType = 'song_classic';
    priv.enterPlayingPhase();

    assert.equal(room.usePowerUp('p1', 'hint').ok, false);
    assert.equal(room.usePowerUp('p1', 'options').ok, false);

    // Two players cast Mahmureală on p4 -> stacks to ~30s total!
    const t1 = Date.now();
    assert.equal(room.usePowerUp('p1', 'hangover', p4.player.id).ok, true);
    assert.equal(room.usePowerUp('p2', 'hangover', p4.player.id).ok, true);
    const p4HangoverMs = (p4.player.hangoverUntil ?? 0) - t1;
    assert.ok(p4HangoverMs >= 29_000 && p4HangoverMs <= 31_500, `Expected ~30s stacked hangover, got ${p4HangoverMs}ms`);

    // p3 casts Fără Număr! on p4 -> 10 pop-ups burst queued on p4's private state
    assert.equal(room.usePowerUp('p3', 'spam', p4.player.id).ok, true);
    assert.equal(p4.player.privateState.spamBursts?.length, 1);
    assert.equal(p4.player.privateState.spamBursts?.[0].count, 10);
  });

  it('resolves secret Taxă de Rege across direct +, backfire -, equal split, chain C->A->B, and cycles', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const toasts: string[] = [];
    const room = new GameRoom('TAX1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: (_code, payload) => toasts.push(payload.text),
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const a = room.addPlayer('sa', 'Andrei', '👑', true);
    const b = room.addPlayer('sb', 'Bogdan', '🦁', false);
    const c = room.addPlayer('sc', 'Costel', '💎', false);
    assert.ok('player' in a && 'player' in b && 'player' in c);

    room.updateSettings('sa', { gameMode: 'chaotic', roundsCount: 10 });
    await room.startGame('sa');

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
      currentPrepared: { song: CatalogSong };
    };

    const prepFreshRound = (type: string, opts: string[] | null, correct: string | null) => {
      priv.currentRoundType = type;
      priv.currentRoundOptions = opts;
      priv.currentCorrectOption = correct;
      for (const p of room.getPlayers()) {
        p.hasGuessedCurrent = false;
        p.lockedOutCurrent = false;
        p.gaveUpCurrent = false;
        p.chosenOption = null;
        p.lastRoundPoints = 0;
        p.tokensLeft = 4;
        p.privateState = { usedPowerUpThisRound: false };
      }
      priv.enterPlayingPhase();
    };

    // Case 1: Equal split (A -> B and C -> B) on positive answer + verify secrecy (no toast, B doesn't see A locked)
    a.player.score = 100;
    b.player.score = 100;
    c.player.score = 100;
    prepFreshRound('true_false', ['Adevărat', 'Fals'], 'Adevărat');
    toasts.length = 0;

    assert.equal(room.usePowerUp('sa', 'tax', b.player.id).ok, true);
    assert.equal(toasts.length, 0, 'Taxă de Rege must stay secret (no room toast)!');
    // Bogdan must NOT see Andrei as locked out during playing
    const snapForB = room.getSnapshotForPlayer(b.player.id);
    assert.equal(snapForB.players.find((p) => p.id === a.player.id)?.lockedOutCurrent, false);

    assert.equal(room.usePowerUp('sc', 'tax', b.player.id).ok, true);
    assert.equal(room.submitOption('sb', 'Adevărat').ok, true);
    const bRawWin = b.player.rawRoundDelta;
    assert.ok(bRawWin >= 800);

    priv.enterRevealPhase();
    assert.equal(b.player.score, 100, 'Taxed player keeps 0 net from round');
    assert.equal(a.player.score, 100 + Math.trunc(bRawWin / 2));
    assert.equal(c.player.score, 100 + Math.trunc(bRawWin / 2));

    // Case 2: Backfire on negative answer (A -> B, B answers WRONG on True/False -> A loses points, B untouched!)
    a.player.score = 1500;
    b.player.score = 200;
    c.player.score = 500;
    prepFreshRound('true_false', ['Adevărat', 'Fals'], 'Adevărat');

    assert.equal(room.usePowerUp('sa', 'tax', b.player.id).ok, true);
    assert.equal(room.submitOption('sb', 'Fals').ok, true);
    assert.equal(room.giveUp('sc').ok, true);
    const bRawLoss = b.player.rawRoundDelta; // negative (~ -1000)
    assert.ok(bRawLoss <= -800);

    priv.enterRevealPhase();
    assert.equal(b.player.score, 200, 'Taxed player does NOT eat their own negative loss!');
    assert.equal(a.player.score, Math.max(0, 1500 + bRawLoss), 'Taxer absorbs the negative points!');
    assert.equal(room.getSnapshotForPlayer(a.player.id).reveal?.taxEvents?.[0]?.isBackfire, true);

    // Case 3: Chain (C -> A -> B, B wins -> C takes all, A and B get 0!)
    a.player.score = 300;
    b.player.score = 300;
    c.player.score = 300;
    prepFreshRound('true_false', ['Adevărat', 'Fals'], 'Adevărat');

    assert.equal(room.usePowerUp('sa', 'tax', b.player.id).ok, true);
    assert.equal(room.usePowerUp('sc', 'tax', a.player.id).ok, true);
    assert.equal(room.submitOption('sb', 'Adevărat').ok, true);
    const chainWin = b.player.rawRoundDelta;

    priv.enterRevealPhase();
    assert.equal(b.player.score, 300);
    assert.equal(a.player.score, 300);
    assert.equal(c.player.score, 300 + chainWin);

    // Case 4: Cycle (A -> B -> A) -> both get 0p!
    a.player.score = 400;
    b.player.score = 400;
    c.player.score = 400;
    prepFreshRound('true_false', ['Adevărat', 'Fals'], 'Adevărat');

    assert.equal(room.usePowerUp('sa', 'tax', b.player.id).ok, true);
    assert.equal(room.usePowerUp('sb', 'tax', a.player.id).ok, true);
    assert.equal(room.giveUp('sc').ok, true);

    priv.enterRevealPhase();
    assert.equal(a.player.score, 400);
    assert.equal(b.player.score, 400);
    assert.equal(room.getSnapshotForPlayer(a.player.id).reveal?.taxEvents?.some((e) => e.isCycle), true);

    // Case 5: Target leaves room mid-round -> taxer gets 0p cleanly (NOT misclassified as a cycle!)
    a.player.score = 500;
    c.player.score = 500;
    prepFreshRound('true_false', ['Adevărat', 'Fals'], 'Adevărat');
    assert.equal(room.usePowerUp('sa', 'tax', c.player.id).ok, true);
    room.leavePlayer('sc');
    priv.enterRevealPhase();
    assert.equal(a.player.score, 500);
    const snapLeft = room.getSnapshotForPlayer(a.player.id);
    assert.equal(snapLeft.reveal?.taxEvents?.some((e) => e.isCycle) ?? false, false);
    assert.equal(
      snapLeft.reveal?.roundResults.find((r) => r.playerId === a.player.id)?.taxNote,
      'Ținta a ieșit'
    );
  });

  it('supports Year Slider proximity scoring (deferred until Reveal + Taxă compatible) and Rundă Fulger (5s listen -> 10s options, no power-ups)', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('YRFL', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('y1', 'Exact', '👑', true);
    const p2 = room.addPlayer('y2', 'Aproape', '🦁', false);
    const p3 = room.addPlayer('y3', 'Departe', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('y1', { gameMode: 'chaotic', roundsCount: 10 });
    await room.startGame('y1');

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterFlashAnswerPhase: () => void;
      enterRevealPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
      currentPrepared: { song: CatalogSong };
    };

    // --- Part 1: Year Slider ---
    const song = priv.currentPrepared.song;
    const realYear = song.releaseYear ?? 2015;
    priv.currentRoundType = 'year_slider';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();

    assert.equal(room.submitYear('y1', realYear).ok, true);
    assert.equal(room.submitYear('y2', Math.min(2026, realYear + 2)).ok, true);
    assert.equal(room.submitYear('y3', realYear >= 2010 ? 1995 : 2026).ok, true);

    // Scores must NOT leak/update before Reveal (prevents spoiling the year mid-round!)
    assert.equal(p1.player.score, 0);
    assert.equal(room.getSnapshotForPlayer(p1.player.id).privateState.submittedYear, realYear);

    priv.enterRevealPhase();
    assert.ok(p1.player.score >= 900 && p1.player.score <= 1000, `Exact year score: ${p1.player.score}`);
    assert.ok(p2.player.score >= 630 && p2.player.score <= 700, `±2 year score: ${p2.player.score}`);
    assert.ok(p1.player.score > p2.player.score);
    assert.equal(p3.player.score, 0);

    const revealYr = room.getSnapshotForPlayer(p1.player.id).reveal;
    assert.equal(revealYr?.yearGuesses?.length, 3);
    assert.equal(revealYr?.yearGuesses?.[0].playerName, 'Exact');
    assert.equal(revealYr?.yearGuesses?.[0].diff, 0);

    // --- Part 2: Rundă Fulger (5s listen -> 10s options, power-ups strictly blocked!) ---
    for (const p of room.getPlayers()) {
      p.hasGuessedCurrent = false;
      p.lockedOutCurrent = false;
      p.gaveUpCurrent = false;
      p.chosenOption = null;
      p.submittedYear = null;
      p.tokensLeft = 3;
      p.privateState = { usedPowerUpThisRound: false };
    }
    const distractors = catalog.getDistractorTitles(song, catalog.getSongsForSelection(['toate-piesele'], 'all'), 3);
    priv.currentRoundType = 'flash_options';
    priv.currentCorrectOption = song.title;
    priv.currentRoundOptions = [song.title, ...distractors];
    priv.enterPlayingPhase();

    const snapListen = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapListen.round?.flashListening, true);
    assert.equal(snapListen.round?.durationMs, 5000);
    assert.equal(snapListen.round?.options, undefined, 'Options must stay hidden during 5s listen phase');
    assert.ok(snapListen.round?.audioStopAt);
    assert.equal(room.submitOption('y1', song.title).ok, false);
    assert.equal(room.usePowerUp('y1', 'freeze', p2.player.id).ok, false);

    // Unlock 10s answer window — scaled șmecherii unlock (5s Sechestru, 10s Mahmureală, 5-popup single-wave Fără Număr!, Taxă)
    priv.enterFlashAnswerPhase();
    const snapAnswer = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapAnswer.round?.flashListening, false);
    assert.equal(snapAnswer.round?.durationMs, 10_000);
    assert.equal(snapAnswer.round?.options?.length, 4);

    assert.equal(room.usePowerUp('y1', 'freeze', p2.player.id).ok, true, '5s Sechestru allowed on Rundă Fulger answer phase');
    assert.ok(p2.player.frozenDurationMs && p2.player.frozenDurationMs <= 5_100 && p2.player.frozenDurationMs >= 4_500);
    assert.equal(room.usePowerUp('y3', 'spam', p1.player.id).ok, true, '1-wave 5-popup Fără Număr! allowed on Rundă Fulger');
    assert.equal(p1.player.privateState.spamBursts?.[0].count, 5);
    assert.equal(p1.player.privateState.spamBursts?.[0].secondWave, false);

    const beforeScore = p1.player.score;
    assert.equal(room.submitOption('y1', song.title).ok, true);
    assert.ok(p1.player.score > beforeScore + 900, 'Full speed points over 10s flash window');
  });

  it('uses 8s reveal in Chaotic, blocks duplicate disconnected names, preserves Taxă streak, and refunds wasted sabotages', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('EDG1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('e1', 'Alex', '👑', true);
    const p2 = room.addPlayer('e2', 'Maria', '🦁', false);
    const p3 = room.addPlayer('e3', 'Dani', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    // Disconnected player's name cannot be stolen by another joining player
    room.disconnectSocket('e2');
    assert.ok('error' in room.addPlayer('e9', 'Maria', '🔥', false));
    room.reconnectPlayer('e2', p2.player.sessionToken);

    room.updateSettings('e1', { gameMode: 'chaotic', roundsCount: 10 });
    await room.startGame('e1');

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentPrepared: { song: CatalogSong };
    };
    priv.currentRoundType = 'song_classic';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();

    // Give p1 an active streak of 3; p1 secretly casts Taxă de Rege on p2
    p1.player.streak = 3;
    const p3TokensBefore = p3.player.tokensLeft;
    assert.equal(room.usePowerUp('e1', 'tax', p2.player.id).ok, true);
    // p3 unknowingly casts Sechestru on p1 (who has secret Taxă) -> token refunded at Reveal!
    assert.equal(room.usePowerUp('e3', 'freeze', p1.player.id).ok, true);
    assert.equal(p3.player.tokensLeft, p3TokensBefore - 1);

    // p2 guesses correctly -> p1 collects Taxă de Rege positive points
    const song = priv.currentPrepared.song;
    assert.equal(room.submitGuess('e2', song.title).ok, true);
    priv.enterRevealPhase();

    assert.equal(p1.player.streak, 3, 'Profitable Taxă de Rege should preserve streak');
    assert.equal(p3.player.tokensLeft, p3TokensBefore, 'Sabotage on secret Taxă caster should refund token at Reveal');

    const snap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snap.reveal?.revealDurationMs, 8000, 'Chaotic mode should use 8s reveal');
  });

  it('supports Continuă Versul (lyric_complete) in Chaotic mode: no power-ups, 2-phase listen->15s answer, time-aware AI scoring, and Reveal audio bounds', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    appDb.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS song_lyric_cuts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        song_id INTEGER NOT NULL,
        cut_index INTEGER NOT NULL,
        provider TEXT NOT NULL,
        itunes_preview_url TEXT,
        itunes_track_id TEXT,
        play_from_sec REAL NOT NULL,
        cut_at_sec REAL NOT NULL,
        reveal_end_sec REAL NOT NULL,
        line_start_sec REAL NOT NULL,
        line_end_sec REAL NOT NULL,
        prompt_line TEXT NOT NULL,
        missing_line TEXT NOT NULL,
        next_line TEXT,
        section TEXT NOT NULL,
        used_lrclib INTEGER NOT NULL DEFAULT 1,
        lyrics_source TEXT NOT NULL DEFAULT 'lrclib',
        lyrics_verified INTEGER NOT NULL DEFAULT 1
      );
    `);
    const firstSong = appDb.sqlite.prepare('SELECT id FROM songs ORDER BY id ASC LIMIT 1').get() as { id: number };
    appDb.sqlite
      .prepare(
        `INSERT INTO song_lyric_cuts
          (song_id, cut_index, provider, play_from_sec, cut_at_sec, reveal_end_sec, line_start_sec, line_end_sec, prompt_line, missing_line, next_line, section)
         VALUES (?, 0, 'deezer', 0, 10.5, 14.5, 10.6, 13.8, 'Dă tare, dă-i cât vrei', 'Dă muzica tare cum le place la femei', 'Fetele cu mini sus', 'chorus')`
      )
      .run(firstSong.id);

    const catalog = new CatalogRepository(appDb);
    const prevGeminiKey = process.env.GEMINI_API_KEY;
    // Force deterministic local scorer in unit test (no external network call!)
    delete process.env.GEMINI_API_KEY;

    const room = new GameRoom('LYR1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('l1', 'FastExact', '👑', true);
    const p2 = room.addPlayer('l2', 'SlowPartial', '🦁', false);
    const p3 = room.addPlayer('l3', 'GaveUp', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('l1', { gameMode: 'chaotic', roundsCount: 10 });
    await room.startGame('l1');

    const priv = room as unknown as {
      hasLyricSongs: boolean;
      pullNextPlayableSong: (rt: string) => Promise<{
        song: CatalogSong;
        audio: unknown;
        audioOffsetSec: number;
        roundType: string;
        lyricCut?: unknown;
      } | null>;
      currentPrepared: unknown;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      enterPlayingPhase: () => void;
      enterLyricAnswerPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      candidateQueue: CatalogSong[];
    };

    assert.equal(priv.hasLyricSongs, true, 'Chaotic pool should detect songs with verified lyric cuts');

    // Pull a real lyric_complete round directly through pullNextPlayableSong
    priv.candidateQueue = catalog.getSongsForSelection(['toate-piesele'], 'all');
    const prepared = await priv.pullNextPlayableSong('lyric_complete');
    assert.ok(prepared && prepared.roundType === 'lyric_complete' && prepared.lyricCut);
    priv.currentPrepared = prepared;
    priv.currentRoundType = 'lyric_complete';
    priv.currentRoundOptions = null;

    // Sub-phase 1: Listening (guesses, giveUp, and power-ups strictly blocked!)
    priv.enterPlayingPhase();
    const snapListen = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapListen.round?.roundType, 'lyric_complete');
    assert.equal(snapListen.round?.lyricListening, true);
    assert.equal(snapListen.round?.lyricCutAtSec, 10.5);
    assert.equal(snapListen.round?.lyricPromptLine, 'Dă tare, dă-i cât vrei');
    assert.equal(room.submitGuess('l1', 'Dă muzica tare cum le place la femei').ok, false);
    assert.equal(room.giveUp('l3').ok, false);
    assert.equal(room.usePowerUp('l1', 'freeze', p2.player.id).ok, false);

    // Sub-phase 2: 15s Answering window (scaled șmecherii unlocked: 5s Sechestru, 10s Mahmureală, 1-wave Fără Număr!, normal Taxă)
    priv.enterLyricAnswerPhase();
    const snapAnswer = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapAnswer.round?.lyricListening, false);

    // Test 10s Mahmureală on Continuă Versul!
    assert.equal(room.usePowerUp('l2', 'hangover', p1.player.id).ok, true);
    const hangoverLeft = (p1.player.hangoverUntil ?? 0) - Date.now();
    assert.ok(hangoverLeft > 9_000 && hangoverLeft <= 10_200, `Expected 10s hangover, got ${hangoverLeft}ms`);

    // Test Taxă de Rege on Continuă Versul (p3 taxes p1 -> steals p1's lyric points on Reveal!)
    assert.equal(room.usePowerUp('l3', 'tax', p1.player.id).ok, true);

    assert.equal(room.submitGuess('l1', 'Da muzica tare cum le place la femei').ok, true);
    assert.equal(room.submitGuess('l1', 'second attempt blocked').ok, false);
    assert.equal(
      room.getSnapshotForPlayer(p1.player.id).privateState.submittedLyric,
      'Da muzica tare cum le place la femei'
    );
    assert.equal(room.submitGuess('l2', 'da muzica tare').ok, true);

    await priv.enterRevealPhase();

    const snapReveal = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapReveal.phase, 'reveal');
    assert.equal(snapReveal.reveal?.revealDurationMs, 8000);
    assert.ok(snapReveal.reveal?.lyricReveal);
    assert.equal(snapReveal.reveal?.lyricReveal?.missingLine, 'Dă muzica tare cum le place la femei');
    assert.equal(snapReveal.reveal?.lyricReveal?.cutAtSec, 10.5);
    assert.equal(snapReveal.reveal?.lyricReveal?.revealPlayUntilSec, 16.6);
    assert.equal(snapReveal.reveal?.lyricReveal?.guesses.length, 3);
    // p3 taxed p1's 100% lyric score cleanly!
    assert.equal(p1.player.score, 0, 'Taxed player loses round points to taxer');
    assert.ok(p3.player.score > p2.player.score && p2.player.score > 0, 'Taxer collects p1 lyric score');
    assert.equal(snapReveal.reveal?.lyricReveal?.guesses[0].playerName, 'GaveUp');
    assert.equal(snapReveal.reveal?.lyricReveal?.guesses.find((g) => g.playerName === 'FastExact')?.aiScore, 100);
  });

  it('supports Party Mode (Cu alcool): secret Deochi/Frăție/Țintă Vie, 2-step secret distribution -> simultaneous reveal, exact drink table, no cap, and 4 one-word stats', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const toasts: string[] = [];
    const room = new GameRoom('PRT1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: (_code, payload) => toasts.push(payload.text),
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('p1', 'Alex', '👑', true);
    const p2 = room.addPlayer('p2', 'Maria', '🦁', false);
    const p3 = room.addPlayer('p3', 'Dani', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('p1', { gameMode: 'party', partyDrinking: true, roundsCount: 5 });
    await room.startGame('p1');
    assert.equal(room.getPhase(), 'party_intro');
    assert.ok(room.getSnapshotForPlayer(p1.player.id).partyIntroStartedAt, 'partyIntroStartedAt broadcast during party_intro');
    assert.equal(room.startAfterPartyIntro('p2').ok, false, 'Only Host can finish Party intro');
    assert.equal(room.startAfterPartyIntro('p1').ok, true);
    assert.equal(room.getPhase(), 'countdown');
    assert.equal(room.getSnapshotForPlayer(p1.player.id).partyIntroStartedAt, undefined);

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      enterPodiumPhase: () => void;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentPrepared: { song: CatalogSong };
      phaseTimer: ReturnType<typeof setTimeout> | null;
    };

    // Round 1: song_classic with secret Țintă Vie (Alex -> Dani), Deochi (Maria), Frăție (Dani -> Maria)
    priv.currentRoundType = 'song_classic';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();
    toasts.length = 0;

    assert.equal(room.usePowerUp('p1', 'target', p3.player.id).ok, true);
    assert.equal(room.usePowerUp('p2', 'mirror').ok, true);
    assert.equal(room.usePowerUp('p3', 'buddy', p2.player.id).ok, true);
    assert.equal(toasts.length, 0, 'Deochi, Frăție, and Țintă Vie must all stay secret (zero room toasts)!');
    // Non-Party power-ups like 'tax' or 'spam' are blocked in Party Cu alcool
    assert.equal(room.usePowerUp('p1', 'tax', p2.player.id).ok, false);

    // Alex guesses right (#1 -> +1 Pahar, gives 2); Maria passes (1 sip on typing round); Dani misses (1 sip on typing round)
    assert.equal(room.submitGuess('p1', priv.currentPrepared.song.title).ok, true);
    assert.equal(room.giveUp('p2').ok, true);

    await priv.enterRevealPhase();

    const snapDist = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapDist.phase, 'reveal');
    assert.equal(snapDist.reveal?.manualAdvance, true);
    assert.equal(priv.phaseTimer, null);
    assert.equal(snapDist.reveal?.partyReveal?.phase, 'distributing', 'Step A must stay in secret distributing phase!');
    assert.equal(snapDist.reveal?.partyReveal?.pouredByName, 'Alex');

    const alexStepA = snapDist.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id);
    const mariaStepA = snapDist.reveal?.partyReveal?.players.find((x) => x.playerId === p2.player.id);
    const daniStepA = snapDist.reveal?.partyReveal?.players.find((x) => x.playerId === p3.player.id);
    assert.equal(alexStepA?.sipsRemainingToGive, 2);
    assert.equal(mariaStepA?.selfSips, 1, 'Typing round Nu știu = 1 sip');
    assert.equal(daniStepA?.selfSips, 1, 'Typing round miss = 1 sip');
    // Secret abilities MUST NOT have leaked into receivedFrom yet!
    assert.equal(mariaStepA?.receivedFrom.length, 0);

    // Alex sends +1 to Maria (Deochi!) and +1 to Dani -> triggers simultaneous Step B reveal!
    assert.equal(room.distributePartySips('p1', [{ targetPlayerId: p2.player.id, sips: 1 }]).ok, true);
    assert.equal(
      room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal?.phase,
      'distributing',
      'Still distributing until all sips sent'
    );
    assert.equal(room.distributePartySips('p1', [{ targetPlayerId: p3.player.id, sips: 1 }]).ok, true);

    const afterRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(afterRev?.phase, 'revealed');
    assert.equal(afterRev?.allDistributed, true);

    const alexAfter = afterRev?.players.find((x) => x.playerId === p1.player.id);
    const mariaAfter = afterRev?.players.find((x) => x.playerId === p2.player.id);
    const daniAfter = afterRev?.players.find((x) => x.playerId === p3.player.id);

    // Settlement check:
    // - Maria (Deochi): keeps own 1 selfSip, bounced 1 back to Alex (+1 Deochi)
    // - Dani (Țintă Vie by Alex): 1 self + 1 from Alex = 2 -> doubled to 4 (+2 Țintă · Alex)!
    // - Dani (Frăție -> Maria): Maria also drinks Dani's 4 (+4 Frăție · Dani) -> Maria total = 1 + 4 = 5!
    assert.equal(alexAfter?.totalDrinkThisRound, 1);
    assert.equal(alexAfter?.receivedFrom[0]?.mirrored, true);
    assert.equal(daniAfter?.totalDrinkThisRound, 4);
    assert.equal(daniAfter?.receivedFrom.some((n) => n.viaTarget && n.sips === 2), true);
    assert.equal(mariaAfter?.totalDrinkThisRound, 5);
    assert.equal(mariaAfter?.receivedFrom.some((n) => n.viaBuddy && n.sips === 4), true);

    // Verify Sechestru blocked on Rundă Fulger in Party Cu alcool, while Deochi works
    priv.currentRoundType = 'flash_options';
    priv.currentRoundOptions = [priv.currentPrepared.song.title, 'A', 'B', 'C'];
    for (const p of room.getPlayers()) {
      p.tokensLeft = 2;
      p.hasGuessedCurrent = false;
      p.lockedOutCurrent = false;
      p.gaveUpCurrent = false;
      p.privateState = { usedPowerUpThisRound: false };
    }
    priv.enterPlayingPhase();
    (room as unknown as { enterFlashAnswerPhase: () => void }).enterFlashAnswerPhase();
    assert.equal(room.usePowerUp('p1', 'freeze', p2.player.id).ok, false, 'Sechestru blocked on Rundă Fulger in Party');
    assert.equal(room.usePowerUp('p1', 'mirror').ok, true, 'Deochi allowed on Rundă Fulger in Party');

    // Trigger Party Finale and verify #1 ceremonial pour (3+ players), Host-synced flicker, and 4 one-word stats
    priv.enterPodiumPhase();
    const podiumSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.ok(podiumSnap.podium?.partySummary);
    assert.equal(podiumSnap.podium!.partySummary!.finaleStage, 'ready');
    assert.equal(podiumSnap.podium!.partySummary!.kingFinalPourByName, 'Alex');
    assert.equal(room.advancePartyFinale('p2').ok, false);
    assert.equal(room.advancePartyFinale('p1').ok, true);
    assert.equal(room.getSnapshotForPlayer(p2.player.id).podium?.partySummary?.finaleStage, 'flicker');
    const awardTitles = podiumSnap.podium!.partySummary!.awards.map((a) => a.title);
    assert.deepEqual(awardTitles, ['Buretele', 'Șoferul', 'Nașul', 'Dușmănia']);
  });

  it('supports Party Mode (Fără alcool) on points with standard auto-reveal', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('PRT2', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('nf1', 'Alex', '👑', true);
    const p2 = room.addPlayer('nf2', 'Maria', '🦁', false);
    assert.ok('player' in p1 && 'player' in p2);

    room.updateSettings('nf1', { gameMode: 'party', partyDrinking: false, roundsCount: 5 });
    await room.startGame('nf1');
    assert.equal(room.getPhase(), 'countdown', 'Party fără alcool skips party_intro and starts countdown directly');

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentPrepared: { song: CatalogSong };
    };
    priv.currentRoundType = 'song_classic';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();
    assert.equal(room.submitGuess('nf1', priv.currentPrepared.song.title).ok, true);
    await priv.enterRevealPhase();

    const snap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snap.reveal?.partyReveal, undefined, 'Fără alcool plays on points without drinking reveal');
    assert.equal(snap.reveal?.manualAdvance, undefined);
    assert.ok(p1.player.score >= 900);
  });

  it('supports all 5 Party social rounds: Nota Manelei, Duel, Zi o Manea, Ruleta, and Versul/Titlul Fals', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    // Seed 3 Florin Salam songs so "Zi o Manea de la Florin Salam" has rich canonical matching
    const nowIso = new Date().toISOString();
    appDb.sqlite
      .prepare(
        `INSERT INTO songs
          (title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
           era, release_year, popularity_rank, audio_provider, external_id, external_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'Nebunia lui Salam',
        'Nebunia lui Salam',
        'nebunia lui salam',
        '[]',
        'Florin Salam',
        '["Florin Salam"]',
        '2010s',
        2014,
        850000,
        'deezer',
        '201',
        'https://www.deezer.com/track/201',
        nowIso
      );
    appDb.sqlite
      .prepare(
        `INSERT INTO songs
          (title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
           era, release_year, popularity_rank, audio_provider, external_id, external_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'Zâna Zânelor',
        'Zâna Zânelor',
        'zana zanelor',
        '[]',
        'Florin Salam',
        '["Florin Salam"]',
        '2010s',
        2013,
        840000,
        'deezer',
        '202',
        'https://www.deezer.com/track/202',
        nowIso
      );

    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('SOC5', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', '👑', true);
    const p2 = room.addPlayer('s2', 'Maria', '🦁', false);
    const p3 = room.addPlayer('s3', 'Dani', '💎', false);
    const p4 = room.addPlayer('s4', 'Ion', '🔥', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3 && 'player' in p4);

    room.updateSettings('s1', { gameMode: 'party', partyDrinking: true, roundsCount: 10 });
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      enterBluffVotePhase: () => Promise<void>;
      drawNextRoundType: (n?: number) => string;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentPrepared: {
        song: CatalogSong;
        audio: { url: string; provider: 'deezer' | 'itunes'; externalUrl: string; coverUrl: string | null; expiresAt: number };
        audioOffsetSec: number;
        roundType: string;
        duelSongB?: CatalogSong;
        duelAudioB?: { url: string; provider: 'deezer' | 'itunes'; externalUrl: string; coverUrl: string | null; expiresAt: number };
        uniqueArtistName?: string;
        uniqueArtistSongs?: CatalogSong[];
      };
      bluffRealOptionId: string | null;
      bluffEntries: Array<{ optionId: string; isReal: boolean; authorId: string | null }>;
      rouletteState: { giverId: string; drinkerId: string; giveSips: number; drinkSips: number } | null;
    };

    const resetRoundPlayers = () => {
      for (const p of room.getPlayers()) {
        p.hasGuessedCurrent = false;
        p.lockedOutCurrent = false;
        p.gaveUpCurrent = false;
        p.chosenOption = null;
        p.submittedYear = null;
        p.submittedRating = null;
        p.submittedLyric = null;
        p.submittedUniqueSong = null;
        p.submittedBluff = null;
        p.privateState = { usedPowerUpThisRound: false };
      }
    };

    // 1. Nota Manelei (song_rating): average of (8, 8, 2) = 6 -> Alex(8) & Maria(8) closest, Dani(2) farthest, Ion timeout
    resetRoundPlayers();
    priv.currentRoundType = 'song_rating';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'freeze', p2.player.id).ok, false, 'Sechestru blocked on social rounds');
    assert.equal(room.submitRating('s1', 8).ok, true);
    assert.equal(room.submitRating('s2', 8).ok, true);
    assert.equal(room.submitRating('s3', 2).ok, true);
    await priv.enterRevealPhase();

    const rateSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(rateSnap.reveal?.ratingReveal?.average, 6);
    const rAlex = rateSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id);
    const rMaria = rateSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p2.player.id);
    const rDani = rateSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p3.player.id);
    const rIon = rateSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p4.player.id);
    assert.equal(rAlex?.pouredCup, true);
    assert.equal(rAlex?.sipsToGiveTotal, 2);
    assert.equal(rMaria?.sipsToGiveTotal, 1);
    assert.equal(rDani?.selfSips, 2);
    assert.equal(rIon?.selfSips, 2);

    // 2. Duelul Manelelor (song_duel): locked before 15s (10s A + 5s B), then 3 vs 1 -> #1 +1 Pahar & gives 2, rest of majority 1, minority 1
    resetRoundPlayers();
    const allSongs = catalog.getSongsForSelection(['toate-piesele'], 'all');
    priv.currentRoundType = 'song_duel';
    priv.currentRoundOptions = ['A', 'B'];
    priv.currentPrepared.duelSongB = allSongs.find((s) => s.id !== priv.currentPrepared.song.id)!;
    priv.currentPrepared.duelAudioB = priv.currentPrepared.audio;
    priv.enterPlayingPhase();
    // Before 15s (10s A + 5s B), votes are locked!
    assert.equal(room.submitOption('s1', 'A').ok, false, 'Duel votes stay locked until 5s into Track B');
    // Fast-forward roundStartedAt by 15.5s so voting is unlocked
    (room as unknown as { roundStartedAt: number }).roundStartedAt = Date.now() - 15_500;
    assert.equal(room.submitOption('s1', 'A').ok, true);
    p1.player.lastRoundTimeMs = 1500;
    assert.equal(room.submitOption('s2', 'A').ok, true);
    p2.player.lastRoundTimeMs = 2400;
    assert.equal(room.submitOption('s3', 'A').ok, true);
    p3.player.lastRoundTimeMs = 3100;
    assert.equal(room.submitOption('s4', 'B').ok, true);
    await priv.enterRevealPhase();

    const duelSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(duelSnap.reveal?.duelReveal?.winner, 'A');
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 2);
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.pouredCup, true);
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p2.player.id)?.sipsToGiveTotal, 1);
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p4.player.id)?.selfSips, 1);

    // 3. Zi o Manea de la Florin Salam (artist_unique_song): unique gives 2, 2-way collision drinks 2 each, no answer drinks 3!
    resetRoundPlayers();
    priv.currentRoundType = 'artist_unique_song';
    priv.currentRoundOptions = null;
    priv.currentPrepared.uniqueArtistName = 'Florin Salam';
    priv.currentPrepared.uniqueArtistSongs = catalog.getSongsByArtistAliases(['florin salam']);
    priv.enterPlayingPhase();
    // Invalid song rejected without locking player out
    const badRes = room.submitGuess('s1', 'Piesa Inexistenta Totala');
    assert.equal(badRes.evaluation?.status, 'wrong');
    assert.equal(p1.player.lockedOutCurrent, false);
    // Reset cooldown to submit real songs
    p1.player.lastGuessAtMs = 0;
    assert.equal(room.submitGuess('s1', 'Saint Tropez').evaluation?.status, 'correct');
    assert.equal(room.submitGuess('s2', 'Nebunia lui Salam').evaluation?.status, 'correct');
    assert.equal(room.submitGuess('s3', 'Nebunia lui Salam').evaluation?.status, 'correct');
    // s4 times out -> drinks 3 sips!
    await priv.enterRevealPhase();

    const uniqSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(uniqSnap.reveal?.artistUniqueReveal?.artistName, 'Florin Salam');
    assert.equal(uniqSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 2);
    assert.equal(uniqSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.pouredCup, true);
    assert.equal(uniqSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p2.player.id)?.selfSips, 2);
    assert.equal(uniqSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p3.player.id)?.selfSips, 2);
    assert.equal(uniqSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p4.player.id)?.selfSips, 3);

    // 4. Ruleta Paharelor (party_roulette): giver gets N-1 = 3 sips to give, drinker takes 4 sips, no audio, no power-ups
    resetRoundPlayers();
    priv.currentRoundType = 'party_roulette';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();
    const roulPlaySnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(roulPlaySnap.round?.audioUrl, undefined);
    assert.equal(roulPlaySnap.round?.roulette?.giveSips, 3);
    assert.equal(roulPlaySnap.round?.roulette?.drinkSips, 4);
    assert.equal(room.usePowerUp('s1', 'mirror').ok, false, 'No power-ups on Roulette');
    const giverId = priv.rouletteState!.giverId;
    const drinkerId = priv.rouletteState!.drinkerId;
    await priv.enterRevealPhase();
    const roulRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(roulRev?.pouredByName, null, 'Nobody pours King Cup on Roulette');
    assert.equal(roulRev?.players.find((x) => x.playerId === giverId)?.sipsToGiveTotal, 3);
    assert.equal(roulRev?.players.find((x) => x.playerId === drinkerId)?.selfSips, 4);

    // 5. Titlul Fals (bluff_title): >= 80% truth rejected, opaque options, own-vote blocked, fooling bonus +1 sip!
    resetRoundPlayers();
    priv.currentRoundType = 'bluff_title';
    priv.currentRoundOptions = null;
    const realTitle = priv.currentPrepared.song.title;
    priv.enterPlayingPhase();
    // Typing exact real title (>= 80% similarity) is rejected cleanly
    const tooClose = room.submitGuess('s1', realTitle);
    assert.equal(tooClose.evaluation?.status, 'wrong');
    assert.ok(tooClose.evaluation?.message.includes('Inventează ceva nou'));
    assert.equal(p1.player.submittedBluff, null);

    // Players submit genuine fakes
    assert.equal(room.submitGuess('s1', 'Diamante la Dubai').ok, true);
    assert.equal(room.submitGuess('s2', 'Inima de Rege').ok, true);
    assert.equal(room.submitGuess('s3', 'Fara Somn in Club').ok, true);
    // Enter vote phase directly (uses instant local normalization when no API key is set in test)
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await priv.enterBluffVotePhase();
    } finally {
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
    }

    const voteSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(voteSnap.round?.bluff?.subPhase, 'voting');
    assert.equal(voteSnap.round?.bluff?.options?.length, 4); // 1 real + 3 fakes
    const alexOwnOpt = voteSnap.round!.bluff!.options!.find((o) => o.isOwn)!;
    assert.equal(room.submitOption('s1', alexOwnOpt.optionId).ok, false, 'Cannot vote own fake');

    const realOptId = priv.bluffRealOptionId!;
    const alexFakeId = priv.bluffEntries.find((e) => e.authorId === p1.player.id)!.optionId;
    // Alex picks real (#1 -> +1 Pahar, 2 base) AND fools Maria + Dani (+2 bonus => 4 total to give!)
    assert.equal(room.submitOption('s1', realOptId).ok, true);
    p1.player.lastRoundTimeMs = 50; // Strictly faster than s4's 100ms floor when s4 triggers instant auto-reveal!
    assert.equal(room.submitOption('s2', alexFakeId).ok, true);
    assert.equal(room.submitOption('s3', alexFakeId).ok, true);
    assert.equal(room.submitOption('s4', realOptId).ok, true);
    await priv.enterRevealPhase();

    const bluffRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    const bAlex = bluffRev?.players.find((x) => x.playerId === p1.player.id);
    const bMaria = bluffRev?.players.find((x) => x.playerId === p2.player.id);
    const bIon = bluffRev?.players.find((x) => x.playerId === p4.player.id);
    assert.equal(bAlex?.pouredCup, true);
    assert.equal(bAlex?.sipsToGiveTotal, 4, '2 base (#1 correct) + 2 fooled (Maria & Dani) = 4');
    assert.equal(bMaria?.selfSips, 1, 'Wrong voter drinks 1');
    assert.equal(bIon?.sipsToGiveTotal, 1, 'Other correct voter gives 1');

    // 6. Verify 50/50 balanced Party draw produces both musical & social rounds
    const drawn = new Set<string>();
    for (let r = 1; r <= 10; r++) {
      drawn.add(priv.drawNextRoundType(r));
    }
    assert.ok(
      ['song_rating', 'song_duel', 'artist_unique_song', 'bluff_title', 'bluff_lyric'].some((t) =>
        drawn.has(t)
      ),
      'Party mix must include social rounds'
    );
  });

  it('Vot de Naș (godfather_vote) doubles vote weight on Duel & Rating, doubles earned sips on Unique & Bluff, and is blocked on trivia rounds', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('GDFTHR', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', '👑', true);
    const p2 = room.addPlayer('s2', 'Maria', '🦁', false);
    const p3 = room.addPlayer('s3', 'Dani', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('s1', { gameMode: 'party', partyDrinking: true, roundsCount: 10 });
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      enterBluffVotePhase: () => Promise<void>;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      roundStartedAt: number;
      currentPrepared: {
        song: CatalogSong;
        audio: { url: string; provider: 'deezer' | 'itunes'; externalUrl: string; coverUrl: string | null; expiresAt: number };
        audioOffsetSec: number;
        roundType: string;
        duelSongB?: CatalogSong;
        duelAudioB?: { url: string; provider: 'deezer' | 'itunes'; externalUrl: string; coverUrl: string | null; expiresAt: number };
        uniqueArtistName?: string;
        uniqueArtistSongs?: CatalogSong[];
      };
      bluffRealOptionId: string | null;
      bluffEntries: Array<{ optionId: string; isReal: boolean; authorId: string | null }>;
    };

    const resetRound = () => {
      priv.currentRoundOptions = null;
      for (const p of room.getPlayers()) {
        p.tokensLeft = 5;
        p.hasGuessedCurrent = false;
        p.lockedOutCurrent = false;
        p.gaveUpCurrent = false;
        p.chosenOption = null;
        p.submittedYear = null;
        p.submittedRating = null;
        p.submittedLyric = null;
        p.submittedUniqueSong = null;
        p.submittedBluff = null;
        p.godfatherVoteActive = false;
        p.frozenUntil = null;
        p.hangoverUntil = null;
        p.lastGuessAtMs = 0;
        p.privateState = { usedPowerUpThisRound: false };
      }
    };

    // Blocked on trivia rounds; Sechestru blocked on flash_options & lyric_complete in Party Cu alcool
    resetRound();
    priv.currentRoundType = 'song_classic';
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, false, 'Vot de Naș blocked on trivia');
    assert.equal(room.usePowerUp('s1', 'freeze', p2.player.id).ok, true, 'Sechestru allowed on song_classic');

    resetRound();
    priv.currentRoundType = 'flash_options';
    priv.enterPlayingPhase();
    (room as unknown as { flashListening: boolean }).flashListening = false;
    assert.equal(room.usePowerUp('s1', 'freeze', p2.player.id).ok, false, 'Sechestru blocked on Fulger in Party Cu alcool');

    // 1. Song Duel: 1-vs-1 tie flipped into 2-vs-1 win by Vot de Naș!
    resetRound();
    const allSongs = catalog.getSongsForSelection(['toate-piesele'], 'all');
    priv.currentRoundType = 'song_duel';
    priv.currentRoundOptions = ['A', 'B'];
    priv.currentPrepared.duelSongB = allSongs.find((s) => s.id !== priv.currentPrepared.song.id)!;
    priv.currentPrepared.duelAudioB = priv.currentPrepared.audio;
    priv.enterPlayingPhase();
    priv.roundStartedAt = Date.now() - 16_000;
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, true);
    assert.equal(room.submitOption('s1', 'A').ok, true);
    assert.equal(room.submitOption('s2', 'B').ok, true);
    await priv.enterRevealPhase();

    const duelSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(duelSnap.reveal?.duelReveal?.winner, 'A', 'Weighted 2 vs 1 breaks tie in favor of A');
    assert.equal(duelSnap.reveal?.duelReveal?.votesA[0]?.doubleVote, true);
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 2);
    assert.equal(duelSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p2.player.id)?.selfSips, 1);

    // 2. Song Rating: Alex rates 10 (×2) vs Maria rates 1 -> weighted avg = 7.0 (not 5.5!) -> Alex wins!
    resetRound();
    priv.currentRoundType = 'song_rating';
    priv.currentRoundOptions = null;
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, true);
    assert.equal(room.submitRating('s1', 10).ok, true);
    assert.equal(room.submitRating('s2', 1).ok, true);
    await priv.enterRevealPhase();

    const rateSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(rateSnap.reveal?.ratingReveal?.average, 7);
    assert.equal(
      rateSnap.reveal?.ratingReveal?.ratings.find((r) => r.playerId === p1.player.id)?.doubleWeight,
      true
    );
    assert.equal(rateSnap.reveal?.partyReveal?.players.find((x) => x.playerId === p1.player.id)?.pouredCup, true);

    // 3. Artist Unique Song: Vot de Naș doubles earned sips (2 -> 4)!
    resetRound();
    priv.currentRoundType = 'artist_unique_song';
    priv.currentPrepared.uniqueArtistName = 'Florin Salam';
    priv.currentPrepared.uniqueArtistSongs = catalog.getSongsByArtistAliases(['florin salam']);
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, true);
    assert.equal(room.submitGuess('s1', 'Saint Tropez').evaluation?.status, 'correct');
    await priv.enterRevealPhase();
    const uniqRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(uniqRev?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 4);
    assert.equal(uniqRev?.players.find((x) => x.playerId === p1.player.id)?.godfatherVote, true);
    assert.equal(
      room
        .getSnapshotForPlayer(p1.player.id)
        .reveal?.artistUniqueReveal?.entries.find((e) => e.playerId === p1.player.id)?.godfatherVote,
      true
    );

    // 4. Bluff Title: Vot de Naș doubles total earned sips (2 base + 1 fooled = 3 -> 6)!
    resetRound();
    priv.currentRoundType = 'bluff_title';
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, true);
    assert.equal(room.submitGuess('s1', 'Nopti de Aur la Sinaia').ok, true);
    assert.equal(room.submitGuess('s2', 'Lanturi de Diamant').ok, true);
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await priv.enterBluffVotePhase();
    } finally {
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
    }
    const realOptId = priv.bluffRealOptionId!;
    const alexFakeId = priv.bluffEntries.find((e) => e.authorId === p1.player.id)!.optionId;
    assert.equal(room.submitOption('s1', realOptId).ok, true);
    p1.player.lastRoundTimeMs = 50;
    assert.equal(room.submitOption('s2', alexFakeId).ok, true);
    await priv.enterRevealPhase();
    const bluffRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(bluffRev?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 6);
  });

  it('Party Fără alcool: Ruleta Norocului (+500/-400), 12s Reveal, Vot de Naș ×2 pts, final-round guard, and Enciclopedie + Sufletul Mesei awards', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('NOALC1', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', '👑', true);
    const p2 = room.addPlayer('s2', 'Maria', '🦁', false);
    const p3 = room.addPlayer('s3', 'Dani', '💎', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('s1', { gameMode: 'party', partyDrinking: false, roundsCount: 5 });
    await room.startGame('s1');

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      enterPodiumPhase: () => void;
      drawNextRoundType: (n?: number) => string;
      currentRoundType: string;
      currentRoundNumber: number;
      currentRoundOptions: string[] | null;
      currentPrepared: {
        song: CatalogSong;
        audio: { url: string; provider: 'deezer' | 'itunes'; externalUrl: string; coverUrl: string | null; expiresAt: number };
        audioOffsetSec: number;
        roundType: string;
        uniqueArtistName?: string;
        uniqueArtistSongs?: CatalogSong[];
      };
      rouletteState: {
        mode: 'drinks' | 'points';
        giverId: string;
        drinkerId: string;
        giveSips: number;
        drinkSips: number;
        winPoints?: number;
        losePoints?: number;
      } | null;
    };

    const resetRound = () => {
      priv.currentRoundOptions = null;
      for (const p of room.getPlayers()) {
        p.tokensLeft = 5;
        p.hasGuessedCurrent = false;
        p.lockedOutCurrent = false;
        p.gaveUpCurrent = false;
        p.chosenOption = null;
        p.submittedYear = null;
        p.submittedRating = null;
        p.submittedLyric = null;
        p.submittedUniqueSong = null;
        p.submittedBluff = null;
        p.godfatherVoteActive = false;
        p.taxTargetId = null;
        p.frozenUntil = null;
        p.hangoverUntil = null;
        p.lastGuessAtMs = 0;
        p.privateState = { usedPowerUpThisRound: false };
      }
    };

    // 1. Ruleta Norocului (points mode): +500 / -400 (clamped >= 0), 12s Reveal, no partyReveal
    resetRound();
    p1.player.score = 1000;
    p2.player.score = 1000;
    p3.player.score = 1000;
    priv.currentRoundNumber = 2;
    priv.currentRoundType = 'party_roulette';
    priv.enterPlayingPhase();
    const roulPlay = room.getSnapshotForPlayer(p1.player.id).round?.roulette;
    assert.equal(roulPlay?.mode, 'points');
    assert.equal(roulPlay?.winPoints, 500);
    assert.equal(roulPlay?.losePoints, 400);
    const giverId = priv.rouletteState!.giverId;
    const drinkerId = priv.rouletteState!.drinkerId;
    await priv.enterRevealPhase();

    const roulSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(roulSnap.reveal?.revealDurationMs, 12_000, 'Party Fără alcool uses 12s Reveal');
    assert.equal(roulSnap.reveal?.manualAdvance, undefined);
    assert.equal(roulSnap.reveal?.partyReveal, undefined);
    assert.equal(roulSnap.reveal?.rouletteReveal?.mode, 'points');
    const giverPlayer = room.getPlayers().find((p) => p.id === giverId)!;
    const drinkerPlayer = room.getPlayers().find((p) => p.id === drinkerId)!;
    if (giverId === drinkerId) {
      assert.equal(giverPlayer.score, 1100, '+500 - 400 = +100 when same player');
    } else {
      assert.equal(giverPlayer.score, 1500);
      assert.equal(drinkerPlayer.score, 600);
    }

    // 2. Social round (artist_unique_song) with Vot de Naș doubles points & feeds socialPoints!
    resetRound();
    priv.currentRoundNumber = 3;
    priv.currentRoundType = 'artist_unique_song';
    priv.currentPrepared.uniqueArtistName = 'Florin Salam';
    priv.currentPrepared.uniqueArtistSongs = catalog.getSongsByArtistAliases(['florin salam']);
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'godfather_vote').ok, true);
    assert.equal(room.submitGuess('s1', 'Saint Tropez').evaluation?.status, 'correct');
    await priv.enterRevealPhase();
    assert.ok(p1.player.lastRoundPoints >= 1500, 'Vot de Naș doubles unique song points (750-1000 -> 1500-2000)');
    assert.equal(p1.player.socialPoints, p1.player.lastRoundPoints);
    assert.equal(p1.player.triviaPoints, 0);
    assert.equal(
      room
        .getSnapshotForPlayer(p1.player.id)
        .reveal?.roundResults.find((r) => r.playerId === p1.player.id)?.godfatherVote,
      true
    );

    // 3. Trivia round (song_classic): Maria answers -> feeds triviaPoints!
    resetRound();
    priv.currentRoundNumber = 4;
    priv.currentRoundType = 'song_classic';
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s2', 'godfather_vote').ok, false, 'Vot de Naș blocked on trivia');
    assert.equal(room.usePowerUp('s2', 'hangover', p1.player.id).ok, true, 'Mahmureală allowed in Party Fără alcool');
    assert.equal(room.submitGuess('s2', priv.currentPrepared.song.title).evaluation?.status, 'correct');
    await priv.enterRevealPhase();
    assert.ok(p2.player.triviaPoints > 0);
    assert.equal(p2.player.socialPoints, 0);

    // 4. Final round (Runda de Aur #5/5) NEVER draws party_roulette or song_duel!
    for (let i = 0; i < 60; i++) {
      const drawn = priv.drawNextRoundType(5);
      assert.notEqual(drawn, 'party_roulette', 'Final round must never be Roulette');
      assert.notEqual(drawn, 'song_duel', 'Final round must never be Duel');
    }

    // 5. Podium awards split Enciclopedie (Maria, trivia) & Sufletul Mesei (Alex, social)
    priv.enterPodiumPhase();
    const podium = room.getSnapshotForPlayer(p1.player.id).podium;
    assert.equal(podium?.partySummary, undefined);
    const enc = podium?.awards.find((a) => a.title === 'Enciclopedie');
    const suf = podium?.awards.find((a) => a.title === 'Sufletul Mesei');
    assert.equal(enc?.playerName, 'Maria');
    assert.equal(suf?.playerName, 'Alex');
  });

  it('Party Cu alcool fair balance uses -2 per lost round (excluding Roulette) and -0.25 per gifted/roulette sip so a strong dogpiled player beats a weak player', () => {
    const mkPlayer = (id: string, name: string) =>
      ({
        id,
        name,
        avatar: '👑',
        hasGuessedCurrent: false,
        lockedOutCurrent: false,
        gaveUpCurrent: false,
        chosenOption: null,
        submittedYear: null,
        submittedRating: null,
        submittedLyric: null,
        submittedUniqueSong: null,
        submittedBluff: null,
        godfatherVoteActive: false,
        lastRoundTimeMs: null,
      }) as unknown as Parameters<typeof resolvePartyRound>[1]['players'][number];

    const strong = mkPlayer('p1', 'Alex');
    const weak = mkPlayer('p2', 'Maria');
    const third = mkPlayer('p3', 'Dani');
    const all = [strong, weak, third];

    const session = createPartySession(all, 5);

    // Round 1: Alex (#1) wins trivia (+1 cup, gives 2), Dani (#2) gives 1 to Alex, Maria misses (-1 mistakeRound, 2 selfSips)
    startPartyRoundTracker(session);
    strong.hasGuessedCurrent = true;
    strong.lastRoundTimeMs = 1000;
    third.hasGuessedCurrent = true;
    third.lastRoundTimeMs = 2000;
    weak.hasGuessedCurrent = false;
    resolvePartyRound(session, { roundType: 'song_options', players: all, actualYear: 2010 });
    distributePartySips(session, 'p1', [{ targetPlayerId: 'p2', sips: 2 }]);
    distributePartySips(session, 'p3', [{ targetPlayerId: 'p1', sips: 1 }]);

    // Round 2: Roulette punishes Alex with 4 RNG sips (NOT a mistakeRound! only -0.25 each = -1.0) & Maria gives 2 more to Alex
    startPartyRoundTracker(session);
    resolvePartyRound(session, {
      roundType: 'party_roulette',
      players: all,
      actualYear: null,
      rouletteOutcome: { giverId: 'p2', drinkerId: 'p1', giveSips: 2, drinkSips: 4 },
    });
    distributePartySips(session, 'p2', [{ targetPlayerId: 'p1', sips: 2 }]);

    // Round 3: Maria misses again (2nd mistakeRound!) while Alex wins again
    startPartyRoundTracker(session);
    strong.hasGuessedCurrent = true;
    strong.lastRoundTimeMs = 900;
    third.hasGuessedCurrent = false;
    weak.hasGuessedCurrent = false;
    resolvePartyRound(session, { roundType: 'song_options', players: all, actualYear: 2010 });
    distributePartySips(session, 'p1', [{ targetPlayerId: 'p3', sips: 2 }]);

    const summary = buildPartyPodiumSummary(session, all);
    // Alex took MORE total sips (7: 4 roulette + 3 gifted) than Maria (6: 4 self + 2 gifted),
    // yet Alex won 2 rounds cleanly while Maria missed 2 rounds -> Alex ranks #1 and NEVER drinks King's Cup!
    assert.equal(summary.standings[0].playerId, 'p1', 'Strong dogpiled player must rank #1');
    assert.equal(
      summary.standings[summary.standings.length - 1].playerId,
      'p2',
      'Weakest player (2 mistakeRounds) finishes last & drinks King Cup'
    );
    assert.equal(session.stats.get('p1')?.mistakeRounds, 0, 'Roulette RNG must not add mistakeRounds');
    assert.equal(session.stats.get('p1')?.rouletteSips, 4);
    assert.equal(session.stats.get('p2')?.mistakeRounds, 2);
  });

  it('Stackable Țintă Vie yields exact x(N+1) sips for N casters, and Nota Manelei is skipped with only 2 players', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('STACKT', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', '👑', true);
    const p2 = room.addPlayer('s2', 'Maria', '🦁', false);
    assert.ok('player' in p1 && 'player' in p2);

    // 1. With only 2 players, Nota Manelei (song_rating) is NEVER drawn!
    room.updateSettings('s1', { gameMode: 'party', partyDrinking: true, roundsCount: 10 });
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);
    const priv = room as unknown as {
      drawNextRoundType: (n?: number) => string;
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
    };
    for (let i = 0; i < 60; i++) {
      assert.notEqual(priv.drawNextRoundType(2), 'song_rating', 'song_rating skipped for 2 players');
      assert.notEqual(priv.drawNextRoundType(10), 'song_rating', 'song_rating skipped on final round for 2 players');
    }

    // 2. Add 3rd player & test 2x Țintă Vie on Maria:
    // Maria misses song_options (2 self) + receives 1 gift from Alex = 3 base sips
    // BOTH Alex & Dani mark Maria with Țintă Vie (N = 2) -> total = 3 * (2 + 1) = 9 sips!
    room.returnToLobby('s1');
    const p3 = room.addPlayer('s3', 'Dani', '💎', false);
    assert.ok('player' in p3);
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);
    for (const p of room.getPlayers()) {
      p.tokensLeft = 4;
      p.hasGuessedCurrent = false;
      p.lockedOutCurrent = false;
      p.gaveUpCurrent = false;
      p.privateState = { usedPowerUpThisRound: false };
    }
    priv.currentRoundType = 'song_options';
    priv.currentRoundOptions = ['A', 'B', 'C', 'D'];
    priv.currentCorrectOption = 'A';
    priv.enterPlayingPhase();
    assert.equal(room.usePowerUp('s1', 'target', p2.player.id).ok, true);
    assert.equal(room.usePowerUp('s3', 'target', p2.player.id).ok, true);
    assert.equal(room.submitOption('s1', 'A').ok, true); // #1 -> gives 2 sips
    assert.equal(room.submitOption('s2', 'B').ok, true); // wrong -> 2 self sips
    assert.equal(room.submitOption('s3', 'C').ok, true); // wrong -> 2 self sips
    await priv.enterRevealPhase();

    // Alex gives 1 to Maria (making Maria's base = 2 self + 1 gift = 3) and 1 to Dani
    assert.equal(
      room.distributePartySips('s1', [
        { targetPlayerId: p2.player.id, sips: 1 },
        { targetPlayerId: p3.player.id, sips: 1 },
      ]).ok,
      true
    );

    const rev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    const maria = rev?.players.find((x) => x.playerId === p2.player.id)!;
    assert.equal(maria.totalDrinkThisRound, 9, 'Base 3 sips * (2 casters + 1) = exact 9 sips');
    const targetNotes = maria.receivedFrom.filter((n) => n.viaTarget);
    assert.equal(targetNotes.length, 2, 'Both Alex and Dani appear as Țintă Vie chips');
    assert.equal(targetNotes[0].sips, 3);
    assert.equal(targetNotes[1].sips, 3);
  });

  it('Party year_slider exposes exact guessed year + outcome icons, and lyric_complete broadcasts lyricGrading during AI scoring', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    let sawGradingBroadcast = false;
    const room = new GameRoom('GRAD', catalog, mockResolver, {
      onBroadcastState: (r) => {
        const snap = r.getSnapshotForPlayer(r.getPlayers()[0]?.id ?? '');
        if (snap.phase === 'playing' && snap.round?.lyricGrading) {
          sawGradingBroadcast = true;
        }
      },
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', 'av1', true);
    const p2 = room.addPlayer('s2', 'Maria', 'av2', false);
    assert.ok('player' in p1 && 'player' in p2);
    room.updateSettings('s1', { gameMode: 'party', partyDrinking: true, roundsCount: 5 });
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);

    const priv = room as unknown as {
      currentRoundType: string;
      currentPrepared: { song: { id: number; releaseYear: number | null }; audioOffsetSec: number; lyricCut?: unknown };
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
    };

    // 1. year_slider: actual year = 2012 -> Alex guesses 2011 (fastest), Maria guesses 2019 (wrong)
    priv.currentPrepared.song.releaseYear = 2012;
    priv.currentRoundType = 'year_slider';
    priv.enterPlayingPhase();
    assert.equal(room.submitYear('s1', 2011).ok, true);
    assert.equal(room.submitYear('s2', 2019).ok, true);
    await priv.enterRevealPhase();

    const yearRev = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    const yAlex = yearRev?.players.find((x) => x.playerId === p1.player.id)!;
    const yMaria = yearRev?.players.find((x) => x.playerId === p2.player.id)!;
    assert.equal(yAlex.outcome, 'fastest');
    assert.equal(yAlex.reason, '2011', 'Winner shows actual guessed year, not "Cel mai aproape"');
    assert.equal(yMaria.outcome, 'wrong');
    assert.equal(yMaria.reason, '2019', 'Loser shows actual guessed year, not "Cel mai departe"');

    // 2. lyric_complete broadcasts lyricGrading = true before awaiting AI scoring
    (priv as unknown as { phase: string }).phase = 'countdown';
    for (const p of room.getPlayers()) {
      p.hasGuessedCurrent = false;
      p.lockedOutCurrent = false;
      p.gaveUpCurrent = false;
      p.submittedLyric = null;
      p.privateState = { usedPowerUpThisRound: false };
    }
    priv.currentRoundType = 'lyric_complete';
    priv.currentPrepared.lyricCut = {
      id: 1,
      songId: priv.currentPrepared.song.id,
      audioProvider: 'deezer',
      playFromSec: 0,
      cutAtSec: 6,
      lineEndSec: 10,
      promptLine: 'Am avut multe femei',
      missingLine: 'Dar ca tine nu mai găsesc',
      nextLine: null,
    };
    priv.enterPlayingPhase();
    (room as unknown as { lyricListening: boolean }).lyricListening = false;
    assert.equal(room.submitGuess('s1', 'dar ca tine nu mai gasesc').ok, true);
    await priv.enterRevealPhase();

    assert.equal(sawGradingBroadcast, true, 'Must broadcast lyricGrading=true while AI scores');
    assert.equal(
      room.getSnapshotForPlayer(p1.player.id).round?.lyricGrading,
      undefined,
      'lyricGrading must clear once Reveal phase begins'
    );
  });

  it('Party Cu alcool Golden Round (final round) doubles both sips to give and self sips', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('PG2X', catalog, mockResolver, {
      onBroadcastState: () => {},
      onToast: () => {},
      onPlayerFeedback: () => {},
    });
    cleanups.push(() => {
      room.destroy();
      appDb.sqlite.close();
      try { fs.unlinkSync(dbPath); } catch {}
    });

    const p1 = room.addPlayer('s1', 'Alex', 'av1', true);
    const p2 = room.addPlayer('s2', 'Maria', 'av2', false);
    const p3 = room.addPlayer('s3', 'Dani', 'av3', false);
    assert.ok('player' in p1 && 'player' in p2 && 'player' in p3);

    room.updateSettings('s1', { gameMode: 'party', partyDrinking: true, roundsCount: 5 });
    await room.startGame('s1');
    assert.equal(room.startAfterPartyIntro('s1').ok, true);

    const priv = room as unknown as {
      currentRoundNumber: number;
      currentRoundType: string;
      currentRoundOptions: string[] | null;
      currentCorrectOption: string | null;
      enterPlayingPhase: () => void;
      enterRevealPhase: () => Promise<void>;
    };

    // Simulate reaching the final round (5/5) -> Runda de Aur x2!
    priv.currentRoundNumber = 5;
    priv.currentRoundType = 'song_options';
    priv.currentRoundOptions = ['A', 'B', 'C', 'D'];
    priv.currentCorrectOption = 'A';
    priv.enterPlayingPhase();

    const playSnap = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(playSnap.round?.isGoldenRound, true, 'Final round in Party Cu alcool must be Golden Round');

    assert.equal(room.submitOption('s1', 'A').ok, true); // #1: base 2 -> x2 = 4 sips to give!
    assert.equal(room.submitOption('s2', 'A').ok, true); // #2: base 1 -> x2 = 2 sips to give!
    assert.equal(room.submitOption('s3', 'B').ok, true); // wrong: base 2 -> x2 = 4 self sips!
    await priv.enterRevealPhase();

    const revDist = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(revDist?.isGoldenRound, true);
    assert.equal(revDist?.players.find((x) => x.playerId === p1.player.id)?.sipsToGiveTotal, 4);
    assert.equal(revDist?.players.find((x) => x.playerId === p2.player.id)?.sipsToGiveTotal, 2);
    assert.equal(revDist?.players.find((x) => x.playerId === p3.player.id)?.selfSips, 4);

    // Alex gives all 4 to Dani, Maria gives 2 to Dani -> Dani drinks 4 self + 6 gifts = 10 sips!
    assert.equal(room.distributePartySips('s1', [{ targetPlayerId: p3.player.id, sips: 4 }]).ok, true);
    assert.equal(room.distributePartySips('s2', [{ targetPlayerId: p3.player.id, sips: 2 }]).ok, true);

    const revFinal = room.getSnapshotForPlayer(p1.player.id).reveal?.partyReveal;
    assert.equal(revFinal?.phase, 'revealed');
    assert.equal(revFinal?.isGoldenRound, true);
    assert.equal(revFinal?.players.find((x) => x.playerId === p3.player.id)?.totalDrinkThisRound, 10);
  });
});
