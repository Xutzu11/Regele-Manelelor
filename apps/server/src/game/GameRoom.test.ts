import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase, CatalogRepository, type CatalogSong } from '../db/index.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';
import { GameRoom } from './GameRoom.js';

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

  it('supports Simplu mode (4 song options, -30% penalty with 0 floor, Nu știu pass, and Reveal votes)', async () => {
    const { appDb, dbPath } = createTempDbWithSongs();
    const catalog = new CatalogRepository(appDb);
    const room = new GameRoom('SIMP', catalog, mockResolver, {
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

    // Switch to Simplu -> 2 tokens per 10 rounds (Doi Ași + Sechestru)
    room.updateSettings('s1', { gameMode: 'simple' });
    assert.equal(p1.player.tokensLeft, 2);
    assert.equal(p2.player.tokensLeft, 2);

    await room.startGame('s1');
    // Seed p2 with 500 pts so we can observe the -30% penalty cleanly; p3 stays at 0
    p2.player.score = 500;

    // Options must NOT leak during 3-2-1 countdown
    assert.equal(room.getSnapshotForPlayer(p1.player.id).round?.options, undefined);

    const priv = room as unknown as {
      enterPlayingPhase: () => void;
      enterRevealPhase: () => void;
      currentPrepared: { song: CatalogSong };
    };
    priv.enterPlayingPhase();

    const snapPlay = room.getSnapshotForPlayer(p1.player.id);
    assert.equal(snapPlay.round?.roundType, 'song_options');
    assert.equal(snapPlay.round?.options?.length, 4);
    assert.equal(snapPlay.round?.wrongPenaltyFactor, 0.3);
    // Simplu only allows Doi Ași (fifty_fifty) & Sechestru (freeze)
    assert.equal(room.usePowerUp('s1', 'hint').ok, false);
    assert.equal(room.usePowerUp('s1', 'tax', p2.player.id).ok, false);
    assert.equal(room.usePowerUp('s1', 'fifty_fifty').ok, true);
    const after50 = room.getSnapshotForPlayer(p1.player.id);
    const eliminated = after50.privateState.eliminatedOptions ?? [];
    assert.equal(eliminated.length, 2);

    const correctTitle = priv.currentPrepared.song.title;
    assert.equal(eliminated.includes(correctTitle), false);
    // Eliminated options are rejected by server
    assert.equal(room.submitOption('s1', eliminated[0]).ok, false);
    // Sechestru works in Simplu
    assert.equal(room.usePowerUp('s2', 'freeze', p3.player.id).ok, true);
    p3.player.frozenUntil = null;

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
});
