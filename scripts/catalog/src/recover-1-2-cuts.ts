import 'dotenv/config';
import Database from 'better-sqlite3';
import path from 'node:path';
import { computeTitleSimilarity, normalizeRomanian } from '@regele/shared';

interface StoredLine {
  startSec: number;
  endSec: number;
  text: string;
  section: string;
  isValidLyrics?: boolean;
  hasLeadingAdlib?: boolean;
}

interface RecoveredCut {
  cutIndex: number;
  playFromSec: number;
  cutAtSec: number;
  revealEndSec: number;
  lineStartSec: number;
  lineEndSec: number;
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
  section: string;
}

interface SkippedRow {
  song_id: number;
  provider: string | null;
  used_lrclib: number;
  all_lines_json: string;
  lrclib_lyrics: string | null;
  title: string;
  normalized_title: string;
  artist_display: string;
  artists_json: string;
  audio_provider: string;
  external_id: string;
  fallback_provider: string | null;
  fallback_external_id: string | null;
  itunes_preview_url: string | null;
}

const REMIX_LIVE_RE = /\b(remix|live|instrumental|karaoke|acoustic|acustic|cover|slowed|sped up)\b/i;

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', configured);
  }
  return path.resolve(cwd, configured);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function cleanWords(text: string): string[] {
  return normalizeRomanian(text)
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function wordOverlapRatio(a: string, b: string): number {
  const wa = new Set(cleanWords(a));
  const wb = new Set(cleanWords(b));
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return common / Math.min(wa.size, wb.size);
}

function wordF1Ratio(a: string, b: string): number {
  const wa = new Set(cleanWords(a));
  const wb = new Set(cleanWords(b));
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return (2 * common) / (wa.size + wb.size);
}

function hasSharedNgram(a: string, b: string, n = 3): boolean {
  const wa = cleanWords(a);
  const wb = cleanWords(b);
  if (wa.length < n || wb.length < n) return false;
  const setA = new Set<string>();
  for (let i = 0; i <= wa.length - n; i++) setA.add(wa.slice(i, i + n).join(' '));
  for (let i = 0; i <= wb.length - n; i++) {
    if (setA.has(wb.slice(i, i + n).join(' '))) return true;
  }
  return false;
}

function isMeaningfulVerse(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return false;
  const words = cleanWords(t);
  const alnum = t.replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9]/g, '');
  if (words.length < 2 || words.length > 15) return false;
  if (words.length === 2 && alnum.length < 12) return false;
  if (alnum.length < 11) return false;
  const uniq = new Set(words);
  if (uniq.size <= 1) return false;
  if (uniq.size === 2 && words.length >= 4) {
    const avg = [...uniq].reduce((s, w) => s + w.length, 0) / uniq.size;
    if (avg <= 3.5) return false;
  }
  return true;
}

function getPrimaryArtist(row: SkippedRow): string {
  try {
    const arr = JSON.parse(row.artists_json || '[]');
    if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'string') return arr[0];
  } catch {
    // fallback
  }
  return row.artist_display.split(/[,&]|feat\.?/i)[0].trim();
}

function selectStrict1To3Cuts(rawLines: StoredLine[]): RecoveredCut[] {
  const lines = rawLines
    .filter(
      (l) =>
        l &&
        typeof l.startSec === 'number' &&
        typeof l.endSec === 'number' &&
        typeof l.text === 'string' &&
        l.endSec > l.startSec + 0.25
    )
    .map((l) => ({
      ...l,
      text: l.text.trim().replace(/\s+/g, ' ').replace(/[,;]+$/g, '').trim(),
      section: (l.section || 'filler').toLowerCase(),
      isValidLyrics: l.isValidLyrics !== false,
      hasLeadingAdlib: Boolean(l.hasLeadingAdlib),
    }));

  const realLines = lines.filter(
    (l) => (l.section === 'chorus' || l.section === 'verse') && l.isValidLyrics && isMeaningfulVerse(l.text)
  );
  if (realLines.length < 3) return [];

  const firstRealSec = realLines[0].startSec;
  const playFromSec = firstRealSec > 3.5 ? round1(Math.max(0, firstRealSec - 1.5)) : 0;

  const candidates: Array<RecoveredCut & { _quality: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const curr = lines[i];
    if (curr.section !== 'chorus' && curr.section !== 'verse') continue;
    if (!curr.isValidLyrics || !isMeaningfulVerse(curr.text)) continue;
    if (curr.endSec > 28.8 || curr.endSec - curr.startSec < 1.05) continue;

    const prevReals = lines
      .slice(0, i)
      .filter((l) => (l.section === 'chorus' || l.section === 'verse') && l.isValidLyrics && isMeaningfulVerse(l.text));
    if (prevReals.length < 2) continue;

    const prevAny = lines[i - 1];
    const prevReal = prevReals[prevReals.length - 1];
    const gapAny = curr.startSec - prevAny.endSec;
    if (gapAny > 2.8) continue;
    if (curr.startSec - prevReal.endSec > 4.2) continue;

    // Extra safety if leading ad-lib overlaps tightly
    if (curr.hasLeadingAdlib && gapAny < 0.15) continue;

    // Compute clean cut point right before curr.startSec (which is already vocal-RMS refined!)
    let cutAtSec: number;
    if (gapAny >= 0.35) {
      cutAtSec = curr.startSec - 0.16;
    } else if (gapAny >= 0.12) {
      cutAtSec = Math.min(curr.startSec - 0.10, (prevAny.endSec + curr.startSec) / 2);
    } else {
      cutAtSec = Math.max(prevAny.startSec + 0.8, curr.startSec - 0.10);
    }
    cutAtSec = round2(Math.min(curr.startSec - 0.08, Math.max(playFromSec + 1.0, cutAtSec)));

    // Same exact user timing bounds: >= 7.5s listening, >= 6.5s real verses, <= 24.0s
    if (cutAtSec - playFromSec < 7.5) continue;
    if (cutAtSec - firstRealSec < 6.5) continue;
    if (cutAtSec > 24.0) continue;

    // Same exact strict zero-repetition rule
    const isRepeated = lines
      .slice(0, i)
      .some(
        (earlier) =>
          wordOverlapRatio(earlier.text, curr.text) >= 0.60 ||
          wordF1Ratio(earlier.text, curr.text) >= 0.55 ||
          hasSharedNgram(earlier.text, curr.text, 3)
      );
    if (isRepeated) continue;

    const nextAny = i + 1 < lines.length ? lines[i + 1] : null;
    const nextRealObj = lines
      .slice(i + 1)
      .find((nxt) => (nxt.section === 'chorus' || nxt.section === 'verse') && nxt.isValidLyrics);
    const nextLine = nextRealObj ? nextRealObj.text : null;

    let revCap = Math.min(29.7, curr.endSec + 0.45);
    if (nextAny && nextAny.startSec > curr.endSec + 0.12) {
      revCap = Math.min(revCap, nextAny.startSec - 0.08);
    }
    const revealEndSec = round2(Math.max(curr.endSec + 0.15, Math.min(29.7, revCap)));

    let promptLine = prevReal.text;
    if (
      prevAny !== prevReal &&
      (prevAny.section === 'chorus' || prevAny.section === 'verse') &&
      prevAny.isValidLyrics
    ) {
      promptLine = `${prevReal.text} ${prevAny.text}`;
    }

    const quality =
      (curr.section === 'chorus' ? 1.0 : 0.6) +
      (curr.hasLeadingAdlib ? 0.0 : 0.6) +
      Math.min(0.6, Math.max(0, gapAny));

    candidates.push({
      cutIndex: 0,
      playFromSec,
      cutAtSec,
      revealEndSec,
      lineStartSec: round2(curr.startSec),
      lineEndSec: round2(curr.endSec),
      promptLine,
      missingLine: curr.text,
      nextLine,
      section: curr.section,
      _quality: quality,
    });
  }

  // Deduplicate candidates against each other
  const distinct: Array<RecoveredCut & { _quality: number }> = [];
  for (const c of candidates) {
    const dup = distinct.some(
      (d) =>
        Math.abs(d.cutAtSec - c.cutAtSec) < 1.8 ||
        wordOverlapRatio(d.missingLine, c.missingLine) >= 0.48 ||
        hasSharedNgram(d.missingLine, c.missingLine, 3)
    );
    if (!dup) distinct.push(c);
  }

  if (distinct.length === 0) return [];

  let chosen = distinct;
  if (distinct.length > 3) {
    let bestCombo = distinct.slice(0, 3);
    let bestScore = -1e9;
    const m = distinct.length;
    for (let a = 0; a < m; a++) {
      for (let b = a + 1; b < m; b++) {
        for (let c = b + 1; c < m; c++) {
          const trio = [distinct[a], distinct[b], distinct[c]];
          const spread = (trio[2].cutAtSec - trio[0].cutAtSec) / 15.0;
          const minGap = Math.min(trio[1].cutAtSec - trio[0].cutAtSec, trio[2].cutAtSec - trio[1].cutAtSec);
          const score = trio.reduce((s, x) => s + x._quality, 0) + spread * 1.5 + Math.min(minGap, 4.0) * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestCombo = trio;
          }
        }
      }
    }
    chosen = bestCombo;
  }

  return chosen.map(({ _quality, ...rest }, idx) => ({ ...rest, cutIndex: idx }));
}

async function safeFetchJson<T>(url: string, retries = 3): Promise<T | null> {
  for (let a = 0; a < retries; a++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'RegeleManelelor/1.0 (https://regelemanelelor.ro)' },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (a + 1)));
        continue;
      }
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return null;
}

async function fetchLrclibLyrics(row: SkippedRow): Promise<string | null> {
  const primary = getPrimaryArtist(row);
  const cleanTitle = row.title.replace(/\s*\([^)]*\)/g, '').trim();
  const urls = [
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(row.title)}&artist_name=${encodeURIComponent(primary)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${primary}`)}`,
  ];
  const targetTitle = normalizeRomanian(cleanTitle);
  const targetArtist = normalizeRomanian(primary);

  for (const url of urls) {
    const items = await safeFetchJson<Array<{ trackName?: string; artistName?: string; plainLyrics?: string }>>(url);
    await new Promise((r) => setTimeout(r, 220));
    if (!Array.isArray(items)) continue;
    let best: { lyrics: string; score: number } | null = null;
    for (const it of items) {
      const plain = (it.plainLyrics || '').trim();
      if (plain.length < 60) continue;
      const tSim = Math.max(
        computeTitleSimilarity(normalizeRomanian(it.trackName || ''), targetTitle),
        computeTitleSimilarity(normalizeRomanian(it.trackName || ''), normalizeRomanian(row.title))
      );
      if (tSim < 0.72) continue;
      const candArtist = normalizeRomanian(it.artistName || '');
      const aOk =
        candArtist.includes(targetArtist) ||
        targetArtist.includes(candArtist) ||
        wordOverlapRatio(candArtist, row.artist_display) >= 0.5;
      if (!aOk) continue;
      if (!best || tSim > best.score) best = { lyrics: plain, score: tSim };
    }
    if (best) return best.lyrics;
  }
  return null;
}

async function resolveItunesUrl(row: SkippedRow): Promise<{ previewUrl: string; trackId: string | null } | null> {
  if (row.itunes_preview_url) {
    const tid =
      row.audio_provider === 'itunes'
        ? row.external_id
        : row.fallback_provider === 'itunes'
          ? row.fallback_external_id
          : null;
    return { previewUrl: row.itunes_preview_url, trackId: tid };
  }

  const primary = getPrimaryArtist(row);
  const q = encodeURIComponent(`${row.title} ${primary}`);
  const data = await safeFetchJson<{
    results?: Array<{ trackId?: number; trackName?: string; artistName?: string; previewUrl?: string }>;
  }>(`https://itunes.apple.com/search?term=${q}&country=ro&media=music&entity=song&limit=6`);
  await new Promise((r) => setTimeout(r, 150));

  if (!data?.results?.length) return null;
  const targetNormTitle = normalizeRomanian(row.title);
  const targetNormArtist = normalizeRomanian(primary);
  const targetSpecial = REMIX_LIVE_RE.test(row.title);

  let best: { previewUrl: string; trackId: string | null; score: number } | null = null;
  for (const r of data.results) {
    if (!r.previewUrl || !r.trackName) continue;
    if (!targetSpecial && REMIX_LIVE_RE.test(r.trackName)) continue;
    const cleaned = r.trackName.replace(/\s*\((?:feat\.?|ft\.?|cu)[^)]*\)/gi, '').trim();
    const tSim = Math.max(
      computeTitleSimilarity(normalizeRomanian(r.trackName), targetNormTitle),
      computeTitleSimilarity(normalizeRomanian(cleaned), targetNormTitle)
    );
    if (tSim < 0.72) continue;
    const candArtist = normalizeRomanian(r.artistName || '');
    const aOk =
      candArtist.includes(targetNormArtist) ||
      targetNormArtist.includes(candArtist) ||
      wordOverlapRatio(candArtist, row.artist_display) >= 0.5;
    if (!aOk) continue;
    if (!best || tSim > best.score) {
      best = { previewUrl: r.previewUrl, trackId: r.trackId ? String(r.trackId) : null, score: tSim };
    }
  }
  return best ? { previewUrl: best.previewUrl, trackId: best.trackId } : null;
}

async function main() {
  const db = new Database(resolveDbPath());
  db.pragma('journal_mode = WAL');

  const alreadyOkNorms = new Set(
    (
      db
        .prepare(
          `SELECT s.normalized_title FROM songs s
           JOIN lyric_extraction_log l ON l.song_id = s.id
           WHERE l.status = 'ok'`
        )
        .all() as Array<{ normalized_title: string }>
    ).map((r) => r.normalized_title)
  );

  const skippedRows = db
    .prepare(
      `SELECT l.song_id, l.provider, l.used_lrclib, l.all_lines_json, l.lrclib_lyrics,
              s.title, s.normalized_title, s.artist_display, s.artists_json,
              s.audio_provider, s.external_id, s.fallback_provider, s.fallback_external_id,
              s.itunes_preview_url
       FROM lyric_extraction_log l
       JOIN songs s ON s.id = l.song_id
       WHERE l.status = 'skipped_insufficient_cuts'
         AND l.used_lrclib = 1
         AND l.all_lines_json IS NOT NULL
         AND s.is_active = 1
       ORDER BY s.popularity_rank DESC, s.id ASC`
    )
    .all() as SkippedRow[];

  console.log(`🔍 Analizez ${skippedRows.length} piese LRCLIB respinse anterior doar pentru că aveau <3 cut-uri...`);

  const recoverable: Array<{ row: SkippedRow; cuts: RecoveredCut[] }> = [];
  for (const row of skippedRows) {
    if (alreadyOkNorms.has(row.normalized_title)) continue;
    let lines: StoredLine[] = [];
    try {
      lines = JSON.parse(row.all_lines_json);
    } catch {
      continue;
    }
    const cuts = selectStrict1To3Cuts(lines);
    if (cuts.length >= 1) {
      alreadyOkNorms.add(row.normalized_title);
      recoverable.push({ row, cuts });
    }
  }

  const c1 = recoverable.filter((r) => r.cuts.length === 1).length;
  const c2 = recoverable.filter((r) => r.cuts.length === 2).length;
  const c3 = recoverable.filter((r) => r.cuts.length === 3).length;
  console.log(`✨ Găsite ${recoverable.length} piese recuperabile (1 cut: ${c1} | 2 cut-uri: ${c2} | 3 cut-uri: ${c3})`);

  let saved = 0;
  let skippedNoLrc = 0;
  let skippedNoItunes = 0;
  let fetchedLrc = 0;
  let fetchedItunes = 0;

  const updLog = db.prepare(`
    UPDATE lyric_extraction_log
    SET status = 'ok', provider = ?, itunes_preview_url = ?, itunes_track_id = ?,
        cuts_count = ?, reason = 'recovered_1_2_cuts', lrclib_lyrics = ?,
        lyrics_source = 'none', lyrics_verified = 0, updated_at = ?
    WHERE song_id = ?
  `);
  const delCuts = db.prepare('DELETE FROM song_lyric_cuts WHERE song_id = ?');
  const insCut = db.prepare(`
    INSERT INTO song_lyric_cuts
      (song_id, cut_index, provider, itunes_preview_url, itunes_track_id,
       play_from_sec, cut_at_sec, reveal_end_sec, line_start_sec, line_end_sec,
       prompt_line, missing_line, next_line, section, used_lrclib, lyrics_source, lyrics_verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'none', 0)
  `);

  for (let i = 0; i < recoverable.length; i++) {
    const { row, cuts } = recoverable[i];
    const provider = row.provider === 'itunes' ? 'itunes' : 'deezer';

    // Ensure LRCLIB lyrics are cached for final refinement
    let lrclibLyrics = row.lrclib_lyrics && row.lrclib_lyrics.trim().length >= 50 ? row.lrclib_lyrics : null;
    if (!lrclibLyrics) {
      lrclibLyrics = await fetchLrclibLyrics(row);
      if (lrclibLyrics) fetchedLrc++;
    }
    if (!lrclibLyrics) {
      skippedNoLrc++;
      continue;
    }

    // Ensure iTunes preview URL is stored if provider is iTunes
    let itunesUrl: string | null = row.itunes_preview_url;
    let itunesTrackId: string | null = null;
    if (provider === 'itunes') {
      const resolved = await resolveItunesUrl(row);
      if (!resolved) {
        skippedNoItunes++;
        continue;
      }
      itunesUrl = resolved.previewUrl;
      itunesTrackId = resolved.trackId;
      if (!row.itunes_preview_url) fetchedItunes++;
    } else {
      // Ensure Deezer ID actually exists on this song
      const hasDeezer =
        row.audio_provider === 'deezer' || (row.fallback_provider === 'deezer' && Boolean(row.fallback_external_id));
      if (!hasDeezer) continue;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      updLog.run(provider, itunesUrl, itunesTrackId, cuts.length, lrclibLyrics, now, row.song_id);
      delCuts.run(row.song_id);
      for (const c of cuts) {
        insCut.run(
          row.song_id,
          c.cutIndex,
          provider,
          itunesUrl,
          itunesTrackId,
          c.playFromSec,
          c.cutAtSec,
          c.revealEndSec,
          c.lineStartSec,
          c.lineEndSec,
          c.promptLine,
          c.missingLine,
          c.nextLine,
          c.section
        );
      }
    })();
    saved++;

    if ((i + 1) % 50 === 0) {
      console.log(`  Progres recuperare: ${i + 1}/${recoverable.length} (salvate: ${saved})`);
    }
  }

  const totalOk = (db.prepare("SELECT COUNT(*) as c FROM lyric_extraction_log WHERE status = 'ok'").get() as { c: number }).c;
  const totalCuts = (db.prepare('SELECT COUNT(*) as c FROM song_lyric_cuts').get() as { c: number }).c;
  console.log(
    `\n✅ RECUPERARE COMPLETĂ:\n` +
      `   Salvate noi (1–3 cut-uri): +${saved} (LRCLIB re-fetch: ${fetchedLrc}, iTunes re-fetch: ${fetchedItunes})\n` +
      `   Sărite (fără LRCLIB: ${skippedNoLrc}, fără iTunes URL: ${skippedNoItunes})\n` +
      `   TOTAL în DB înainte de rafinare: ${totalOk} piese OK (${totalCuts} cut-uri)`
  );
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
