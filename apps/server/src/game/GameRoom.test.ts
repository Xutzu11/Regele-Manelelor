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
    assert.ok(blockedGuess.error?.includes('înghețat'));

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

    const pickRes = room.submitOption('s2', wrongOption);
    assert.equal(pickRes.ok, true);
    assert.equal(p2.player.lockedOutCurrent, true);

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

    // Clear playlist selection -> 0 available songs and cannot start
    const upd = room.updateSettings('h1', { playlistSlugs: [] });
    assert.equal(upd.ok, true);
    assert.equal(room.getSnapshotForPlayer(host.player.id).availableSongsForSettings, 0);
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
});
