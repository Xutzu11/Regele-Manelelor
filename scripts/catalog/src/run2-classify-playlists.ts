/**
 * GEMINI RUN #2 — Many-to-Many Album / Playlist Classification
 *
 * Step A (Deterministic, 100% exact):
 *   - Links every active song to its exact Era album (manele-90s / 2000s / 2010s / 2020s)
 *   - Links every active song to any matching Top Artist album (artist-florin-salam, etc.)
 *   - Links songs with >= 2 artists into "duete-legendare"
 *
 * Step B (Gemini AI Semantic Classification in batches of 90):
 *   - Classifies every active song into all matching vibe/curated albums:
 *     hituri-all-time, de-petrecere, de-jale, bani-lux-dusmani, nunta-si-botez, trapanele
 *     (and double-checks duete-legendare)
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import path from 'node:path';
import { normalizeRomanian } from '@regele/shared';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite-preview';

function parseArgNumber(prefix: string, fallback: number): number {
  const found = process.argv.find((a) => a.startsWith(prefix));
  if (!found) return fallback;
  const val = Number(found.slice(prefix.length));
  return Number.isFinite(val) && val > 0 ? val : fallback;
}

const BATCH_SIZE = parseArgNumber('--batch=', 80);
const MAX_SONGS = parseArgNumber('--limit=', 10000);
const CONCURRENCY = parseArgNumber('--concurrency=', 3);

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

interface PlaylistRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  category: string;
}

interface SongClassifyRow {
  id: number;
  title: string;
  artist_display: string;
  artists_json: string;
  release_year: number | null;
  era: string | null;
  popularity_rank: number;
}

interface ClassifyResult {
  id: number;
  albums: string[];
}

const ARTIST_MATCHERS: Array<{ slug: string; patterns: string[] }> = [
  { slug: 'artist-florin-salam', patterns: ['florin salam'] },
  { slug: 'artist-nicolae-guta', patterns: ['nicolae guta'] },
  { slug: 'artist-adrian-minune', patterns: ['adrian minune', 'adrian copilul minune', 'copilul minune'] },
  { slug: 'artist-tzanca-uraganu', patterns: ['tzanca uraganu', 'tzanca', 'tanca uraganu'] },
  { slug: 'artist-vali-vijelie', patterns: ['vali vijelie'] },
  { slug: 'artist-bogdan-dlp', patterns: ['bogdan dlp', 'bogdan de la ploiesti'] },
  { slug: 'artist-dani-mocanu', patterns: ['dani mocanu'] },
  { slug: 'artist-luis-gabriel', patterns: ['luis gabriel'] },
  { slug: 'artist-costel-biju', patterns: ['costel biju'] },
  { slug: 'artist-jador', patterns: ['jador'] },
  { slug: 'artist-georgiana-lobont', patterns: ['georgiana lobont'] },
  { slug: 'artist-denisa', patterns: ['denisa'] },
  { slug: 'artist-leo-de-la-rosiori', patterns: ['leo de la rosiori'] },
  { slug: 'artist-adi-de-la-valcea', patterns: ['adi de la valcea'] },
  { slug: 'artist-liviu-guta', patterns: ['liviu guta'] },
  { slug: 'artist-sorin-copilul-de-aur', patterns: ['sorin copilul de aur', 'copilul de aur'] },
  { slug: 'artist-ionut-cercel', patterns: ['ionut cercel'] },
  { slug: 'artist-nicu-paleru', patterns: ['nicu paleru'] },
  { slug: 'artist-carmen-de-la-salciua', patterns: ['carmen de la salciua'] },
  { slug: 'artist-nikolas-sax', patterns: ['nikolas sax'] },
  { slug: 'artist-iuly-neamtu', patterns: ['iuly neamtu'] },
  { slug: 'artist-culita-sterp', patterns: ['culita sterp'] },
  { slug: 'artist-jean-de-la-craiova', patterns: ['jean de la craiova'] },
  { slug: 'artist-babasha', patterns: ['babasha'] },
  // Play AJ = Mr. Juve & Susanu -> every Play AJ track links into both artists!
  { slug: 'artist-mr-juve', patterns: ['mr juve', 'mrjuve', 'juvel', 'play aj', 'play a j'] },
  { slug: 'artist-susanu', patterns: ['susanu', 'play aj', 'play a j'] },
  { slug: 'artist-asu', patterns: ['asu'] },
  { slug: 'artist-costi-ionita', patterns: ['costi ionita', 'costi'] },
  { slug: 'artist-florin-peste', patterns: ['florin peste'] },
  { slug: 'artist-lele', patterns: ['lele'] },
  { slug: 'artist-cocos-de-la-calarasi', patterns: ['cocos de la calarasi'] },
  { slug: 'artist-babi-minune', patterns: ['babi minune'] },
  { slug: 'artist-florin-cercel', patterns: ['florin cercel'] },
  { slug: 'artist-laura-vass', patterns: ['laura vass'] },
  { slug: 'artist-nek', patterns: ['nek'] },
  { slug: 'artist-blondu-de-la-timisoara', patterns: ['blondu de la timisoara'] },
];

function matchesArtistPattern(normCombined: string, normArtists: string[], pat: string): boolean {
  if (normArtists.includes(pat)) return true;
  const escaped = pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(normCombined);
}

async function classifyBatchWithRetry(
  batch: SongClassifyRow[],
  semanticAlbums: PlaylistRow[],
  modelRef: { current: string }
): Promise<ClassifyResult[]> {
  const albumGuide = semanticAlbums.map((p) => ({
    slug: p.slug,
    name: p.name,
    desc: p.description,
  }));

  const compactSongs = batch.map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist_display,
    era: s.era,
    yr: s.release_year,
    rank: s.popularity_rank,
  }));

  const prompt = `Ești curatorul muzical oficial al jocului „Regele Manelelor”.
Ai lista de albume tematice disponibile și un batch de manele.
O piesă poate aparține simultan la 0, 1, 2 sau 3 albume tematice (relație many-to-many).

Albume tematice disponibile (folosește STRICT aceste slug-uri):
${JSON.stringify(albumGuide)}

Ghid de clasificare:
- "nunta": piese de petrecere, nuntă, botez, chef, ridicat toată masa în picioare, veselie, dans, pahare.
- "club": mega-hituri moderne de club, vară, lux, vacanțe, Dubai, Saint-Tropez, Maldive, Ibiza, Miami, bani, mașini de lux.
- "lautaresti": manele vechi (90s/2000s), piese live, de pahar, acordeon, vioară, taraf, lăutărie autentică (inclusiv versiuni live / clasice de suflet).
- "trapanele": manele moderne cu beat trap/bass greu/viral (2019+, Tzancă, Bogdan DLP, Babasha, Costel Biju, Jador, Luis Gabriel, Dani Mocanu, Iuly Neamțu, Nikolas Sax pe stil nou).
- "duete": colaborări / duete celebre între 2+ artiști (ex: Guță & Denisa, Salam & Minune, Tzancă & Biju, Vijelie & Georgiana Lobonț etc.).
- "dragoste": manele de dragoste, iubire, dor, inimă, romantice / de suflet.

Returnează STRICT un JSON array valid de forma [{"id": 123, "albums": ["slug1", "slug2"]}].

Piese:
${JSON.stringify(compactSongs)}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const model = modelRef.current;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY!)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: 16384,
            ...(model.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          },
        }),
      });
      clearTimeout(timeout);

      if (resp.status === 429 || resp.status === 503) {
        const errBody = await resp.text();
        const isDailyQuota = errBody.toLowerCase().includes('perday') || errBody.toLowerCase().includes('daily');
        if (isDailyQuota && model !== FALLBACK_MODEL) {
          console.log(`  ↪️ ${model} a atins limita zilnică — trec automat pe ${FALLBACK_MODEL}`);
          modelRef.current = FALLBACK_MODEL;
          await sleep(1500);
          continue;
        }
        const waitMs = Math.min(25_000, 3500 * attempt);
        console.log(`  ⏳ ${model} HTTP ${resp.status} (încercarea ${attempt}/4) — aștept ${(waitMs / 1000).toFixed(1)}s...`);
        await sleep(waitMs);
        if (attempt === 3 && model !== FALLBACK_MODEL) {
          modelRef.current = FALLBACK_MODEL;
        }
        continue;
      }

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 300)}`);
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Răspuns gol de la Gemini.');

      const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleanedJson) as ClassifyResult[];
      if (!Array.isArray(parsed)) throw new Error('Gemini nu a returnat un array JSON.');
      return parsed;
    } catch (err) {
      clearTimeout(timeout);
      if (attempt >= 4) throw err;
      const waitMs = 2500 * attempt;
      console.log(`  ⚠️ Eroare temporară (${(err as Error).message.slice(0, 90)}) — reîncerc în ${(waitMs / 1000).toFixed(1)}s...`);
      await sleep(waitMs);
    }
  }
  throw new Error('Batch clasificare eșuat după 4 încercări.');
}

async function main() {
  if (!API_KEY) {
    console.error('\n❌ Lipsește GEMINI_API_KEY în .env!');
    process.exit(1);
  }

  const dbPath = resolveDbPath();
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  const playlists = sqlite
    .prepare('SELECT id, slug, name, description, category FROM playlists ORDER BY sort_order ASC')
    .all() as PlaylistRow[];

  const plIdBySlug = new Map(playlists.map((p) => [p.slug, p.id]));
  const semanticAlbums = playlists.filter((p) => p.category === 'mood' || p.category === 'curated');
  const semanticSlugSet = new Set(semanticAlbums.map((p) => p.slug));

  const cols = sqlite.prepare('PRAGMA table_info(songs)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'ai_classified')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_classified INTEGER NOT NULL DEFAULT 0');
  }

  const classifyAll = process.argv.includes('--all');
  const allActiveSongs = sqlite
    .prepare(
      `SELECT id, title, artist_display, artists_json, release_year, era, popularity_rank
       FROM songs
       WHERE is_active = 1
       ORDER BY popularity_rank DESC`
    )
    .all() as SongClassifyRow[];

  // Step A: Sync exact deterministic Era, Top Artist & Duet links (INSERT OR IGNORE — preserves existing AI themes!)
  console.log(`\n📐 Pas A: Sincronizez legăturile exacte pe Epoci, Top Artiști & Duete pentru ${allActiveSongs.length} piese...`);
  const insertLink = sqlite.prepare(
    'INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id) VALUES (?, ?)'
  );
  const duetPid = plIdBySlug.get('duete');

  let detLinks = 0;
  const rebuildTx = sqlite.transaction(() => {
    for (const s of allActiveSongs) {
      // Era album
      if (s.era) {
        const eraPid = plIdBySlug.get(`manele-${s.era}`);
        if (eraPid) detLinks += insertLink.run(eraPid, s.id).changes;
      }

      // Top Artist albums
      let artists: string[] = [];
      try {
        artists = JSON.parse(s.artists_json) as string[];
      } catch {
        artists = [s.artist_display];
      }
      const normArtists = artists.map((a) => normalizeRomanian(a));
      const normCombined = normalizeRomanian([s.artist_display, ...artists].join(' '));
      for (const m of ARTIST_MATCHERS) {
        if (m.patterns.some((pat) => matchesArtistPattern(normCombined, normArtists, pat))) {
          const artPid = plIdBySlug.get(m.slug);
          if (artPid) detLinks += insertLink.run(artPid, s.id).changes;
        }
      }

      // Deterministic duets (>=2 distinct artists or explicit collab separator)
      if (duetPid && (artists.length >= 2 || /\b(feat\.?|ft\.?|cu|si|&)\b/i.test(s.artist_display))) {
        detLinks += insertLink.run(duetPid, s.id).changes;
      }
    }
  });
  rebuildTx();
  console.log(`  ✔ +${detLinks} legături exacte Epoci + Top Artiști + Duete sincronizate.`);

  // Step B: Gemini Run #2 semantic classification (STRICTLY INCREMENTAL: only ai_classified = 0 unless --all!)
  const songs = sqlite
    .prepare(
      classifyAll
        ? `SELECT id, title, artist_display, artists_json, release_year, era, popularity_rank
           FROM songs
           WHERE is_active = 1
           ORDER BY popularity_rank DESC
           LIMIT ?`
        : `SELECT id, title, artist_display, artists_json, release_year, era, popularity_rank
           FROM songs
           WHERE is_active = 1 AND ai_classified = 0
           ORDER BY popularity_rank DESC
           LIMIT ?`
    )
    .all(MAX_SONGS) as SongClassifyRow[];

  if (songs.length === 0) {
    console.log('\n✅ Toate piesele active sunt deja clasificate (ai_classified = 1). Nimic nou pentru Gemini!');
    sqlite.pragma('wal_checkpoint(TRUNCATE)');
    sqlite.close();
    return;
  }

  const markClassified = sqlite.prepare('UPDATE songs SET ai_classified = 1 WHERE id = ?');
  const modelRef = { current: PRIMARY_MODEL };
  const totalBatches = Math.ceil(songs.length / BATCH_SIZE);
  console.log(
    `\n🗂️ Pas B (Gemini Run #2): Clasificare semantică ${classifyAll ? 'completă' : 'INCREMENTALĂ (doar piese noi)'} în ${semanticAlbums.length} tematice (${modelRef.current})`
  );
  console.log(`   ${songs.length} piese în ${totalBatches} batch-uri de ${BATCH_SIZE}\n`);

  let aiLinks = 0;
  let completedBatches = 0;
  let stopEarly = false;

  const batches: Array<{ batchNum: number; items: SongClassifyRow[] }> = [];
  for (let i = 0; i < songs.length; i += BATCH_SIZE) {
    batches.push({ batchNum: Math.floor(i / BATCH_SIZE) + 1, items: songs.slice(i, i + BATCH_SIZE) });
  }

  let cursor = 0;
  async function worker() {
    while (!stopEarly) {
      const idx = cursor++;
      if (idx >= batches.length) break;
      const { batchNum, items: batch } = batches[idx];
      const t0 = Date.now();
      try {
        const results = await classifyBatchWithRetry(batch, semanticAlbums, modelRef);
        const tx = sqlite.transaction(() => {
          for (const s of batch) {
            markClassified.run(s.id);
          }
          for (const item of results) {
            if (!item || typeof item.id !== 'number' || !Array.isArray(item.albums)) continue;
            for (const slug of item.albums) {
              if (!semanticSlugSet.has(slug)) continue;
              const pid = plIdBySlug.get(slug);
              if (pid) aiLinks += insertLink.run(pid, item.id).changes;
            }
          }
        });
        tx();
        completedBatches++;
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `  ✔ Batch ${completedBatches}/${totalBatches} (#${batchNum}, ${modelRef.current}, ${dt}s) — +${aiLinks} asocieri tematice`
        );
        await sleep(300);
      } catch (err) {
        console.error(`  ❌ Eroare batch #${batchNum}: ${(err as Error).message}`);
        if ((err as Error).message.includes('429')) {
          stopEarly = true;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()));

  sqlite.pragma('wal_checkpoint(TRUNCATE)');
  console.log(`\n✅ Gemini Run #2 finalizat! Total legături: ${detLinks} exacte + ${aiLinks} tematice AI.\n`);
  sqlite.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
