/**
 * AI Catalog Audit: Deduplication + Original Release-Year Repair
 *
 * Stage 1 (--stage=dups):
 *   Builds candidate duplicate clusters across all active songs (exact base titles,
 *   same-artist fuzzy/bigram/substring titles, remix/live/cover variants) and asks
 *   Gemini to adjudicate which rows are genuinely the SAME song vs distinct songs
 *   sharing a generic title. Keeps the best ORIGINAL version, merges all participating
 *   artists, preserves MAX(popularity_rank), playlist memberships, aliases & audio
 *   fallbacks, and picks the oldest authentic release year.
 *   Output: data/audit-duplicates-report.json
 *
 * Stage 2 (--stage=years):
 *   Audits active songs for wrong release_year values caused by streaming compilations,
 *   re-uploads, and posthumous uploads (e.g. "Tu ești trefla dintre ași" tagged 2026,
 *   Denisa > 2017, Petrică Cercel > 2021). Only flags songs clearly off by >= 2 years
 *   or missing/impossible years.
 *   Output: data/audit-years-report.json
 *
 * Apply flags:
 *   --apply-dups   Applies data/audit-duplicates-report.json inside a transaction
 *   --apply-years  Applies high-confidence (+ impossible-year) fixes from data/audit-years-report.json
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeRomanian } from '@regele/shared';
import { inferEraFromYear } from './cleaner.js';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
];

function resolveFromRoot(relOrAbs: string): string {
  if (path.isAbsolute(relOrAbs)) return relOrAbs;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', relOrAbs);
  }
  return path.resolve(cwd, relOrAbs);
}

const DB_PATH = resolveFromRoot(process.env.DB_PATH || './data/regele.db');
const DUPS_REPORT_PATH = resolveFromRoot('./data/audit-duplicates-report.json');
const YEARS_REPORT_PATH = resolveFromRoot('./data/audit-years-report.json');

interface SongRow {
  id: number;
  title: string;
  raw_title: string;
  normalized_title: string;
  aliases_json: string;
  artist_display: string;
  artists_json: string;
  album_name: string | null;
  release_year: number | null;
  era: string | null;
  popularity_rank: number;
  audio_provider: string;
  external_id: string;
  fallback_provider: string | null;
  fallback_external_id: string | null;
  itunes_preview_url: string | null;
  is_active: number;
}

interface DuplicateMergeDecision {
  keepId: number;
  dropIds: number[];
  mergedArtists: string[];
  cleanTitle: string;
  originalYear: number | null;
  confidence: 'high' | 'medium';
  reason: string;
}

interface YearCorrectionItem {
  id: number;
  currentYear: number | null;
  correctedYear: number;
  confidence: 'high' | 'medium';
  reason: string;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripText(s: string | null | undefined): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanBaseTitle(s: string): string {
  return stripText(s)
    .replace(
      /\b(official|video|audio|remix|live|cover|remastered|version|balkan|sped|up|slowed|reverb|edit|club|mix|vip|acoustic|hd|4k|manele|noi|original|feat|ft|prod|by|rework|mashup|20\d\d)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const TITLE_STOPWORDS = new Set([
  'de', 'la', 'si', 'cu', 'pe', 'in', 'ma', 'te', 'mi', 'ti', 'nu', 'ca', 'sa',
  'am', 'ai', 'eu', 'tu', 'un', 'o', 'cel', 'cea', 'lui', 'din', 'sau', 'dar',
  'mai', 'mea', 'meu', 'mei', 'tale', 'tai', 'fost', 'sunt', 'este', 'pentru',
]);

// Generic short titles that must NOT snowball unrelated songs via substring matching
const GENERIC_SUBSTRINGS = new Set([
  'te iubesc', 'viata mea', 'fata mea', 'inima mea', 'mama mea', 'ochii tai',
  'dragostea mea', 'iubirea mea', 'baiatul meu', 'fratii mei', 'dusmanii mei',
  'zi de zi', 'doamne', 'la multi ani', 'pentru tine', 'te ador', 'mi e dor',
  'sufletul meu', 'am un baiat', 'copiii mei', 'copi mei', 'banii banii',
  'fara tine', 'lumea mea', 'regina mea', 'printesa mea', 'sufletelul meu',
  'm am indragostit', 'nu te las', 'te vreau', 'noapte de noapte', 'o noapte',
  'mi amor', 'tinerete', 'diamantele', 'numele tau', 's a dus', 'saruta ma',
  'noapte si zi', 'zi si noapte', 'valoarea mea', 'ma omoara', 'suflet trist',
  'plange sufletul', 'obrazul meu', 'suflet pereche', 'alo alo', '7 zile',
  'sapte zile', 'de ce', 'nu stiu', 'tu si eu', 'eu si tu', 'as vrea',
]);

const VERSION_RE =
  /\b(remix|live|cover|sped up|slowed|balkan version|edit|club|mix|vip|rework|acoustic|remaster|mashup|karaoke|instrumental|sosonu)\b/i;

function bigrams(str: string): Set<string> {
  const s = str.replace(/\s+/g, ' ');
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function diceSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const bg of a) if (b.has(bg)) inter++;
  return (2 * inter) / (a.size + b.size);
}

function extractArtistTokens(artistDisplay: string): Set<string> {
  const cleaned = stripText(artistDisplay)
    .replace(/\b(feat|ft|cu|si|x|and|de|la|din|cel|band|orchestra|formatia|manele|mentolate|official|music)\b/g, ' ');
  const toks = new Set(cleaned.split(' ').filter((t) => t.length >= 3));
  // Bridge Play AJ <-> Mr. Juve / Susanu and Sorin Copilul de Aur <-> Copilul de Aur
  if (cleaned.includes('play') && cleaned.includes('aj')) {
    toks.add('juve');
    toks.add('susanu');
  }
  if (cleaned.includes('copilul') && cleaned.includes('aur')) {
    toks.add('sorin');
  }
  return toks;
}

function formatArtistsDisplay(artists: string[]): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const a of artists) {
    const clean = a.trim();
    if (!clean) continue;
    const key = stripText(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(clean);
  }
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} & ${unique[1]}`;
  return `${unique[0]} feat. ${unique.slice(1).join(', ')}`;
}

async function callGeminiJson<T>(
  prompt: string,
  modelState: { idx: number },
  temperature = 0.1
): Promise<T> {
  if (!API_KEY) throw new Error('GEMINI_API_KEY missing in .env');

  for (let attempt = 1; attempt <= 7; attempt++) {
    const model = MODEL_CHAIN[Math.min(modelState.idx, MODEL_CHAIN.length - 1)];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature,
            maxOutputTokens: 16384,
            ...(model.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          },
        }),
      });
      clearTimeout(timeout);

      if (resp.status === 429 || resp.status === 503 || resp.status === 404) {
        const body = await resp.text();
        if (
          (resp.status === 404 || (resp.status === 429 && body.includes('PerDay'))) &&
          modelState.idx < MODEL_CHAIN.length - 1
        ) {
          if (MODEL_CHAIN[modelState.idx] === model) {
            modelState.idx++;
            console.warn(`  ⚠️  Switching model ${model} -> ${MODEL_CHAIN[modelState.idx]}`);
          }
          await sleep(1000);
          continue;
        }
        const waitMs = Math.min(62_000, 6000 * attempt);
        console.warn(`  ⏳ HTTP ${resp.status} on ${model} (attempt ${attempt}/7), retrying in ${Math.round(waitMs / 1000)}s...`);
        await sleep(waitMs);
        continue;
      }

      if (!resp.ok) {
        const body = await resp.text();
        throw new Error(`Gemini HTTP ${resp.status}: ${body.slice(0, 300)}`);
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty Gemini response');

      const trimmed = rawText.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      return JSON.parse(trimmed) as T;
    } catch (err) {
      clearTimeout(timeout);
      if (attempt === 7) throw err;
      const waitMs = 3000 * attempt;
      console.warn(`  ⚠️  Retry ${attempt}/7 after error: ${(err as Error).message}`);
      await sleep(waitMs);
    }
  }
  throw new Error('Unreachable');
}

function buildDuplicateClusters(rows: SongRow[]): SongRow[][] {
  const enriched = rows.map((s) => {
    const bt = cleanBaseTitle(s.title);
    const wt = new Set(bt.split(' ').filter((w) => w.length >= 2 && !TITLE_STOPWORDS.has(w)));
    const at = extractArtistTokens(s.artist_display);
    const bg = bigrams(bt);
    const hasVer = VERSION_RE.test(`${s.raw_title} ${s.album_name || ''}`);
    return { row: s, bt, wt, at, bg, hasVer };
  });

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    if (!parent.has(x)) parent.set(x, x);
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = x;
    while (cur !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  // Pass 1: Exact cleanBaseTitle (link if shared artist, OR truly distinctive >=3 words & >=16 chars, OR explicit Cover/Remix tag)
  const byBase = new Map<string, typeof enriched>();
  for (const item of enriched) {
    if (item.bt.length < 3) continue;
    if (!byBase.has(item.bt)) byBase.set(item.bt, []);
    byBase.get(item.bt)!.push(item);
  }
  for (const [bt, list] of byBase) {
    if (list.length < 2) continue;
    const wc = bt.split(' ').length;
    const isDistinctive = (wc >= 3 && bt.length >= 16) && !GENERIC_SUBSTRINGS.has(bt);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        let sharedArt = false;
        for (const t of a.at) {
          if (b.at.has(t)) {
            sharedArt = true;
            break;
          }
        }
        const coverOrRemix = /\b(cover|remix|rework|mashup|sped up|slowed|club mix|balkan version)\b/i.test(
          `${a.row.raw_title} ${a.row.album_name || ''} ${b.row.raw_title} ${b.row.album_name || ''}`
        );
        if (sharedArt || isDistinctive || coverOrRemix) {
          union(a.row.id, b.row.id);
        }
      }
    }
  }

  // Pass 2: Same artist token + substring/token-overlap/Dice bigram similarity (catches spelling variants & remixes like "Amo, Amo" <-> "Oh lo lo amo amo", "Suflet de bagabont" <-> "Sufletul de vagabond")
  const byArtist = new Map<string, typeof enriched>();
  for (const item of enriched) {
    for (const tok of item.at) {
      if (!byArtist.has(tok)) byArtist.set(tok, []);
      byArtist.get(tok)!.push(item);
    }
  }
  for (const [, list] of byArtist) {
    if (list.length > 1500) continue;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.bt.length < 4) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.bt.length < 4) continue;
        let match = false;
        if (a.bt === b.bt) {
          match = true;
        } else {
          const shorter = a.bt.length <= b.bt.length ? a.bt : b.bt;
          const longer = a.bt.length <= b.bt.length ? b.bt : a.bt;
          if (shorter.length >= 7 && !GENERIC_SUBSTRINGS.has(shorter) && longer.includes(shorter)) {
            match = true;
          } else if (a.wt.size >= 2 && b.wt.size >= 2) {
            let inter = 0;
            for (const w of a.wt) if (b.wt.has(w)) inter++;
            const unionSz = a.wt.size + b.wt.size - inter;
            if (inter >= 2 && inter / unionSz >= 0.6) {
              match = true;
            }
          }
          if (!match && Math.abs(a.bt.length - b.bt.length) <= 6 && a.bt.length >= 9 && b.bt.length >= 9) {
            if (diceSimilarity(a.bg, b.bg) >= 0.76) {
              match = true;
            }
          }
        }
        if (match) union(a.row.id, b.row.id);
      }
    }
  }

  const groups = new Map<number, SongRow[]>();
  for (const item of enriched) {
    const r = find(item.row.id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(item.row);
  }

  // Filter to multi-song clusters; split any oversized cluster (>16 items) by sub-title chunks to keep Gemini focused
  const result: SongRow[][] = [];
  for (const grp of groups.values()) {
    if (grp.length < 2) continue;
    if (grp.length <= 18) {
      result.push(grp);
    } else {
      // Sub-partition huge generic clusters by first artist token so we don't drop anything
      const sub = new Map<string, SongRow[]>();
      for (const s of grp) {
        const key = stripText(s.artist_display).split(' ')[0] || 'other';
        if (!sub.has(key)) sub.set(key, []);
        sub.get(key)!.push(s);
      }
      for (const sg of sub.values()) {
        if (sg.length >= 2) result.push(sg);
      }
    }
  }
  return result;
}

async function runStageDups(db: Database.Database) {
  const songs = db
    .prepare(
      `SELECT id, title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
              album_name, release_year, era, popularity_rank, audio_provider, external_id,
              fallback_provider, fallback_external_id, itunes_preview_url, is_active
       FROM songs WHERE is_active = 1`
    )
    .all() as SongRow[];

  const clusters = buildDuplicateClusters(songs);
  const totalRows = clusters.reduce((acc, c) => acc + c.length, 0);
  console.log(`\n🔍 Stage 1 (Duplicates): ${clusters.length} candidate clusters (${totalRows} songs) from ${songs.length} active songs.`);

  // Pack clusters into batches of ~60 songs each
  const batches: Array<Array<{ clusterIdx: number; items: SongRow[] }>> = [];
  let currentBatch: Array<{ clusterIdx: number; items: SongRow[] }> = [];
  let currentCount = 0;

  clusters.forEach((items, clusterIdx) => {
    if (currentBatch.length > 0 && (currentCount + items.length > 65 || currentBatch.length >= 22)) {
      batches.push(currentBatch);
      currentBatch = [];
      currentCount = 0;
    }
    currentBatch.push({ clusterIdx, items });
    currentCount += items.length;
  });
  if (currentBatch.length > 0) batches.push(currentBatch);

  console.log(`📦 Packed into ${batches.length} Gemini batches (model=${MODEL_CHAIN[0]}, concurrency=2)...`);

  const modelState = { idx: 0 };
  const allDecisions: DuplicateMergeDecision[] = [];
  const validSongMap = new Map(songs.map((s) => [s.id, s]));

  let completed = 0;
  const CONCURRENCY = 2;
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const bi = nextIdx++;
      if (bi >= batches.length) break;
      const batch = batches[bi];
      const payload = batch.map((b) => ({
        c: b.clusterIdx,
        songs: b.items.map((s) => ({
          id: s.id,
          t: s.title,
          raw: s.raw_title !== s.title ? s.raw_title : undefined,
          a: s.artist_display,
          alb: s.album_name || undefined,
          yr: s.release_year,
          pop: s.popularity_rank,
          prov: s.audio_provider,
        })),
      }));

      const prompt = `Ești un curator extrem de riguros în manele românești (1995–2026) pentru jocul „Regele Manelelor”.
Primești grupuri candidate ("c") de piese care ar putea conține DUPLICATE (aceeași melodie prezentă de 2+ ori).

REGULI CRITICE — PRECIZIE MAXIMĂ (MAI BINE NU FUZIONEZI DECÂT SĂ ȘTERGI UN HIT DIFERIT!):
1. FUZIONEAZĂ DOAR piesele care sunt 100% ACEEAȘI ÎNREGISTRARE / MELODIE:
   - Exemple DA (corecte):
     * "Amo, Amo" (Babasha, 2024) + "Amo amo" (Mcve & Babasha, 2024) + "Oh lo lo amo amo" (Hermenotis & Babasha, 2025) -> keepId=original Babasha, mergedArtists=["Babasha"]!
     * "Made in Romania" (Petrică Cercel feat. Florin Cercel, Ionuț Cercel, 2008) + "Made in Romania" (Ionuț Cercel, 2008) + "Made in Romania (Trapanele Rework)" (Jianu..., 2023) -> keepId=original 2008, mergedArtists=["Ionuț Cercel", "Petrică Cercel", "Florin Cercel"]!
     * "Alo, Alo" (Sorin Copilul de Aur & Laura Vass, 2005) + "Alo, Alo" (Copilul de Aur, 2006) -> keepId=2005, mergedArtists=["Sorin Copilul de Aur", "Laura Vass"]!
     * "Alo Alo" (Samanta & Tzancă Uraganu, 2024) + "Alo, Alo" (Tzancă Uraganu, 2024) -> GRUP SEPARAT de cel din 2005!! keepId=2024, mergedArtists=["Tzancă Uraganu", "Samanta"]!
     * "Suflet de bagabont" (Andrei Bănuță, 2023) + "Suflet de bagabont" (Bogdan DLP, 2024) -> aceeași piesă (duet real), mergedArtists=["Andrei Bănuță", "Bogdan DLP"]!
     * "Ia-mă viața mea în brațe" (Florin Salam, 2014) + "Ia-mă-n brațe viața mea" (Florin Salam, 2026) -> aceeași piesă, keepId=2014!
     * "Ne poartă lumea respectu" + "Ne poartă lumea respectul" (Petrică Cercel) -> aceeași piesă!
     * "7 zile" (Costel Biju, 2024) + "7 zile (Cover)" (Bogdan DLP, 2024) + "7 zile (Cover)" (Iuly Neamțu, 2024) -> păstrează originalul Costel Biju 2024, mergedArtists=["Costel Biju"] (NU pune artiștii de cover în mergedArtists, și NU fuziona cu "7 zile" de Florin Salam 2005 sau Liviu Guță 2007!).
     * O piesă + propriul ei Remix / Live / Club Mix / Sped Up / Re-upload al aceluiași artist -> păstrează originalul de studio!
2. EXEMPLE NU — NU FUZIONA NICIODATĂ ACESTE CAZURI:
   - Piese COMPLET DIFERITE cu titlu identic/similar de la artiști diferiți:
     * NU fuziona "Alo alo" (Sorin Copilul de Aur 2005) cu "Alo alo" (Tzancă Uraganu 2024)!
     * NU fuziona "7 zile" (Liviu Guță 2007) cu "7 zile" (Florin Salam 2005) sau "7 zile" (Costel Biju 2024) sau "7 zile" (Claudia 2006)!
     * NU fuziona "Suflet pereche" (Sorin Copilul de Aur 2007) cu Liviu Guță (2020) sau Prințesa de Aur (2015)!
     * NU fuziona "Obrazul meu" (Florin Salam 2008) cu "Obrazul meu" (Costel Biju 2025)!
     * NU fuziona "Antalya" (Costel Biju 2022) cu "Antalya" (Liviu Guță 2008)!
   - Piese DIFERITE ale ACELUIAȘI artist care doar împart 1-2 cuvinte comune:
     * NU fuziona "Mia Mia Mi Amor" (Florin Salam 2013) cu "Abrázame mi amor" (2006) sau "Besame mi amor" (2007)!
     * NU fuziona "Toate diamantele" (Luis Gabriel 2020) cu "Diamantele" (2024) decât dacă e explicit un remix/live al aceleiași piese!
     * NU fuziona "Numele tău de azi îl voi uita" cu "Numele tău e de floare" (2 piese diferite de Adrian Minune)!
3. Cum alegi "keepId":
   - Preferă versiunea ORIGINALĂ de studio (NU Remix/Live/Cover/Rework/DJ bootleg).
   - Dacă două variante sunt ambele originale (ex. 1 artist vs 2 artiști, sau re-upload 2026 vs original), preferă originalul cu popularitate bună ("pop" mare) și preferă "deezer" peste "itunes".
4. "mergedArtists": STRICT artiștii originali care cântă pe piesa păstrată (cu diacritice corecte românești). NU adăuga DJ-i de remix (Mcve, Hermenotis, RKOV, DJEALE) și NU adăuga artiști care au făcut un Cover separat!
5. "originalYear": anul REAL ORIGINAL al piesei (cel mai vechi an autentic, NU anul unui re-upload / Best Of / 2026).

Returnează STRICT un JSON array cu obiecte:
{"keepId": number, "dropIds": number[], "mergedArtists": string[], "cleanTitle": string, "originalYear": number|null, "confidence": "high"|"medium", "reason": string scurt în română}

Dacă nu există duplicate reale în batch, returnează [].

Clustere:
${JSON.stringify(payload)}`;

      try {
        const res = await callGeminiJson<DuplicateMergeDecision[]>(prompt, modelState, 0.05);
        if (Array.isArray(res)) {
          for (const item of res) {
            if (!item || typeof item.keepId !== 'number' || !Array.isArray(item.dropIds)) continue;
            const keepSong = validSongMap.get(item.keepId);
            if (!keepSong) continue;
            const keepArtToks = extractArtistTokens(keepSong.artist_display);

            // Code-level safety guard against catastrophic cross-artist false merges!
            const safeDrops: number[] = [];
            for (const id of item.dropIds) {
              if (typeof id !== 'number' || id === item.keepId) continue;
              const dropSong = validSongMap.get(id);
              if (!dropSong) continue;
              const dropArtToks = extractArtistTokens(dropSong.artist_display);
              let sharesArtist = false;
              for (const t of keepArtToks) {
                if (dropArtToks.has(t)) {
                  sharesArtist = true;
                  break;
                }
              }
              const isExplicitCoverOrRemix = /\b(cover|remix|rework|mashup|live|sped up|slowed|club mix|balkan version)\b/i.test(
                `${dropSong.raw_title} ${dropSong.album_name || ''}`
              );
              const yearGap =
                keepSong.release_year && dropSong.release_year
                  ? Math.abs(keepSong.release_year - dropSong.release_year)
                  : 0;
              const sameExactBase = cleanBaseTitle(keepSong.title) === cleanBaseTitle(dropSong.title);

              // Block cross-artist merge if no shared artist, not an explicit cover/remix, AND either
              // years are > 3 years apart OR titles aren't exact match!
              if (!sharesArtist && !isExplicitCoverOrRemix && (!sameExactBase || yearGap > 3)) {
                console.warn(
                  `  🛡️ Guard blocked suspicious cross-artist merge: keep ${keepSong.id} (${keepSong.artist_display} - ${keepSong.title}, ${keepSong.release_year}) vs drop ${dropSong.id} (${dropSong.artist_display} - ${dropSong.title}, ${dropSong.release_year})`
                );
                continue;
              }
              safeDrops.push(id);
            }

            if (safeDrops.length === 0) continue;
            const mergedArtists = Array.isArray(item.mergedArtists)
              ? item.mergedArtists.filter((x) => typeof x === 'string' && x.trim()).slice(0, 5)
              : [];
            allDecisions.push({
              keepId: item.keepId,
              dropIds: Array.from(new Set(safeDrops)),
              mergedArtists,
              cleanTitle:
                typeof item.cleanTitle === 'string' && item.cleanTitle.trim()
                  ? item.cleanTitle.trim()
                  : keepSong.title,
              originalYear:
                typeof item.originalYear === 'number' &&
                item.originalYear >= 1990 &&
                item.originalYear <= 2026
                  ? Math.round(item.originalYear)
                  : keepSong.release_year,
              confidence: item.confidence === 'medium' ? 'medium' : 'high',
              reason: String(item.reason || ''),
            });
          }
        }
      } catch (err) {
        console.error(`  ❌ Batch ${bi + 1}/${batches.length} failed:`, (err as Error).message);
      }

      completed++;
      if (completed % 5 === 0 || completed === batches.length) {
        console.log(`  ✓ Duplicates progress: ${completed}/${batches.length} batches (${allDecisions.length} merge groups found)`);
      }
      await sleep(2200);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Resolve any overlapping decisions safely (a song dropped in one decision cannot be kept in another)
  const droppedSet = new Set<number>();
  const finalDecisions: DuplicateMergeDecision[] = [];
  // Prefer high confidence first
  allDecisions.sort((a, b) => (a.confidence === 'high' ? 0 : 1) - (b.confidence === 'high' ? 0 : 1));
  for (const d of allDecisions) {
    if (droppedSet.has(d.keepId)) continue;
    const drops = d.dropIds.filter((id) => !droppedSet.has(id) && id !== d.keepId);
    if (drops.length === 0) continue;
    for (const id of drops) droppedSet.add(id);
    finalDecisions.push({ ...d, dropIds: drops });
  }

  const enrichedReport = finalDecisions.map((d) => {
    const keep = validSongMap.get(d.keepId)!;
    const dropped = d.dropIds.map((id) => {
      const s = validSongMap.get(id)!;
      return { id: s.id, title: s.title, artist: s.artist_display, year: s.release_year, pop: s.popularity_rank };
    });
    return {
      ...d,
      keepBefore: {
        id: keep.id,
        title: keep.title,
        artist: keep.artist_display,
        year: keep.release_year,
        pop: keep.popularity_rank,
      },
      droppedDetails: dropped,
    };
  });

  fs.writeFileSync(
    DUPS_REPORT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalMergeGroups: enrichedReport.length,
        totalDroppedSongs: enrichedReport.reduce((a, b) => a + b.dropIds.length, 0),
        highConfidenceGroups: enrichedReport.filter((r) => r.confidence === 'high').length,
        mediumConfidenceGroups: enrichedReport.filter((r) => r.confidence === 'medium').length,
        decisions: enrichedReport,
      },
      null,
      2
    )
  );

  console.log(`\n✅ Stage 1 report written to ${DUPS_REPORT_PATH}`);
  console.log(
    `   Merge groups: ${enrichedReport.length} (high=${enrichedReport.filter((r) => r.confidence === 'high').length}, medium=${enrichedReport.filter((r) => r.confidence === 'medium').length}) | Songs to deduplicate: ${enrichedReport.reduce((a, b) => a + b.dropIds.length, 0)}`
  );
}

function applyDupsReport(db: Database.Database, includeMedium = false) {
  if (!fs.existsSync(DUPS_REPORT_PATH)) {
    throw new Error(`Missing ${DUPS_REPORT_PATH} — run --stage=dups first.`);
  }
  const report = JSON.parse(fs.readFileSync(DUPS_REPORT_PATH, 'utf8')) as {
    decisions: DuplicateMergeDecision[];
  };
  const selected = report.decisions.filter((d) => includeMedium || d.confidence === 'high');

  // Map artist playlist slugs so merged artists get linked cleanly to existing artist playlists
  const artistPlaylists = db
    .prepare("SELECT id, slug, name FROM playlists WHERE category = 'artist'")
    .all() as Array<{ id: number; slug: string; name: string }>;
  const playlistByArtistKey = new Map<string, number>();
  for (const p of artistPlaylists) {
    playlistByArtistKey.set(stripText(p.name), p.id);
  }

  const getSongStmt = db.prepare(
    `SELECT id, title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
            album_name, release_year, era, popularity_rank, audio_provider, external_id,
            fallback_provider, fallback_external_id, itunes_preview_url, is_active
     FROM songs WHERE id = ?`
  );
  const deactivateStmt = db.prepare('UPDATE songs SET is_active = 0 WHERE id = ?');
  const getPlaylistsForSong = db.prepare('SELECT playlist_id FROM playlist_songs WHERE song_id = ?');
  const linkPlaylist = db.prepare(
    'INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id) VALUES (?, ?)'
  );
  const updateKeepStmt = db.prepare(`
    UPDATE songs
    SET title = ?,
        normalized_title = ?,
        aliases_json = ?,
        artist_display = ?,
        artists_json = ?,
        release_year = ?,
        era = ?,
        popularity_rank = ?,
        fallback_provider = ?,
        fallback_external_id = ?,
        itunes_preview_url = ?
    WHERE id = ?
  `);

  let mergedGroups = 0;
  let droppedTotal = 0;

  db.transaction(() => {
    for (const d of selected) {
      const keep = getSongStmt.get(d.keepId) as SongRow | undefined;
      if (!keep || keep.is_active !== 1) continue;

      const drops = d.dropIds
        .map((id) => getSongStmt.get(id) as SongRow | undefined)
        .filter((s): s is SongRow => Boolean(s && s.is_active === 1));
      if (drops.length === 0) continue;

      // 1. Merge popularity_rank = MAX across group
      let maxPop = keep.popularity_rank;
      for (const dr of drops) {
        if (dr.popularity_rank > maxPop) maxPop = dr.popularity_rank;
      }

      // 2. Merge aliases_json + add alternate titles if distinct and clean
      const aliasSet = new Set<string>();
      const addAlias = (a: string) => {
        const t = a.trim();
        if (t && normalizeRomanian(t) !== normalizeRomanian(d.cleanTitle)) {
          aliasSet.add(t);
        }
      };
      for (const s of [keep, ...drops]) {
        try {
          const parsed = JSON.parse(s.aliases_json || '[]');
          if (Array.isArray(parsed)) for (const al of parsed) if (typeof al === 'string') addAlias(al);
        } catch {}
        if (s.title && !VERSION_RE.test(s.title)) addAlias(s.title);
      }

      // 3. Merge participating artists (prefer Gemini's clean mergedArtists, fallback to existing keep artists)
      let keepExistingArtists: string[] = [];
      try {
        const parsed = JSON.parse(keep.artists_json || '[]');
        if (Array.isArray(parsed)) keepExistingArtists = parsed.filter((x) => typeof x === 'string');
      } catch {}
      const finalArtists =
        d.mergedArtists.length > 0 ? d.mergedArtists : keepExistingArtists.length > 0 ? keepExistingArtists : [keep.artist_display];
      const finalArtistDisplay = formatArtistsDisplay(finalArtists) || keep.artist_display;

      // 4. Pick oldest valid release year across group & Gemini's originalYear
      const candidateYears = [
        d.originalYear,
        keep.release_year,
        ...drops.map((x) => x.release_year),
      ].filter((y): y is number => typeof y === 'number' && y >= 1990 && y <= 2026);
      const oldestYear =
        d.originalYear && d.originalYear >= 1990 && d.originalYear <= 2026
          ? Math.min(d.originalYear, ...candidateYears)
          : candidateYears.length > 0
            ? Math.min(...candidateYears)
            : keep.release_year;
      const finalEra = oldestYear ? inferEraFromYear(oldestYear) : keep.era;

      // 5. Preserve working iTunes fallback if keep didn't have one
      let fbProvider = keep.fallback_provider;
      let fbExtId = keep.fallback_external_id;
      let itunesUrl = keep.itunes_preview_url;
      if (!fbProvider) {
        const itunesDrop = drops.find((x) => x.audio_provider === 'itunes' && x.itunes_preview_url);
        if (itunesDrop) {
          fbProvider = 'itunes';
          fbExtId = itunesDrop.external_id;
          if (!itunesUrl) itunesUrl = itunesDrop.itunes_preview_url;
        }
      }

      // 6. Transfer playlist memberships from dropped songs + ensure every participating artist playlist is linked
      for (const dr of drops) {
        const pls = getPlaylistsForSong.all(dr.id) as Array<{ playlist_id: number }>;
        for (const pl of pls) linkPlaylist.run(pl.playlist_id, keep.id);
        deactivateStmt.run(dr.id);
        droppedTotal++;
      }
      for (const art of finalArtists) {
        const pid = playlistByArtistKey.get(stripText(art));
        if (pid) linkPlaylist.run(pid, keep.id);
      }

      const normTitle = normalizeRomanian(d.cleanTitle) || keep.normalized_title;
      updateKeepStmt.run(
        d.cleanTitle,
        normTitle,
        JSON.stringify(Array.from(aliasSet).slice(0, 6)),
        finalArtistDisplay,
        JSON.stringify(finalArtists),
        oldestYear,
        finalEra,
        maxPop,
        fbProvider,
        fbExtId,
        itunesUrl,
        keep.id
      );
      mergedGroups++;
    }
  })();

  console.log(`✅ Applied Stage 1 deduplication: ${mergedGroups} merge groups, ${droppedTotal} duplicate songs deactivated.`);
}

async function runStageYears(db: Database.Database) {
  const songs = db
    .prepare(
      `SELECT id, title, raw_title, artist_display, album_name, release_year, audio_provider, popularity_rank
       FROM songs
       WHERE is_active = 1
       ORDER BY popularity_rank DESC`
    )
    .all() as Array<{
    id: number;
    title: string;
    raw_title: string;
    artist_display: string;
    album_name: string | null;
    release_year: number | null;
    audio_provider: string;
    popularity_rank: number;
  }>;

  const BATCH_SIZE = 100;
  const batches: Array<typeof songs> = [];
  for (let i = 0; i < songs.length; i += BATCH_SIZE) {
    batches.push(songs.slice(i, i + BATCH_SIZE));
  }

  console.log(`\n📅 Stage 2 (Release Years): auditing ALL ${songs.length} active songs in ${batches.length} batches (model=${MODEL_CHAIN[0]}, concurrency=2)...`);

  const modelState = { idx: 0 };
  const songMap = new Map(songs.map((s) => [s.id, s]));
  const corrections: YearCorrectionItem[] = [];

  let completed = 0;
  const CONCURRENCY = 2;
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const bi = nextIdx++;
      if (bi >= batches.length) break;
      const batch = batches[bi];
      const payload = batch.map((s) => ({
        id: s.id,
        t: s.title,
        a: s.artist_display,
        alb: s.album_name || undefined,
        yr: s.release_year,
        prov: s.audio_provider,
      }));

      const prompt = `Ești un istoric și expert enciclopedic în manele românești (1995–2026).
Audităm baza de date a jocului „Regele Manelelor” pentru runda „Ghicește Anul” și „Adevărat/Fals”.
Problema majoră: Deezer și iTunes pun frecvent anul în care a fost reîncărcată o piesă veche pe compilații sau single-uri reeditate (de ex. „Tu ești trefla dintre ași” de Nicolae Guță & Mr. Juve apare cu 2026 în loc de ~2006–2007; piese ale Denisei apar cu 2018–2026 deși a decedat în 2017; piese ale lui Petrică Cercel apar după 2021 deși a decedat în septembrie 2021!).

FAPTE ISTORICE OBLIGATORII:
- Denisa (Denisa Răducu — NU confunda cu Denisa Tanigoi care e alt artist activ în 2024!) a decedat în iulie 2017 -> ORICE piesă originală Denisa (Răducu) cu yr > 2017 are an GREȘIT (majoritatea sunt 2004–2016)!
- Petrică Cercel a decedat în septembrie 2021 -> ORICE piesă originală Petrică Cercel cu yr > 2021 are an GREȘIT!
- Hituri clasice de Nicolae Guță, Florin Salam, Adrian Minune, Vali Vijelie, Adi de la Vâlcea, Liviu Guță, Sorin Copilul de Aur, Laura Vass, Ionuț Cercel, Mr. Juve, Susanu, Play AJ, Asu, Dan Armeanca, Carmen Șerban, Nicu Paleru, Jean de la Craiova, Cristian Rizescu, Liviu Puștiu, Florin Pește, Babi Minune, Blondu de la Timișoara, Cristi Dules care au yr 2018–2026 dar sunt în realitate piese din anii 2000–2015 reîncărcate recent -> corectează-le la anul REAL original!
- Verifică și invers: artiști noi (Babasha >= 2022, Bogdan DLP >= 2018, Iuly Neamțu >= 2018, Luis Gabriel >= 2019, Jador >= 2018, Tzancă Uraganu >= 2014, Dani Mocanu >= 2014, Costel Biju >= 2015, Leo de la Roșiori >= 2016) care ar avea un an imposibil de vechi.
- Orice piesă cu yr = null -> estimează anul original.

REGULĂ STRICTĂ DE PRECIZIE (FĂRĂ ZGOMOT!):
- Include o piesă în JSON **DOAR DACĂ** anul actual "yr" este null, imposibil, sau ești SIGUR că diferă de anul real original cu **CEL PUȚIN 2 ANI** (|correctedYear - yr| >= 2)!
- Dacă o piesă nouă din 2022–2026 chiar a ieșit atunci (ex. Tzancă Uraganu / Babasha / Bogdan DLP / Costel Biju / Iuly Neamțu / Luis Gabriel / Jador / Dani Mocanu single nou) sau dacă anul e deja corect (±1 an), **NU o include în JSON**!
- "confidence":
  * "high": ești foarte sigur (hit cunoscut, artist decedat, piesă clar reîncărcată din anii 2000–2015 cu an 2020–2026, compilație Best Of, sau an imposibil).
  * "medium": probabil reîncărcare / an greșit, dar anul exact e estimat aproximativ (±2–3 ani).

Returnează STRICT un JSON array cu obiecte:
{"id": number, "correctedYear": number, "confidence": "high"|"medium", "reason": string scurt în română}

Dacă toate piesele din batch au ani corecți/plauzibili, returnează [].

Piese:
${JSON.stringify(payload)}`;

      try {
        const res = await callGeminiJson<
          Array<{ id: number; correctedYear: number; confidence: 'high' | 'medium'; reason: string }>
        >(prompt, modelState, 0.05);
        if (Array.isArray(res)) {
          for (const item of res) {
            if (!item || typeof item.id !== 'number' || typeof item.correctedYear !== 'number') continue;
            const orig = songMap.get(item.id);
            if (!orig) continue;
            const yr = Math.round(item.correctedYear);
            if (yr < 1990 || yr > 2026) continue;
            // Enforce >= 2 years difference unless original year is null or impossible
            if (orig.release_year !== null && Math.abs(yr - orig.release_year) < 2) continue;
            corrections.push({
              id: item.id,
              currentYear: orig.release_year,
              correctedYear: yr,
              confidence: item.confidence === 'medium' ? 'medium' : 'high',
              reason: String(item.reason || ''),
            });
          }
        }
      } catch (err) {
        console.error(`  ❌ Year batch ${bi + 1}/${batches.length} failed:`, (err as Error).message);
      }

      completed++;
      if (completed % 10 === 0 || completed === batches.length) {
        console.log(`  ✓ Years progress: ${completed}/${batches.length} batches (${corrections.length} corrections flagged)`);
      }
      await sleep(2200);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const enriched = corrections.map((c) => {
    const s = songMap.get(c.id)!;
    return {
      ...c,
      title: s.title,
      artist: s.artist_display,
      album: s.album_name,
      popularity_rank: s.popularity_rank,
    };
  });
  enriched.sort((a, b) => b.popularity_rank - a.popularity_rank);

  fs.writeFileSync(
    YEARS_REPORT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalAudited: songs.length,
        totalFlagged: enriched.length,
        highConfidence: enriched.filter((x) => x.confidence === 'high').length,
        mediumConfidence: enriched.filter((x) => x.confidence === 'medium').length,
        corrections: enriched,
      },
      null,
      2
    )
  );

  console.log(`\n✅ Stage 2 report written to ${YEARS_REPORT_PATH}`);
  console.log(
    `   Flagged: ${enriched.length} (high=${enriched.filter((x) => x.confidence === 'high').length}, medium=${enriched.filter((x) => x.confidence === 'medium').length})`
  );
}

function applyYearsReport(db: Database.Database, includeMedium = false) {
  if (!fs.existsSync(YEARS_REPORT_PATH)) {
    throw new Error(`Missing ${YEARS_REPORT_PATH} — run --stage=years first.`);
  }
  const report = JSON.parse(fs.readFileSync(YEARS_REPORT_PATH, 'utf8')) as {
    corrections: Array<YearCorrectionItem & { artist?: string }>;
  };

  const updateYearStmt = db.prepare('UPDATE songs SET release_year = ?, era = ? WHERE id = ? AND is_active = 1');
  let updated = 0;

  db.transaction(() => {
    for (const c of report.corrections) {
      const normArt = c.artist ? stripText(c.artist) : '';
      const isDenisaRaducu = normArt.includes('denisa') && !normArt.includes('tanigoi');
      const isImpossible =
        c.currentYear === null ||
        (isDenisaRaducu && c.currentYear > 2017) ||
        (normArt.includes('petrica cercel') && c.currentYear > 2021);
      if (!includeMedium && c.confidence !== 'high' && !isImpossible) continue;
      const res = updateYearStmt.run(c.correctedYear, inferEraFromYear(c.correctedYear), c.id);
      updated += res.changes;
    }
  })();

  console.log(`✅ Applied Stage 2 release-year fixes: ${updated} songs updated.`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const stageArg = process.argv.find((a) => a.startsWith('--stage='))?.slice('--stage='.length);
  const includeMedium = args.has('--include-medium');

  const db = new Database(DB_PATH);
  try {
    if (stageArg === 'dups') {
      await runStageDups(db);
    } else if (stageArg === 'years') {
      await runStageYears(db);
    } else if (args.has('--apply-dups')) {
      applyDupsReport(db, includeMedium);
    } else if (args.has('--apply-years')) {
      applyYearsReport(db, includeMedium);
    } else {
      console.log('Usage: tsx src/audit-dups-and-years.ts [--stage=dups | --apply-dups | --stage=years | --apply-years] [--include-medium]');
    }
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
