import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import { SqliteAdminStore, hashPassword, verifyPassword } from './adminStore.js';

const tempFiles: string[] = [];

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

function createTempStore() {
  const dbPath = path.join(os.tmpdir(), `regele-admin-${Date.now()}-${Math.random()}.db`);
  tempFiles.push(dbPath);
  return { dbPath, store: new SqliteAdminStore(dbPath) };
}

describe('AdminStore (scrypt Auth, Reports & SQL Injection Safety)', () => {
  it('hashes passwords with salted scrypt and never stores plaintext', async () => {
    const { dbPath, store } = createTempStore();
    await store.init();

    const rawDb = new Database(dbPath, { readonly: true });
    const row = rawDb
      .prepare('SELECT username, password_hash FROM admin_users WHERE username = ?')
      .get('xutzu') as { username: string; password_hash: string } | undefined;
    rawDb.close();

    assert.ok(row, 'default admin xutzu should be seeded');
    assert.ok(row.password_hash.startsWith('scrypt$'));
    assert.equal(row.password_hash.includes('regelexutzu'), false);

    // Random salts produce distinct hashes for the same password
    assert.notEqual(hashPassword('secret123'), hashPassword('secret123'));
    assert.equal(verifyPassword('secret123', hashPassword('secret123')), true);
    assert.equal(verifyPassword('wrong', hashPassword('secret123')), false);

    const okAdmin = await store.verifyCredentials('xutzu', 'regelexutzu');
    assert.equal(okAdmin?.username, 'xutzu');
    assert.equal(await store.verifyCredentials('xutzu', 'wrongpass'), null);
    assert.equal(await store.verifyCredentials('unknown', 'regelexutzu'), null);

    await store.close();
  });

  it('neutralizes SQL injection payloads in auth and report text fields', async () => {
    const { store } = createTempStore();
    await store.init();

    // Classic SQLi login bypass attempts must fail cleanly
    assert.equal(await store.verifyCredentials("' OR 1=1 --", 'anything'), null);
    assert.equal(await store.verifyCredentials("xutzu' --", 'anything'), null);
    assert.equal(
      await store.verifyCredentials("xutzu'; DROP TABLE admin_users; --", 'regelexutzu'),
      null
    );

    // Legitimate account must still exist and authenticate after injection attempts
    const admin = await store.verifyCredentials('xutzu', 'regelexutzu');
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

    const admin = await store.verifyCredentials('xutzu', 'regelexutzu');
    assert.ok(admin);

    const session = await store.createSession(admin);
    assert.ok(session.token.length >= 64);
    assert.equal((await store.getSession(session.token))?.username, 'xutzu');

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
});
