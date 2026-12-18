/**
 * GEMINI RUN #3 — Strict 95%+ Confidence Non-Manele Filter
 *
 * Audits all active songs in SQLite and removes ONLY songs where Gemini is >= 95% confident
 * they are NOT Romanian manele / lăutărească / Romanian party music (e.g. Spanish/Latin
 * Luis Gabriel collisions like "Llévame", Italian Nek pop tracks, foreign artist collisions,
 * pure instrumentals/karaoke/skits).
 *
 * Explicitly preserves authentic Romani-language manele classics (Chaiorie, Shukarule, etc.)
 * and writes an audit log to data/removed-non-manele.json.
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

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

const BATCH_SIZE = parseArgNumber('--batch=', 100);
const CONCURRENCY = parseArgNumber('--concurrency=', 3);

function resolveFromRoot(relOrAbs: string): string {
  if (path.isAbsolute(relOrAbs)) return relOrAbs;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', relOrAbs);
  }
  return path.resolve(cwd, relOrAbs);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

interface SongAuditRow {
  id: number;
  title: string;
  raw_title: string;
  artist_display: string;
  album_name: string | null;
  popularity_rank: number;
}

interface RemoveDecision {
  id: number;
  reason: string;
}

async function auditBatchWithRetry(
  batch: SongAuditRow[],
  modelRef: { current: string }
): Promise<RemoveDecision[]> {
  const compact = batch.map((s) => ({
    id: s.id,
    t: s.title,
    raw: s.raw_title !== s.title ? s.raw_title : undefined,
    a: s.artist_display,
    alb: s.album_name || undefined,
  }));

  const prompt = `Ești auditorul de calitate pentru jocul românesc „Regele Manelelor”.
Verifică această listă de piese și identifică DOAR piesele despre care ești 95%+ SIGUR că NU sunt manele sau muzică românească de petrecere / lăutărească.

ELIMINĂ (include în răspuns) DOAR dacă e clar 95%+ sigur una din următoarele:
1. Coliziune de nume cu artiști STRĂINI (FOARTE IMPORTANT! Ex: cântăreți spanioli/latini numiți "Luis Gabriel" cu piese ca "Llévame", "Decídete", "Por fin te podré abrazar", "Ya te encontré"; cântărețul italian "Nek"; artiști străini "Claudia", "Asu", "Lélé", "Denisa", "Play AJ", "Lele" etc. cu titluri în spaniolă, italiană, franceză, engleză, germană, rusă, portugheză, arabă, turcă, japoneză).
2. Piese în engleză/spaniolă/franceză/italiană/altă limbă care evident nu sunt manele românești (atenție: PĂSTREAZĂ manelele românești cu 1-2 cuvinte celebre în engleză/străină gen "Made in Romania", "Saint Tropez", "Havana", "Burj Khalifa", "Maldive", "Miami", "Money", "Boss", "VIP", "Instagram", "Unfollow", "Champions League", "Elveția", "Dubai", "Jamaica", "Brazilianca"!).
3. Piese românești din genuri complet străine (rock, folk, colinde bisericești, rap underground non-manea) sau instrumentale pure, karaoke, colaje, intro-uri.

PĂSTREAZĂ OBLIGATORIU (NU elimina!):
- Toate manelele românești, manele vechi, trapanele, pop-manele, muzică de petrecere / lăutărească / de nuntă.
- Manelele în limba romani / țigănească ale artiștilor români (ex: "Chaiorie", "Shukarule", "Dade dade", "Tu san sari", "So se devla", "Cikalaca", "Loli phabai" etc.).
- Orice piesă la care nu ești 95%+ sigur — în caz de dubiu, PĂSTREAZ-O!

Returnează STRICT un JSON array cu obiecte {"id": number, "reason": string scurt} DOAR pentru piesele care trebuie ELIMINATE. Dacă toate piesele din batch sunt OK, returnează [].

Piese:
${JSON.stringify(compact)}`;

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
            temperature: 0.1,
            maxOutputTokens: 8192,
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
      const parsed = JSON.parse(cleanedJson) as RemoveDecision[];
      if (!Array.isArray(parsed)) throw new Error('Gemini nu a returnat un array JSON.');
      return parsed;
    } catch (err) {
      clearTimeout(timeout);
      if (attempt >= 4) throw err;
      const waitMs = 2500 * attempt;
      console.log(`  ⚠️ Eroare temporară (${(err as Error).message.slice(0, 80)}) — reîncerc în ${(waitMs / 1000).toFixed(1)}s...`);
      await sleep(waitMs);
    }
  }
  throw new Error('Batch eșuat după 4 încercări.');
}

async function main() {
  if (!API_KEY) {
    console.error('❌ Lipsește GEMINI_API_KEY în .env!');
    process.exit(1);
  }

  const dbPath = resolveFromRoot(process.env.DB_PATH || './data/regele.db');
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  // Step 1: Fix Deezer unranked placeholder rank=100000 & normalize artist spelling duplicates
  const fixedRank = sqlite
    .prepare('UPDATE songs SET popularity_rank = 15000 WHERE popularity_rank = 100000')
    .run().changes;
  const fixedTzanca = sqlite
    .prepare("UPDATE songs SET artist_display = REPLACE(artist_display, 'Tzanca Uraganu', 'Tzancă Uraganu') WHERE artist_display LIKE '%Tzanca Uraganu%'")
    .run().changes;
  const fixedNarcis = sqlite
    .prepare("UPDATE songs SET artist_display = REPLACE(artist_display, 'Narcis de la Barbulești', 'Narcis de la Bărbulești') WHERE artist_display LIKE '%Narcis de la Barbulești%'")
    .run().changes;

  console.log(`\n🔧 Fix-uri de date aplicate:`);
  console.log(`   - Resetat placeholder Deezer rank=100000 -> 15000: ${fixedRank} piese`);
  console.log(`   - Normalizat diacritice artiști: Tzancă (${fixedTzanca}), Narcis (${fixedNarcis})`);

  // Step 2: Strict 95%+ AI audit for non-manele (incremental by default: ONLY ai_filtered = 0!)
  const cols = sqlite.prepare('PRAGMA table_info(songs)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'ai_filtered')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_filtered INTEGER NOT NULL DEFAULT 0');
  }

  const auditAll = process.argv.includes('--all');
  const songs = sqlite
    .prepare(
      auditAll
        ? `SELECT id, title, raw_title, artist_display, album_name, popularity_rank
           FROM songs
           WHERE is_active = 1
           ORDER BY popularity_rank DESC`
        : `SELECT id, title, raw_title, artist_display, album_name, popularity_rank
           FROM songs
           WHERE is_active = 1 AND ai_filtered = 0
           ORDER BY popularity_rank DESC`
    )
    .all() as SongAuditRow[];

  if (songs.length === 0) {
    console.log('\n✅ Toate piesele active au fost deja auditate (ai_filtered = 1). Nimic nou de filtrat!');
    sqlite.pragma('wal_checkpoint(TRUNCATE)');
    sqlite.close();
    return;
  }

  const batches: Array<{ batchNum: number; items: SongAuditRow[] }> = [];
  for (let i = 0; i < songs.length; i += BATCH_SIZE) {
    batches.push({ batchNum: Math.floor(i / BATCH_SIZE) + 1, items: songs.slice(i, i + BATCH_SIZE) });
  }

  const modelRef = { current: PRIMARY_MODEL };
  console.log(`\n🛡️ Audit AI strict (95%+ siguranță non-manea) pe ${songs.length} piese ${auditAll ? 'active' : 'NOI'} (${batches.length} batch-uri de ${BATCH_SIZE})...\n`);

  const disableStmt = sqlite.prepare('UPDATE songs SET is_active = 0, ai_filtered = 1 WHERE id = ?');
  const markFilteredStmt = sqlite.prepare('UPDATE songs SET ai_filtered = 1 WHERE id = ?');
  const deleteLinksStmt = sqlite.prepare('DELETE FROM playlist_songs WHERE song_id = ?');
  const removedAudit: Array<{ id: number; title: string; artist: string; reason: string }> = [];

  let cursor = 0;
  let completed = 0;
  let stopEarly = false;

  async function worker() {
    while (!stopEarly) {
      const idx = cursor++;
      if (idx >= batches.length) break;
      const { batchNum, items: batch } = batches[idx];
      const byId = new Map(batch.map((s) => [s.id, s]));
      const t0 = Date.now();
      try {
        const toRemove = await auditBatchWithRetry(batch, modelRef);
        let removedInBatch = 0;
        const tx = sqlite.transaction(() => {
          for (const s of batch) {
            markFilteredStmt.run(s.id);
          }
          for (const item of toRemove) {
            if (!item || typeof item.id !== 'number') continue;
            const orig = byId.get(item.id);
            if (!orig) continue;
            disableStmt.run(item.id);
            deleteLinksStmt.run(item.id);
            removedInBatch++;
            removedAudit.push({
              id: orig.id,
              title: orig.title,
              artist: orig.artist_display,
              reason: String(item.reason || 'non-manea'),
            });
          }
        });
        tx();
        completed++;
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `  ✔ Batch ${completed}/${batches.length} (#${batchNum}, ${modelRef.current}, ${dt}s) — eliminate în batch: ${removedInBatch} (total: ${removedAudit.length})`
        );
        await sleep(300);
      } catch (err) {
        console.error(`  ❌ Eroare batch #${batchNum}: ${(err as Error).message}`);
        if ((err as Error).message.includes('429')) stopEarly = true;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()));

  const auditPath = resolveFromRoot('./data/removed-non-manele.json');
  fs.writeFileSync(auditPath, JSON.stringify({ auditedAt: new Date().toISOString(), count: removedAudit.length, removed: removedAudit }, null, 2));

  const remainingActive = (
    sqlite.prepare('SELECT COUNT(*) as c FROM songs WHERE is_active = 1').get() as { c: number }
  ).c;

  console.log(`\n✅ Audit finalizat! Eliminate: ${removedAudit.length} piese non-manele | Rămase active: ${remainingActive}`);
  console.log(`   Audit salvat în: ${auditPath}`);
  if (removedAudit.length > 0) {
    console.log('\n📋 Exemple de piese eliminate:');
    for (const r of removedAudit.slice(0, 25)) {
      console.log(`   ✗ ${r.title} — ${r.artist} (${r.reason})`);
    }
  }
  sqlite.pragma('wal_checkpoint(TRUNCATE)');
  console.log('');
  sqlite.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
