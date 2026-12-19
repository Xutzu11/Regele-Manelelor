/**
 * Evidence-based Release-Year Verifier (NO AI GUESSING).
 *
 * For every active song with release_year >= 2010 (or NULL / impossible), searches Deezer
 * (and iTunes RO as a secondary source) for ALL published versions of the SAME recording:
 *   - same normalized title (exact match after stripping diacritics/parentheses/feat.)
 *   - same artist (full-name match against any participating artist)
 *   - same duration (±7s) when our own duration is known  -> guards against different songs with identical titles
 *   - excludes remix / sped up / slowed / cover / karaoke / instrumental versions
 * Takes the EARLIEST real release date found. Proposes a correction ONLY if that evidence year is
 * at least 2 years older than the current year. Never moves a year later. Read-only on the DB.
 *
 * Output: data/audit-years-evidence.json
 *
 * Usage: tsx src/verify-years-evidence.ts [--min-year=2010] [--itunes-cap=600]
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

function resolveFromRoot(rel: string): string {
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) return path.resolve(cwd, '..', '..', rel);
  return path.resolve(cwd, rel);
}

function argNum(prefix: string, fallback: number): number {
  const f = process.argv.find((a) => a.startsWith(prefix));
  const v = f ? Number(f.slice(prefix.length)) : NaN;
  return Number.isFinite(v) ? v : fallback;
}

const DB_PATH = resolveFromRoot(process.env.DB_PATH || './data/regele.db');
const OUT_PATH = resolveFromRoot('./data/audit-years-evidence.json');
const AI_REPORT_PATH = resolveFromRoot('./data/audit-years-report.json');
const MIN_YEAR = argNum('--min-year=', 2010);
const ITUNES_CAP = argNum('--itunes-cap=', 600);
const DURATION_TOL_SEC = 7;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function stripDiacritics(s: string): string {
  return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const VERSION_EXCLUDE_RE =
  /\b(remix|sped\s*up|slowed|reverb|cover|karaoke|instrumental|nightcore|8d|mashup|bootleg|rework|negativ|playback)\b/i;

function normTitle(raw: string): string {
  let s = stripDiacritics(raw)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ');
  s = s.split(/\s(?:feat\.?|ft\.?|featuring)\s/)[0];
  s = s.replace(/\s-\s.*$/, ' '); // "Title - Live", "Title - Radio Edit"
  return s
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARTIST_ALIASES: Array<[RegExp, string]> = [
  [/\btanca\b/g, 'tzanca'],
  [/\bmr\.?\s*juve\b/g, 'mr juve'],
  [/\bblondu'?\b/g, 'blondu'],
];

function normArtist(raw: string): string {
  let s = stripDiacritics(raw).replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, rep] of ARTIST_ALIASES) s = s.replace(re, rep);
  return s.replace(/'/g, '').trim();
}

function splitArtistCredit(raw: string): string[] {
  return raw
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\bsi\b|\bși\b|\bcu\b|\bwith\b)\s*/i)
    .map((x) => normArtist(x))
    .filter((x) => x.length >= 2);
}

function artistMatches(candidateCredit: string, ours: string[]): boolean {
  const cand = splitArtistCredit(candidateCredit);
  for (const c of cand) {
    for (const o of ours) {
      if (!c || !o) continue;
      if (c === o) return true;
      const shorter = c.length <= o.length ? c : o;
      const longer = c.length <= o.length ? o : c;
      if (shorter.length >= 5 && (longer.startsWith(shorter + ' ') || longer.endsWith(' ' + shorter))) {
        // e.g. "copilul de aur" vs "sorin copilul de aur"; guards "liviu guta" vs "nicolae guta"
        return true;
      }
    }
  }
  return false;
}

function validYear(dateStr: string | undefined | null): number | null {
  if (!dateStr) return null;
  const y = Number(String(dateStr).slice(0, 4));
  if (!Number.isFinite(y) || y < 1990 || y > 2026) return null;
  return y;
}

// ---------------- Deezer client (global rate limit ~9 req/s, handles quota error code 4) ----------------
let deezerNextSlot = 0;
async function deezerGet<T>(url: string): Promise<T | null> {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const now = Date.now();
    const wait = Math.max(0, deezerNextSlot - now);
    deezerNextSlot = Math.max(now, deezerNextSlot) + 115;
    if (wait > 0) await sleep(wait);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12_000);
      const resp = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      if (!resp.ok) {
        await sleep(800 * attempt);
        continue;
      }
      const data = (await resp.json()) as T & { error?: { code?: number } };
      if (data && (data as { error?: { code?: number } }).error) {
        const code = (data as { error?: { code?: number } }).error?.code;
        if (code === 4) {
          await sleep(2500 * attempt);
          continue;
        }
        return null;
      }
      return data;
    } catch {
      await sleep(700 * attempt);
    }
  }
  return null;
}

interface DeezerSearchTrack {
  id: number;
  title: string;
  title_short?: string;
  duration: number;
  artist: { name: string };
  album: { id: number; title: string };
}

const albumDateCache = new Map<number, { date: string | null; title: string }>();
async function deezerAlbumDate(albumId: number): Promise<{ date: string | null; title: string }> {
  const cached = albumDateCache.get(albumId);
  if (cached) return cached;
  const data = await deezerGet<{ release_date?: string; title?: string }>(
    `https://api.deezer.com/album/${albumId}`
  );
  const res = { date: data?.release_date ?? null, title: data?.title ?? '' };
  albumDateCache.set(albumId, res);
  return res;
}

// ---------------- iTunes client (~1 req / 3.1s) ----------------
let itunesNextSlot = 0;
async function itunesSearch(term: string): Promise<Array<{
  trackName: string;
  artistName: string;
  collectionName: string;
  releaseDate: string;
  trackTimeMillis?: number;
  trackId: number;
}>> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const now = Date.now();
    const wait = Math.max(0, itunesNextSlot - now);
    itunesNextSlot = Math.max(now, itunesNextSlot) + 3100;
    if (wait > 0) await sleep(wait);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12_000);
      const resp = await fetch(
        `https://itunes.apple.com/search?country=ro&entity=song&limit=50&term=${encodeURIComponent(term)}`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      if (resp.status === 403 || resp.status === 429) {
        itunesNextSlot = Date.now() + 30_000 * attempt;
        continue;
      }
      if (!resp.ok) continue;
      const data = (await resp.json()) as { results?: never[] };
      return data.results ?? [];
    } catch {
      await sleep(2000 * attempt);
    }
  }
  return [];
}

interface SongRow {
  id: number;
  title: string;
  raw_title: string;
  artist_display: string;
  artists_json: string;
  album_name: string | null;
  release_year: number | null;
  audio_provider: string;
  external_id: string;
  popularity_rank: number;
}

interface Evidence {
  source: 'deezer' | 'itunes';
  year: number;
  date: string;
  album: string;
  trackTitle: string;
  trackArtist: string;
  durationDiffSec: number | null;
}

interface SongResult {
  id: number;
  title: string;
  artist: string;
  album: string | null;
  popularity_rank: number;
  currentYear: number | null;
  ourDurationSec: number | null;
  deezerMatches: number;
  itunesMatches: number;
  earliest: Evidence | null;
  impossible: boolean;
}

function isImpossible(s: SongRow): boolean {
  const a = stripDiacritics(s.artist_display);
  if (s.release_year === null) return true;
  if (a.includes('denisa') && !a.includes('tanigoi') && s.release_year > 2017) return true;
  if (a.includes('petrica cercel') && s.release_year > 2021) return true;
  return false;
}

function ourArtists(s: SongRow): string[] {
  let list: string[] = [];
  try {
    const parsed = JSON.parse(s.artists_json || '[]');
    if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === 'string');
  } catch {}
  if (list.length === 0) list = [s.artist_display];
  const out = new Set<string>();
  for (const a of list) for (const p of splitArtistCredit(a)) out.add(p);
  return [...out];
}

async function checkDeezer(s: SongRow, result: SongResult): Promise<void> {
  const target = normTitle(s.title);
  const targetRaw = normTitle(s.raw_title || s.title);
  if (!target) return;
  const artists = ourArtists(s);
  const mainArtist = (() => {
    try {
      const p = JSON.parse(s.artists_json || '[]');
      if (Array.isArray(p) && typeof p[0] === 'string') return p[0];
    } catch {}
    return s.artist_display.split(/\s*(?:&|,|feat\.?)\s*/i)[0];
  })();

  const queries = [
    `artist:"${mainArtist}" track:"${s.title}"`,
    `${mainArtist} ${s.title}`,
  ];

  const seen = new Map<number, DeezerSearchTrack>();
  for (const q of queries) {
    const data = await deezerGet<{ data?: DeezerSearchTrack[] }>(
      `https://api.deezer.com/search?limit=50&q=${encodeURIComponent(q)}`
    );
    for (const t of data?.data ?? []) seen.set(t.id, t);
    if (seen.size >= 5) break;
  }

  // Our own duration
  if (s.audio_provider === 'deezer') {
    const own = seen.get(Number(s.external_id));
    if (own) {
      result.ourDurationSec = own.duration;
    } else {
      const ownData = await deezerGet<{ duration?: number }>(
        `https://api.deezer.com/track/${encodeURIComponent(s.external_id)}`
      );
      if (ownData?.duration) result.ourDurationSec = ownData.duration;
    }
  }

  for (const t of seen.values()) {
    const fullTitle = t.title || '';
    if (VERSION_EXCLUDE_RE.test(fullTitle) || VERSION_EXCLUDE_RE.test(t.album?.title || '')) continue;
    const nt = normTitle(t.title_short || t.title);
    if (nt !== target && nt !== targetRaw) continue;
    if (!artistMatches(t.artist?.name || '', artists)) continue;

    let durationDiff: number | null = null;
    if (result.ourDurationSec && t.duration) {
      durationDiff = Math.abs(result.ourDurationSec - t.duration);
      if (durationDiff > DURATION_TOL_SEC) continue;
    }

    result.deezerMatches++;
    const alb = await deezerAlbumDate(t.album.id);
    const y = validYear(alb.date);
    if (!y || !alb.date) continue;
    if (!result.earliest || alb.date < result.earliest.date) {
      result.earliest = {
        source: 'deezer',
        year: y,
        date: alb.date,
        album: alb.title || t.album.title,
        trackTitle: t.title,
        trackArtist: t.artist.name,
        durationDiffSec: durationDiff,
      };
    }
  }
}

async function checkItunes(s: SongRow, result: SongResult): Promise<void> {
  const target = normTitle(s.title);
  if (!target) return;
  const artists = ourArtists(s);
  const mainArtist = s.artist_display.split(/\s*(?:&|,|feat\.?)\s*/i)[0];
  const results = await itunesSearch(`${mainArtist} ${s.title}`);

  for (const r of results) {
    if (VERSION_EXCLUDE_RE.test(r.trackName) || VERSION_EXCLUDE_RE.test(r.collectionName || '')) continue;
    if (normTitle(r.trackName) !== target) continue;
    if (!artistMatches(r.artistName || '', artists)) continue;
    let durationDiff: number | null = null;
    if (result.ourDurationSec && r.trackTimeMillis) {
      durationDiff = Math.abs(result.ourDurationSec - r.trackTimeMillis / 1000);
      if (durationDiff > DURATION_TOL_SEC) continue;
    }
    result.itunesMatches++;
    const y = validYear(r.releaseDate);
    if (!y) continue;
    const date = r.releaseDate.slice(0, 10);
    if (!result.earliest || date < result.earliest.date) {
      result.earliest = {
        source: 'itunes',
        year: y,
        date,
        album: r.collectionName,
        trackTitle: r.trackName,
        trackArtist: r.artistName,
        durationDiffSec: durationDiff,
      };
    }
  }
}

function writeOutput(results: SongResult[], aiMap: Map<number, number>, done: boolean) {
  const proposals = results
    .filter((r) => r.earliest && (r.currentYear === null || r.earliest.year <= r.currentYear - 2))
    .map((r) => ({
      id: r.id,
      title: r.title,
      artist: r.artist,
      album: r.album,
      popularity_rank: r.popularity_rank,
      currentYear: r.currentYear,
      evidenceYear: r.earliest!.year,
      evidence: r.earliest,
      durationVerified: r.earliest!.durationDiffSec !== null,
      aiSuggestedYear: aiMap.get(r.id) ?? null,
    }))
    .sort((a, b) => b.popularity_rank - a.popularity_rank);

  const impossibleNoEvidence = results
    .filter((r) => r.impossible && !(r.earliest && (r.currentYear === null || r.earliest.year <= r.currentYear - 2)))
    .map((r) => ({ id: r.id, title: r.title, artist: r.artist, currentYear: r.currentYear, earliest: r.earliest }));

  const aiChecked = [...aiMap.keys()].filter((id) => results.some((r) => r.id === id));
  const aiConfirmed = proposals.filter(
    (p) => p.aiSuggestedYear !== null && Math.abs(p.aiSuggestedYear - p.evidenceYear) <= 1
  ).length;

  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        complete: done,
        checkedSongs: results.length,
        proposalsCount: proposals.length,
        durationVerifiedCount: proposals.filter((p) => p.durationVerified).length,
        aiProposalsChecked: aiChecked.length,
        aiProposalsConfirmedByEvidence: aiConfirmed,
        proposals,
        impossibleNoEvidence,
      },
      null,
      2
    )
  );
}

async function main() {
  const db = new Database(DB_PATH, { readonly: true });
  const songs = db
    .prepare(
      `SELECT id, title, raw_title, artist_display, artists_json, album_name, release_year,
              audio_provider, external_id, popularity_rank
       FROM songs WHERE is_active = 1
       ORDER BY popularity_rank DESC`
    )
    .all() as SongRow[];
  db.close();

  const aiMap = new Map<number, number>();
  if (fs.existsSync(AI_REPORT_PATH)) {
    const ai = JSON.parse(fs.readFileSync(AI_REPORT_PATH, 'utf8')) as {
      corrections: Array<{ id: number; correctedYear: number }>;
    };
    for (const c of ai.corrections) aiMap.set(c.id, c.correctedYear);
  }

  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyIds = onlyArg ? new Set(onlyArg.slice(7).split(',').map(Number)) : null;
  const scope = onlyIds
    ? songs.filter((s) => onlyIds.has(s.id))
    : songs.filter(
        (s) => s.release_year === null || s.release_year >= MIN_YEAR || isImpossible(s) || aiMap.has(s.id)
      );
  console.log(`🔎 Evidence check: ${scope.length} of ${songs.length} active songs (year >= ${MIN_YEAR}, NULL, impossible, or AI-flagged)`);

  const results: SongResult[] = [];
  const itunesQueue: Array<{ s: SongRow; r: SongResult }> = [];
  let idx = 0;
  let done = 0;

  async function deezerWorker() {
    while (true) {
      const i = idx++;
      if (i >= scope.length) break;
      const s = scope[i];
      const r: SongResult = {
        id: s.id,
        title: s.title,
        artist: s.artist_display,
        album: s.album_name,
        popularity_rank: s.popularity_rank,
        currentYear: s.release_year,
        ourDurationSec: null,
        deezerMatches: 0,
        itunesMatches: 0,
        earliest: null,
        impossible: isImpossible(s),
      };
      try {
        await checkDeezer(s, r);
      } catch (err) {
        console.warn(`  ⚠️ Deezer check failed for ${s.id}: ${(err as Error).message}`);
      }
      results.push(r);

      const deezerFoundOlder =
        r.earliest && (r.currentYear === null || r.earliest.year <= r.currentYear - 2);
      if (
        !deezerFoundOlder &&
        (s.audio_provider === 'itunes' || r.deezerMatches === 0 || r.impossible || aiMap.has(s.id))
      ) {
        itunesQueue.push({ s, r });
      }

      done++;
      if (done % 200 === 0) {
        writeOutput(results, aiMap, false);
        console.log(`  ✓ Deezer: ${done}/${scope.length} | iTunes queue: ${itunesQueue.length} | albums cached: ${albumDateCache.size}`);
      }
    }
  }

  let itunesProcessed = 0;
  let deezerFinished = false;
  async function itunesWorker() {
    // Priority: impossible years, AI-flagged, then by popularity (queue already roughly popularity-sorted)
    while (true) {
      if (itunesProcessed >= ITUNES_CAP) break;
      if (itunesQueue.length === 0) {
        if (deezerFinished) break;
        await sleep(1000);
        continue;
      }
      let pick = itunesQueue.findIndex((q) => q.r.impossible || aiMap.has(q.s.id));
      if (pick < 0) pick = 0;
      const { s, r } = itunesQueue.splice(pick, 1)[0];
      try {
        await checkItunes(s, r);
      } catch {}
      itunesProcessed++;
      if (itunesProcessed % 50 === 0) {
        writeOutput(results, aiMap, false);
        console.log(`  ✓ iTunes: ${itunesProcessed} processed (cap ${ITUNES_CAP}), queue left: ${itunesQueue.length}`);
      }
    }
  }

  const itunesPromise = itunesWorker();
  await Promise.all(Array.from({ length: 4 }, () => deezerWorker()));
  deezerFinished = true;
  console.log(`✅ Deezer pass done (${results.length} songs). Finishing iTunes queue (${itunesQueue.length} left, cap ${ITUNES_CAP})...`);
  await itunesPromise;

  writeOutput(results, aiMap, true);
  const out = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
  console.log(`\n✅ Report: ${OUT_PATH}`);
  console.log(`   Checked: ${out.checkedSongs} | Proposals (evidence >= 2y older): ${out.proposalsCount} (duration-verified: ${out.durationVerifiedCount})`);
  console.log(`   AI proposals checked: ${out.aiProposalsChecked} | confirmed by evidence (±1y): ${out.aiProposalsConfirmedByEvidence}`);
  console.log(`   Impossible years still without evidence: ${out.impossibleNoEvidence.length}`);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
