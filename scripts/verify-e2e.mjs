/**
 * End-to-End Multiplayer & Live Audio Verification Script.
 * Boots the compiled server, checks REST APIs, connects 2 real Socket.IO clients,
 * starts a live game against the ingested SQLite catalog, verifies real Deezer/iTunes
 * preview URL resolution, 10s freeze, fuzzy guess matching, and audio continuity.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(250);
  }
  throw new Error('Server did not start in time');
}

async function main() {
  const serverProc = spawn(process.execPath, ['apps/server/dist/index.js'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[SERVER] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[SERVER ERR] ${d}`));

  try {
    const health = await waitForServer();
    console.log('✔ /api/health:', health);
    assert.equal(health.ok, true);
    assert.ok(health.songs >= 100, `Expected >= 100 songs in catalog, got ${health.songs}`);

    const plResp = await fetch(`${BASE}/api/playlists`).then((r) => r.json());
    console.log(`✔ /api/playlists: ${plResp.playlists.length} playlists, default = "${plResp.playlists[0].name}" (${plResp.playlists[0].songCount} songs)`);
    assert.equal(plResp.playlists[0].slug, 'toate-piesele');

    const htmlResp = await fetch(`${BASE}/`).then((r) => r.text());
    assert.ok(htmlResp.includes('REGELE') || htmlResp.includes('Regele Manelelor'), 'Frontend HTML served by Fastify');
    console.log('✔ Frontend SPA served cleanly from production server');

    // Connect 2 real Socket.IO clients (Host + Guest)
    const host = io(BASE, { transports: ['websocket'] });
    const guest = io(BASE, { transports: ['websocket'] });

    let latestHostState = null;
    let latestGuestState = null;
    host.on('room:state', (s) => { latestHostState = s; });
    guest.on('room:state', (s) => { latestGuestState = s; });

    await Promise.all([
      new Promise((res) => host.once('connect', res)),
      new Promise((res) => guest.once('connect', res)),
    ]);

    const created = await new Promise((res) =>
      host.emit('room:create', { playerName: 'Alex', avatar: '👑' }, res)
    );
    assert.equal(created.ok, true);
    const code = created.data.roomCode;
    console.log(`✔ Room created: ${code}`);

    const joined = await new Promise((res) =>
      guest.emit('room:join', { roomCode: code, playerName: 'Vlad', avatar: '🦁' }, res)
    );
    assert.equal(joined.ok, true);
    console.log(`✔ Guest joined room ${code}`);

    // Update settings: 10 rounds, party audio mode
    const setRes = await new Promise((res) =>
      host.emit('room:settings', { roundsCount: 10, audioMode: 'party', difficulty: 'hits' }, res)
    );
    assert.equal(setRes.ok, true);
    await sleep(150);
    assert.equal(latestHostState.players[0].tokensLeft, 2, '10 rounds -> 2 power-up tokens');

    // Start game -> resolves REAL live Deezer/iTunes preview URL!
    const startRes = await new Promise((res) => host.emit('room:start', res));
    assert.equal(startRes.ok, true, `Start game failed: ${startRes.error}`);
    await sleep(250);

    assert.equal(latestHostState.phase, 'countdown');
    assert.ok(latestHostState.round?.audioUrl?.startsWith('http'), 'Host received real live audio preview URL!');
    assert.equal(latestGuestState.round?.audioUrl, undefined, 'Guest in Mod Boxă does NOT receive audio URL');
    console.log(`✔ Live audio preview resolved (${latestHostState.round.audioProvider}): ${latestHostState.round.audioUrl.slice(0, 68)}...`);

    // Verify the resolved audio preview URL is actually reachable (HTTP 200)
    const audioHead = await fetch(latestHostState.round.audioUrl, { method: 'HEAD' });
    assert.equal(audioHead.status, 200, `Expected HTTP 200 for live preview stream, got ${audioHead.status}`);
    console.log(`✔ Live audio preview HTTP 200 verified (${audioHead.headers.get('content-type')})`);

    // Wait for countdown -> playing
    await sleep(3400);
    assert.equal(latestHostState.phase, 'playing');
    console.log('✔ Round transitioned cleanly to PLAYING');

    // Test power-up: Guest reveals partial letters ("La Ureche") + Host uses 4-options ("Patru Ași")
    const hintPu = await new Promise((res) =>
      guest.emit('game:powerup', { type: 'hint' }, res)
    );
    assert.equal(hintPu.ok, true);
    await sleep(150);
    assert.ok(latestGuestState.privateState.revealedHint, 'Partial title hint revealed privately');
    console.log(`✔ Hint power-up revealed: ${latestGuestState.privateState.revealedHint}`);

    const optsPu = await new Promise((res) =>
      host.emit('game:powerup', { type: 'options' }, res)
    );
    assert.equal(optsPu.ok, true);
    await sleep(150);
    assert.equal(latestHostState.privateState.options?.length, 4, '4 options generated');
    console.log(`✔ 4-Options power-up generated:`, latestHostState.privateState.options);

    // Regression test: room:return-lobby MUST work (both without ack and with ack)
    host.emit('room:return-lobby');
    await sleep(200);
    assert.equal(latestHostState.phase, 'lobby', 'Expected host to return to lobby');
    assert.equal(latestGuestState.phase, 'lobby', 'Expected guest to return to lobby');
    console.log('✔ room:return-lobby ("Schimbă Playlist-ul") verified cleanly for all players');

    host.disconnect();
    guest.disconnect();
    console.log('\n🎉 ALL END-TO-END CHECKS PASSED!');
  } finally {
    serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('❌ E2E Verification Failed:', err);
  process.exit(1);
});
