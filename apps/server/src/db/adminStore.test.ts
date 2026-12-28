import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import { SqliteAdminStore, hashPassword, verifyPassword } from './adminStore.js';

const TEST_ADMIN_USER = 'testadmin';
const TEST_ADMIN_PASS = 'test-pass-98765';

const tempFiles: string[] = [];

afterEach(() => {
  delete process.env.ADMIN_DEFAULT_USER;
  delete process.env.ADMIN_DEFAULT_PASSWORD;
  delete process.env.ADMIN_SYNC_PASSWORD;
  while (tempFiles.length > 0) {
    const f = tempFiles.pop()!;
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(`${f}${suffix}`);
      } catch {}
    }
  }
});

function createTempStore() {
  process.env.ADMIN_DEFAULT_USER = TEST_ADMIN_USER;
  process.env.ADMIN_DEFAULT_PASSWORD = TEST_ADMIN_PASS;
  const dbPath = path.join(os.tmpdir(), `regele-admin-${Date.now()}-${Math.random()}.db`);
  tempFiles.push(dbPath);
  return { dbPath, store: new SqliteAdminStore(dbPath) };
}

describe('AdminStore (scrypt Auth, Reports & SQL Injection Safety)', () => {
  it('hashes passwords with salted scrypt, requires explicit env seed, and supports password rotation', async () => {
    // Without ADMIN_DEFAULT_PASSWORD, no default account should be seeded
    const emptyPath = path.join(os.tmpdir(), `regele-admin-empty-${Date.now()}.db`);
    tempFiles.push(emptyPath);
    delete process.env.ADMIN_DEFAULT_PASSWORD;
    const emptyStore = new SqliteAdminStore(emptyPath);
    await emptyStore.init();
    assert.equal(await emptyStore.verifyCredentials('xutzu', 'anything'), null);
    await emptyStore.close();

    const { dbPath, store } = createTempStore();
    await store.init();

    const rawDb = new Database(dbPath, { readonly: true });
    const row = rawDb
      .prepare('SELECT username, password_hash FROM admin_users WHERE username = ?')
      .get(TEST_ADMIN_USER) as { username: string; password_hash: string } | undefined;
    rawDb.close();

    assert.ok(row, 'env-configured admin should be seeded');
    assert.ok(row.password_hash.startsWith('scrypt$'));
    assert.equal(row.password_hash.includes(TEST_ADMIN_PASS), false);

    // Random salts produce distinct hashes for the same password
    assert.notEqual(hashPassword('secret123'), hashPassword('secret123'));
    assert.equal(verifyPassword('secret123', hashPassword('secret123')), true);
    assert.equal(verifyPassword('wrong', hashPassword('secret123')), false);

    const okAdmin = await store.verifyCredentials(TEST_ADMIN_USER, TEST_ADMIN_PASS);
    assert.equal(okAdmin?.username, TEST_ADMIN_USER);
    assert.equal(await store.verifyCredentials(TEST_ADMIN_USER, 'wrongpass'), null);
    assert.equal(await store.verifyCredentials('unknown', TEST_ADMIN_PASS), null);

    // Password rotation invalidates old sessions and old password
    const sess = await store.createSession(okAdmin!);
    assert.equal(await store.changePassword(okAdmin!.id, 'wrong-old', 'new-secret-pass'), false);
    assert.equal(await store.changePassword(okAdmin!.id, TEST_ADMIN_PASS, 'new-secret-pass'), true);
    assert.equal(await store.getSession(sess.token), null);
    assert.equal(await store.verifyCredentials(TEST_ADMIN_USER, TEST_ADMIN_PASS), null);
    assert.ok(await store.verifyCredentials(TEST_ADMIN_USER, 'new-secret-pass'));

    await store.close();
  });

  it('neutralizes SQL injection payloads in auth and report text fields', async () => {
    const { store } = createTempStore();
    await store.init();

    // Classic SQLi login bypass attempts must fail cleanly
    assert.equal(await store.verifyCredentials("' OR 1=1 --", 'anything'), null);
    assert.equal(await store.verifyCredentials(`${TEST_ADMIN_USER}' --`, 'anything'), null);
    assert.equal(
      await store.verifyCredentials(`${TEST_ADMIN_USER}'; DROP TABLE admin_users; --`, TEST_ADMIN_PASS),
      null
    );

    // Legitimate account must still exist and authenticate after injection attempts
    const admin = await store.verifyCredentials(TEST_ADMIN_USER, TEST_ADMIN_PASS);
    assert.ok(admin);

    // SQLi inside report text fields must be stored literally without damaging schema
    const sqliPayload = "'); DROP TABLE problem_reports; --";
    const rep = await store.createReport({
      category: 'not_manea',
      contextScreen: 'playing',
      songId: 123,
      songTitle: sqliPayload,
      songArtist: "' UNION SELECT password_hash FROM admin_users --",
      roomCode: 'ABCD',
      reporterName: sqliPayload,
      details: sqliPayload,
      ipHash: 'hash123',
      userAgent: 'TestAgent/1.0',
    });

    assert.equal(rep.songTitle, sqliPayload);
    assert.equal(rep.details, sqliPayload);

    const list = await store.listReports({ status: 'open' });
    assert.equal(list.length, 1);
    assert.equal(list[0].id, rep.id);

    await store.close();
  });

  it('supports full session and report lifecycle (create, filter, resolve, reopen, delete)', async () => {
    const { store } = createTempStore();
    await store.init();

    const admin = await store.verifyCredentials(TEST_ADMIN_USER, TEST_ADMIN_PASS);
    assert.ok(admin);

    const session = await store.createSession(admin);
    assert.ok(session.token.length >= 64);
    assert.equal((await store.getSession(session.token))?.username, TEST_ADMIN_USER);

    await store.deleteSession(session.token);
    assert.equal(await store.getSession(session.token), null);

    const r1 = await store.createReport({
      category: 'not_manea',
      contextScreen: 'reveal',
      songId: 42,
      songTitle: 'Test Song',
      songArtist: 'Test Artist',
      roomCode: 'XY12',
      reporterName: 'Alex',
      details: 'Nu pare manea',
      ipHash: 'ip1',
      userAgent: null,
    });
    const r2 = await store.createReport({
      category: 'audio_broken',
      contextScreen: 'daily',
      songId: 99,
      songTitle: 'Daily Song',
      songArtist: 'Artist 2',
      roomCode: null,
      reporterName: 'Maria',
      details: null,
      ipHash: 'ip2',
      userAgent: null,
    });

    assert.deepEqual(await store.getReportCounts(), { open: 2, resolved: 0, total: 2 });

    const resolved = await store.updateReportStatus(r1.id, 'resolved', 'xutzu');
    assert.equal(resolved?.status, 'resolved');
    assert.equal(resolved?.resolvedBy, 'xutzu');
    assert.ok(resolved?.resolvedAt);

    assert.deepEqual(await store.getReportCounts(), { open: 1, resolved: 1, total: 2 });
    assert.equal((await store.listReports({ status: 'open' })).length, 1);
    assert.equal((await store.listReports({ status: 'resolved' })).length, 1);
    assert.equal((await store.listReports({ category: 'audio_broken' })).length, 1);

    const deleted = await store.deleteReport(r2.id);
    assert.equal(deleted, true);
    assert.deepEqual(await store.getReportCounts(), { open: 0, resolved: 1, total: 1 });

    await store.close();
  });

  it('records completed multiplayer games and computes mode breakdown and player lists', async () => {
    const { store } = createTempStore();
    await store.init();

    await store.recordCompletedGame({
      roomCode: 'ABCD',
      gameMode: 'party',
      partyDrinkMode: 'drinking',
      roundsPlayed: 10,
      playerCount: 4,
      players: ['Alex', 'Hori', 'Ana', 'Vlad'],
      playlistLabel: 'Hituri All-Time',
    });
    await store.recordCompletedGame({
      roomCode: 'EFGH',
      gameMode: 'chaotic',
      partyDrinkMode: null,
      roundsPlayed: 8,
      playerCount: 6,
      players: ['Ion', 'Maria', 'Dan', 'Mihai', 'Elena', 'Radu'],
      playlistLabel: 'Manele 2000s',
    });
    await store.recordCompletedGame({
      roomCode: 'IJKL',
      gameMode: 'party',
      partyDrinkMode: 'points',
      roundsPlayed: 5,
      playerCount: 3,
      players: ['Andrei', 'Ioana', 'Cosmin'],
      playlistLabel: null,
    });

    const headline = await store.getCompletedGamesHeadlineCounts();
    assert.equal(headline.total, 3);
    assert.equal(headline.today, 3);

    const stats = await store.getCompletedGamesStats(10);
    assert.equal(stats.totalGames, 3);
    assert.equal(stats.todayGames, 3);
    assert.equal(stats.last7DaysGames, 3);
    assert.equal(stats.byMode.classic, 0);
    assert.equal(stats.byMode.chaotic, 1);
    assert.equal(stats.byMode.partyDrinking, 1);
    assert.equal(stats.byMode.partyPoints, 1);
    assert.equal(stats.recentGames.length, 3);
    assert.deepEqual(stats.recentGames[0].players, ['Andrei', 'Ioana', 'Cosmin']);
    assert.equal(stats.recentGames[0].roundsPlayed, 5);
    assert.equal(stats.recentGames[2].roomCode, 'ABCD');
    assert.deepEqual(stats.recentGames[2].players, ['Alex', 'Hori', 'Ana', 'Vlad']);

    await store.close();
  });
});
