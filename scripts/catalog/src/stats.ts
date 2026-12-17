import 'dotenv/config';
import Database from 'better-sqlite3';
import path from 'node:path';

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

const sqlite = new Database(resolveDbPath(), { readonly: true });

const totals = sqlite
  .prepare(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active,
       SUM(CASE WHEN is_ai_enriched = 1 THEN 1 ELSE 0 END) as enriched,
       SUM(CASE WHEN audio_provider = 'deezer' THEN 1 ELSE 0 END) as deezer,
       SUM(CASE WHEN audio_provider = 'itunes' THEN 1 ELSE 0 END) as itunes
     FROM songs`
  )
  .get() as Record<string, number>;

console.log('\n👑 STATISTICI CATALOG REGELE MANELELOR');
console.log('======================================');
console.log(`  Total piese:   ${totals.total} (active: ${totals.active}, AI-curățate: ${totals.enriched})`);
console.log(`  Surse audio:   Deezer: ${totals.deezer} | iTunes RO: ${totals.itunes}`);

const byEra = sqlite
  .prepare(
    `SELECT COALESCE(era, 'necunoscut') as era, COUNT(*) as cnt
     FROM songs WHERE is_active = 1
     GROUP BY era ORDER BY era ASC`
  )
  .all() as Array<{ era: string; cnt: number }>;

console.log('\n📅 Pe epoci:');
for (const r of byEra) console.log(`  ${r.era.padEnd(10)} ${r.cnt}`);

const byPl = sqlite
  .prepare(
    `SELECT p.cover_emoji as emoji, p.name, p.slug, COUNT(s.id) as cnt
     FROM playlists p
     LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
     LEFT JOIN songs s ON s.id = ps.song_id AND s.is_active = 1
     GROUP BY p.id
     ORDER BY p.sort_order ASC, cnt DESC`
  )
  .all() as Array<{ emoji: string; name: string; slug: string; cnt: number }>;

console.log('\n💿 Playlist-uri:');
for (const r of byPl) {
  console.log(`  ${r.emoji} ${r.name.padEnd(32)} (${r.slug.padEnd(26)}) -> ${r.cnt} piese`);
}
console.log('');
sqlite.close();
