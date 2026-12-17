/**
 * GEMINI RUN #1 — Batch Song Metadata Cleaning, Alias Generation, Era Correction & Deduplication
 *
 * Processes un-enriched songs (is_ai_enriched = 0) in batches of 75 using GEMINI_MODEL
 * (default: gemini-3-flash-preview, with retry + fallback to gemini-3.1-flash-lite-preview on daily quota).
 *
 * Updates per song:
 *   - clean display title (proper Romanian diacritics, stripped video/remix/feat noise)
 *   - aliases_json (famous chorus nicknames / shortened titles people actually type)
 *   - artist_display & artists_json
 *   - true ORIGINAL release_year & era ('90s' | '2000s' | '2010s' | '2020s')
 *   - is_active (0 if instrumental / medley / foreign non-manele / duplicate)
 *   - is_ai_enriched = 1 (resumable across runs!)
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

const BATCH_SIZE = parseArgNumber('--batch=', 50);
const MAX_SONGS = parseArgNumber('--limit=', 10000);
const CONCURRENCY = parseArgNumber('--concurrency=', 3);

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

interface BatchSongInput {
  id: number;
  raw_title: string;
  title: string;
  artist_display: string;
  album_name: string | null;
  release_year: number | null;
}

interface EnrichedItem {
  id: number;
  title: string;
  aliases?: string[];
  artists?: string[];
  releaseYear?: number | null;
  era?: '90s' | '2000s' | '2010s' | '2020s';
  keep?: boolean;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiWithRetry(
  batch: BatchSongInput[],
  modelRef: { current: string }
): Promise<EnrichedItem[]> {
  const compactBatch = batch.map((b) => ({
    id: b.id,
    raw: b.raw_title,
    artist: b.artist_display,
    album: b.album_name || undefined,
    yr: b.release_year || undefined,
  }));

  const prompt = `Ești un expert enciclopedic în manele și muzică românească de petrecere (1990–2026).
Curăță și îmbogățește această listă de piese pentru jocul de ghicit titlul „Regele Manelelor”.

Pentru FIECARE piesă din JSON-ul de intrare, returnează un obiect JSON cu:
- "id": același id numeric
- "title": titlul CURAT al piesei (fără numele artistului, fără "(Official Video)", "(Live)", "feat.", "[HD]", "Remix", "Manele Noi", "Remastered" etc.; folosește diacritice românești corecte și majusculă doar la primul cuvânt și nume proprii)
- "aliases": array scurt (0–3) cu variante scurte sau refrene celebre după care românii recunosc piesa (ex: "Marrakech Saint-Tropez" -> ["Saint Tropez", "St Tropez"]; "Așa sunt zilele mele" -> ["Zilele mele"]; "Made in Romania" -> ["Ya lele"]). NU pune numele artistului sau simple variante fără diacritice (motorul ignoră deja diacriticele).
- "artists": array cu numele curate ale artiștilor (cu diacritice corecte: Nicolae Guță, Florin Salam, Adrian Minune, Tzanca Uraganu, Vali Vijelie, Bogdan DLP, Dani Mocanu, Luis Gabriel etc.)
- "releaseYear": anul aproximativ ORIGINAL al lansării piesei (FOARTE IMPORTANT: multe piese din 1995–2012 apar pe compilații Deezer din 2020–2025 — pune anul real original al piesei, NU anul compilației!), sau null dacă chiar nu se poate estima
- "era": STRICT una dintre "90s", "2000s", "2010s", "2020s" (corespunzător erei originale a piesei și artistului!)
- "keep": false DOAR dacă e clar: piesă străină care nu are legătură cu manele/muzică românească de petrecere (ex. coliziune de nume de artist precum un DJ/rapper străin "Asu", "Nek", "Claudia", "Lélé", "Play AJ"), instrumental pur, colaj/medley, intro/outro, sau parodie random; altfel true.

Returnează STRICT un JSON array valid.

Piese:
${JSON.stringify(compactBatch)}`;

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
            temperature: 0.15,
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
          console.log(`  ↪️ Trec pe fallback ${FALLBACK_MODEL}`);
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
      const parsed = JSON.parse(cleanedJson) as EnrichedItem[];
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
  throw new Error('Batch eșuat după 4 încercări.');
}

function deduplicateAfterEnrich(sqlite: Database.Database): number {
  const rows = sqlite
    .prepare(
      `SELECT id, normalized_title, artists_json, popularity_rank
       FROM songs
       WHERE is_active = 1
       ORDER BY popularity_rank DESC, is_ai_enriched DESC, id ASC`
    )
    .all() as Array<{
      id: number;
      normalized_title: string;
      artists_json: string;
      popularity_rank: number;
    }>;

  const seen = new Set<string>();
  const toDisable: number[] = [];

  for (const r of rows) {
    let primaryArtist = '';
    try {
      const arr = JSON.parse(r.artists_json) as string[];
      primaryArtist = normalizeRomanian(arr[0] || '');
    } catch {}
    const key = `${r.normalized_title}::${primaryArtist}`;
    if (seen.has(key)) {
      toDisable.push(r.id);
    } else {
      seen.add(key);
    }
  }

  if (toDisable.length > 0) {
    const stmt = sqlite.prepare('UPDATE songs SET is_active = 0 WHERE id = ?');
    const tx = sqlite.transaction(() => {
      for (const id of toDisable) stmt.run(id);
    });
    tx();
  }
  return toDisable.length;
}

async function main() {
  if (!API_KEY) {
    console.error('\n❌ Lipsește GEMINI_API_KEY în .env!');
    process.exit(1);
  }

  const dbPath = resolveDbPath();
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');

  const pending = sqlite
    .prepare(
      `SELECT id, raw_title, title, artist_display, album_name, release_year
       FROM songs
       WHERE is_ai_enriched = 0 AND is_active = 1
       ORDER BY popularity_rank DESC
       LIMIT ?`
    )
    .all(MAX_SONGS) as BatchSongInput[];

  const modelRef = { current: PRIMARY_MODEL };
  const totalBatches = Math.ceil(pending.length / BATCH_SIZE);
  console.log(`\n✨ Gemini Run #1 — Curățare, ani originali & alias-uri (${modelRef.current})`);
  console.log(`   De procesat: ${pending.length} piese în ${totalBatches} batch-uri de ${BATCH_SIZE}\n`);

  const updateStmt = sqlite.prepare(`
    UPDATE songs
    SET title = @title,
        normalized_title = @normalizedTitle,
        aliases_json = @aliasesJson,
        artist_display = @artistDisplay,
        artists_json = @artistsJson,
        release_year = COALESCE(@releaseYear, release_year),
        era = @era,
        is_active = @isActive,
        is_ai_enriched = 1
    WHERE id = @id
  `);

  let processed = 0;
  let deactivated = 0;
  let completedBatches = 0;
  let stopEarly = false;

  const batches: Array<{ batchNum: number; items: BatchSongInput[] }> = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    batches.push({ batchNum: Math.floor(i / BATCH_SIZE) + 1, items: pending.slice(i, i + BATCH_SIZE) });
  }

  let cursor = 0;
  async function worker() {
    while (!stopEarly) {
      const idx = cursor++;
      if (idx >= batches.length) break;
      const { batchNum, items: batch } = batches[idx];
      const t0 = Date.now();
      try {
        const results = await callGeminiWithRetry(batch, modelRef);
        const returnedIds = new Set<number>();

        const tx = sqlite.transaction(() => {
          for (const item of results) {
            if (!item || typeof item.id !== 'number' || !item.title) continue;
            returnedIds.add(item.id);
            const cleanTitle = item.title.trim();
            const normTitle = normalizeRomanian(cleanTitle);
            const orig = batch.find((b) => b.id === item.id);

            const rawArtists =
              Array.isArray(item.artists) && item.artists.length > 0
                ? item.artists.map((a) => String(a).trim()).filter(Boolean)
                : [orig?.artist_display || 'Necunoscut'];

            const artistDisplay =
              rawArtists.length <= 2
                ? rawArtists.join(' & ')
                : `${rawArtists[0]} feat. ${rawArtists.slice(1).join(', ')}`;

            const validEra =
              item.era && ['90s', '2000s', '2010s', '2020s'].includes(item.era)
                ? item.era
                : item.releaseYear
                  ? item.releaseYear < 2000
                    ? '90s'
                    : item.releaseYear < 2010
                      ? '2000s'
                      : item.releaseYear < 2020
                        ? '2010s'
                        : '2020s'
                  : '2010s';

            const aliases = Array.isArray(item.aliases)
              ? item.aliases
                  .map((a) => String(a).trim())
                  .filter((a) => a.length >= 2 && normalizeRomanian(a) !== normTitle)
              : [];

            const keep = item.keep !== false && normTitle.length >= 2;
            updateStmt.run({
              id: item.id,
              title: cleanTitle,
              normalizedTitle: normTitle,
              aliasesJson: JSON.stringify(aliases),
              artistDisplay,
              artistsJson: JSON.stringify(rawArtists),
              releaseYear:
                typeof item.releaseYear === 'number' &&
                item.releaseYear >= 1985 &&
                item.releaseYear <= 2030
                  ? item.releaseYear
                  : null,
              era: validEra,
              isActive: keep ? 1 : 0,
            });

            processed++;
            if (!keep) deactivated++;
          }

          for (const b of batch) {
            if (!returnedIds.has(b.id)) {
              sqlite.prepare('UPDATE songs SET is_ai_enriched = 1 WHERE id = ?').run(b.id);
            }
          }
        });
        tx();

        completedBatches++;
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `  ✔ Batch ${completedBatches}/${totalBatches} (#${batchNum}, ${modelRef.current}, ${dt}s) — curățate: ${processed} | junk/străine: ${deactivated}`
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

  const dupsRemoved = deduplicateAfterEnrich(sqlite);
  console.log(
    `\n✅ Gemini Run #1 finalizat: ${processed} piese curățate, ${deactivated} filtrate ca junk/străine, ${dupsRemoved} duplicate post-curățare eliminate.\n`
  );
  sqlite.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
