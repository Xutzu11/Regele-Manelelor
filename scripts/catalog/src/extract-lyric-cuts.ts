import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { computeTitleSimilarity, normalizeRomanian } from '@regele/shared';
import { getArtistWeight } from '../../../apps/server/src/db/artistWeights.js';

export interface RawLyricLine {
  startSec: number;
  endSec: number;
  text: string;
  isFiller?: boolean;
}

export interface ExtractedCut {
  cutIndex: number;
  playFromSec: number;
  cutAtSec: number;
  revealEndSec: number;
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
  lineStartSec: number;
  lineEndSec: number;
}

export interface ExtractedSongResult {
  songId: number;
  title: string;
  artistDisplay: string;
  releaseYear: number | null;
  coverUrl: string | null;
  popularityRank: number;
  effectiveScore: number;
  provider: 'deezer' | 'itunes';
  deezerExternalId: string | null;
  itunesPreviewUrl: string | null;
  itunesTrackId: string | null;
  usedLrclib: boolean;
  lrcSnapped: boolean;
  lrcOffsetSec: number | null;
  firstVocalSec: number;
  allLines: RawLyricLine[];
  cuts: ExtractedCut[];
}

interface SongRow {
  id: number;
  title: string;
  normalized_title: string;
  artist_display: string;
  artists_json: string;
  release_year: number | null;
  popularity_rank: number;
  audio_provider: string;
  external_id: string;
  fallback_provider: string | null;
  fallback_external_id: string | null;
  itunes_preview_url: string | null;
  cover_url: string | null;
}

interface ResolvedPreview {
  provider: 'deezer' | 'itunes';
  previewUrl: string;
  mimeType: 'audio/mp3' | 'audio/mp4';
  bytes: Buffer;
  itunesTrackId: string | null;
}

interface LrcTimedLine {
  sec: number;
  text: string;
}

interface LrclibMatch {
  plainLyrics: string;
  syncedLines: LrcTimedLine[] | null;
}

const DEFAULT_AUDIO_MODEL = 'gemini-3.1-flash-lite-preview';
const DEEZER_MIN_BYTES = 340_000; // ~21s+ at 128kbps
const ITUNES_MIN_BYTES = 200_000;
const MIN_GAP_BETWEEN_GEMINI_CALLS_MS = 4_200; // <= ~14 RPM to stay cleanly inside free-tier RPM

let lastGeminiCallAt = 0;

class DailyQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DailyQuotaError';
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseArtists(json: string, fallback: string): string[] {
  try {
    const arr = JSON.parse(json);
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    // fallback below
  }
  return [fallback];
}

function getPrimaryArtist(song: SongRow): string {
  const list = parseArtists(song.artists_json, song.artist_display);
  return list[0] || song.artist_display.split(/[,&]|feat\.?/i)[0].trim();
}

function cleanWords(text: string): string[] {
  return normalizeRomanian(text)
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function wordF1Ratio(a: string, b: string): number {
  const wa = new Set(cleanWords(a));
  const wb = new Set(cleanWords(b));
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  for (const w of wa) {
    if (wb.has(w)) common++;
  }
  return (2 * common) / (wa.size + wb.size);
}

function wordOverlapRatio(a: string, b: string): number {
  const wa = new Set(cleanWords(a));
  const wb = new Set(cleanWords(b));
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  for (const w of wa) {
    if (wb.has(w)) common++;
  }
  return common / Math.min(wa.size, wb.size);
}

function isMeaningfulLine(line: RawLyricLine): boolean {
  if (line.isFiller) return false;
  const text = (line.text || '').trim();
  if (!text) return false;
  const words = cleanWords(text);
  if (words.length < 3 || words.length > 16) return false;
  const nonSpace = text.replace(/[^a-zA-ZăâîșțĂÂÎȘȚ0-9]/g, '');
  if (nonSpace.length < 11) return false;
  const uniqueWords = new Set(words);
  if (uniqueWords.size <= 1) return false;
  if (uniqueWords.size === 2 && words.length >= 4) {
    const avgLen = [...uniqueWords].reduce((s, w) => s + w.length, 0) / uniqueWords.size;
    if (avgLen <= 3.5) return false;
  }
  return true;
}

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', configured);
  }
  return path.resolve(cwd, configured);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12_000): Promise<T | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchBufferWithTimeout(url: string, timeoutMs = 15_000): Promise<Buffer | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function parseSyncedLrc(syncedLyrics: string): LrcTimedLine[] {
  const result: LrcTimedLine[] = [];
  for (const raw of syncedLyrics.split('\n')) {
    const m = /^\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]\s*(.*)$/.exec(raw.trim());
    if (!m) continue;
    const sec = Number(m[1]) * 60 + Number(m[2]);
    const text = m[3].trim();
    if (!text) continue;
    result.push({ sec: round2(sec), text });
  }
  return result;
}

async function fetchLrclibLyrics(song: SongRow): Promise<LrclibMatch | null> {
  const primaryArtist = getPrimaryArtist(song);
  const queries = [
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(song.title)}&artist_name=${encodeURIComponent(primaryArtist)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(`${song.title} ${primaryArtist}`)}`,
  ];

  const targetNormTitle = normalizeRomanian(song.title);
  const targetNormArtist = normalizeRomanian(primaryArtist);

  for (const url of queries) {
    const items = await fetchJsonWithTimeout<
      Array<{
        trackName?: string;
        artistName?: string;
        plainLyrics?: string | null;
        syncedLyrics?: string | null;
      }>
    >(url, 8_000);
    if (!Array.isArray(items) || items.length === 0) continue;

    let best: { match: LrclibMatch; score: number } | null = null;
    for (const item of items) {
      if (!item.plainLyrics || item.plainLyrics.trim().length < 60) continue;
      const tSim = computeTitleSimilarity(
        normalizeRomanian(item.trackName || ''),
        targetNormTitle
      );
      if (tSim < 0.72) continue;

      const candArtist = normalizeRomanian(item.artistName || '');
      const artistMatches =
        candArtist.includes(targetNormArtist) ||
        targetNormArtist.includes(candArtist) ||
        wordOverlapRatio(candArtist, normalizeRomanian(song.artist_display)) >= 0.5;
      if (!artistMatches) continue;

      const syncedLines = item.syncedLyrics ? parseSyncedLrc(item.syncedLyrics) : null;
      const hasSynced = Boolean(syncedLines && syncedLines.length >= 6);
      const score = tSim + (hasSynced ? 0.25 : 0);
      if (!best || score > best.score) {
        best = {
          score,
          match: {
            plainLyrics: item.plainLyrics.trim(),
            syncedLines: hasSynced ? syncedLines : null,
          },
        };
      }
    }
    if (best) return best.match;
  }
  return null;
}

/**
 * When LRCLIB has studio synced LRC timestamps, finds the exact preview start offset
 * (e.g., 36.00s into the full track) and snaps every matched line's startSec to ±0.05s accuracy!
 */
function snapLinesWithSyncedLrc(
  geminiLines: RawLyricLine[],
  lrcLines: LrcTimedLine[]
): { lines: RawLyricLine[]; snapped: boolean; offsetSec: number | null } {
  if (geminiLines.length < 3 || lrcLines.length < 4) {
    return { lines: geminiLines, snapped: false, offsetSec: null };
  }

  // Generate candidate preview start offsets by matching each Gemini line to similar LRC lines
  const candidateOffsets: number[] = [];
  for (const g of geminiLines) {
    if (g.isFiller) continue;
    for (const l of lrcLines) {
      if (wordOverlapRatio(g.text, l.text) >= 0.7) {
        const off = l.sec - g.startSec;
        if (off >= -1.5 && off <= 300) {
          candidateOffsets.push(off);
        }
      }
    }
  }
  if (candidateOffsets.length < 3) {
    return { lines: geminiLines, snapped: false, offsetSec: null };
  }

  // Find the tightest cluster of offsets within ±1.0s
  let bestCluster: number[] = [];
  for (const center of candidateOffsets) {
    const cluster = candidateOffsets.filter((o) => Math.abs(o - center) <= 1.0);
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }
  if (bestCluster.length < 3) {
    return { lines: geminiLines, snapped: false, offsetSec: null };
  }

  bestCluster.sort((a, b) => a - b);
  const medianOffset = round2(bestCluster[Math.floor(bestCluster.length / 2)]);

  // Verify how many distinct Gemini lines cleanly match unique LRC lines at medianOffset
  let matchedCount = 0;
  const usedLrcIndices = new Set<number>();
  const snappedLines: RawLyricLine[] = geminiLines.map((g, idx) => {
    let bestLrc: { idx: number; line: LrcTimedLine; diff: number; sim: number } | null = null;
    for (let li = 0; li < lrcLines.length; li++) {
      if (usedLrcIndices.has(li)) continue;
      const l = lrcLines[li];
      const expectedStart = l.sec - medianOffset;
      const diff = Math.abs(expectedStart - g.startSec);
      if (diff > 1.2) continue;
      const sim = wordF1Ratio(g.text, l.text);
      if (sim < 0.62) continue;
      if (!bestLrc || sim - diff * 0.1 > bestLrc.sim - bestLrc.diff * 0.1) {
        bestLrc = { idx: li, line: l, diff, sim };
      }
    }
    if (!bestLrc) return g;

    usedLrcIndices.add(bestLrc.idx);
    matchedCount++;
    const snappedStart = round2(Math.max(0, Math.min(29.7, bestLrc.line.sec - medianOffset)));
    const nextLrc = lrcLines[bestLrc.idx + 1];
    const nextExpected = nextLrc ? round2(nextLrc.sec - medianOffset) : null;
    const estDuration = Math.max(1.0, g.endSec - g.startSec);
    let snappedEnd = round2(Math.min(29.9, snappedStart + estDuration));
    if (nextExpected !== null && nextExpected > snappedStart + 0.6) {
      snappedEnd = round2(Math.min(snappedEnd, nextExpected - 0.15));
    }
    // Keep strictly before next Gemini line if needed
    const nextG = geminiLines[idx + 1];
    if (nextG && snappedEnd <= snappedStart + 0.4) {
      snappedEnd = round2(Math.min(29.9, snappedStart + 1.2));
    }

    return {
      ...g,
      startSec: snappedStart,
      endSec: Math.max(round2(snappedStart + 0.5), snappedEnd),
      text: bestLrc.line.text.trim(),
    };
  });

  if (matchedCount < 3) {
    return { lines: geminiLines, snapped: false, offsetSec: null };
  }

  // Ensure monotonic startSec & non-overlapping endSec
  snappedLines.sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < snappedLines.length - 1; i++) {
    if (snappedLines[i].endSec > snappedLines[i + 1].startSec - 0.08) {
      snappedLines[i].endSec = round2(
        Math.max(snappedLines[i].startSec + 0.4, snappedLines[i + 1].startSec - 0.1)
      );
    }
  }

  return { lines: snappedLines, snapped: true, offsetSec: medianOffset };
}

async function resolveDeezerPreview(song: SongRow): Promise<ResolvedPreview | null> {
  const trackId =
    song.audio_provider === 'deezer'
      ? song.external_id
      : song.fallback_provider === 'deezer'
        ? song.fallback_external_id
        : null;
  if (!trackId) return null;

  const data = await fetchJsonWithTimeout<{ preview?: string }>(
    `https://api.deezer.com/track/${encodeURIComponent(trackId)}`,
    10_000
  );
  if (!data?.preview) return null;

  const bytes = await fetchBufferWithTimeout(data.preview, 15_000);
  if (!bytes || bytes.length < DEEZER_MIN_BYTES) return null;

  return {
    provider: 'deezer',
    previewUrl: data.preview,
    mimeType: 'audio/mp3',
    bytes,
    itunesTrackId: null,
  };
}

function isRemixOrLive(str: string): boolean {
  return /\b(remix|live|instrumental|karaoke|acoustic|acustic|cover|slowed|sped up)\b/i.test(str);
}

async function resolveItunesPreview(song: SongRow): Promise<ResolvedPreview | null> {
  if (song.itunes_preview_url) {
    const bytes = await fetchBufferWithTimeout(song.itunes_preview_url, 15_000);
    if (bytes && bytes.length >= ITUNES_MIN_BYTES) {
      return {
        provider: 'itunes',
        previewUrl: song.itunes_preview_url,
        mimeType: 'audio/mp4',
        bytes,
        itunesTrackId:
          song.audio_provider === 'itunes'
            ? song.external_id
            : song.fallback_provider === 'itunes'
              ? song.fallback_external_id
              : null,
      };
    }
  }

  const primaryArtist = getPrimaryArtist(song);
  const term = encodeURIComponent(`${song.title} ${primaryArtist}`);
  const data = await fetchJsonWithTimeout<{
    results?: Array<{
      trackId?: number;
      trackName?: string;
      artistName?: string;
      previewUrl?: string;
    }>;
  }>(`https://itunes.apple.com/search?term=${term}&country=ro&media=music&entity=song&limit=6`, 10_000);

  if (!data?.results?.length) return null;

  const targetNormTitle = normalizeRomanian(song.title);
  const targetNormArtist = normalizeRomanian(primaryArtist);
  const targetIsSpecial = isRemixOrLive(song.title);

  let best: { previewUrl: string; trackId: string | null; score: number } | null = null;
  for (const r of data.results) {
    if (!r.previewUrl || !r.trackName) continue;
    if (!targetIsSpecial && isRemixOrLive(r.trackName)) continue;

    const cleanTrack = r.trackName.replace(/\s*\((feat\.?|ft\.?|cu)[^)]*\)/gi, '').trim();
    const tSim = Math.max(
      computeTitleSimilarity(normalizeRomanian(r.trackName), targetNormTitle),
      computeTitleSimilarity(normalizeRomanian(cleanTrack), targetNormTitle)
    );
    if (tSim < 0.72) continue;

    const candArtist = normalizeRomanian(r.artistName || '');
    const artistOk =
      candArtist.includes(targetNormArtist) ||
      targetNormArtist.includes(candArtist) ||
      wordOverlapRatio(candArtist, normalizeRomanian(song.artist_display)) >= 0.5;
    if (!artistOk) continue;

    if (!best || tSim > best.score) {
      best = {
        previewUrl: r.previewUrl,
        trackId: r.trackId ? String(r.trackId) : null,
        score: tSim,
      };
    }
  }

  if (!best) return null;
  const bytes = await fetchBufferWithTimeout(best.previewUrl, 15_000);
  if (!bytes || bytes.length < ITUNES_MIN_BYTES) return null;

  return {
    provider: 'itunes',
    previewUrl: best.previewUrl,
    mimeType: 'audio/mp4',
    bytes,
    itunesTrackId: best.trackId,
  };
}

interface GeminiTranscriptionResponse {
  audioType?: string;
  confidence?: number;
  firstVocalSec: number;
  hasUsableVocals: boolean;
  lines: RawLyricLine[];
}

function parseRetryDelaySec(errText: string): number | null {
  const m1 = /Please retry in (\d+)h/.exec(errText);
  if (m1) return Number(m1[1]) * 3600;
  const m2 = /Please retry in (\d+)m/.exec(errText);
  if (m2) return Number(m2[1]) * 60;
  const m3 = /"retryDelay":\s*"(\d+)s"/.exec(errText) || /Please retry in (\d+(?:\.\d+)?)s/.exec(errText);
  if (m3) return Math.ceil(Number(m3[1]));
  return null;
}

async function waitForRateLimitSlot() {
  const elapsed = Date.now() - lastGeminiCallAt;
  if (elapsed < MIN_GAP_BETWEEN_GEMINI_CALLS_MS) {
    await new Promise((r) => setTimeout(r, MIN_GAP_BETWEEN_GEMINI_CALLS_MS - elapsed));
  }
  lastGeminiCallAt = Date.now();
}

async function transcribeWithGemini(
  song: SongRow,
  preview: ResolvedPreview,
  lrclib: LrclibMatch | null,
  model: string
): Promise<GeminiTranscriptionResponse | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY lipsește din .env');

  const refBlock = lrclib
    ? `Versurile oficiale de referință ale piesei (folosește EXACT cuvintele și diacriticele românești corecte de aici când se potrivesc cu ce se aude în clip!):\n"""\n${lrclib.plainLyrics.slice(0, 3500)}\n"""`
    : 'Nu avem versuri scrise de referință; transcrie cu maximă acuratețe în limba română (cu diacritice corecte) doar ce se aude clar în clip.';

  const prompt = `Ascultă cu maximă atenție acest preview audio de 30 de secunde al piesei "${song.title}" — ${song.artist_display}.
${refBlock}

Sarcina ta: transcrie FIECARE vers/frază cântată din clipul de 30s, în ordine cronologică, cu timestamp-uri cât mai precise la ZECIME DE SECUNDĂ (float, ex. 1.5, 4.8, 7.8 — NU rotunji la secunde întregi!).

Reguli esențiale:
1. Împarte pe versuri naturale scurte (3–12 cuvinte, ~1.5–4.5 secunde fiecare), la pauze de respirație / rimă — NU lipi două versuri lungi într-unul singur.
2. "startSec" = secunda EXACTĂ când începe PRIMA silabă a versului (mai bine cu 0.05s mai devreme decât mai târziu, ca tăietura să nu dea spoiler).
3. "endSec" = secunda EXACTĂ când se termină ULTIMA silabă a versului.
4. Marchează "isFiller": true pentru: intro-uri vorbite/dedicații ("Pentru toți barosanii...", "Adevărat!", "Una, două, trei!"), exclamații scurte ("Hopa!", "Bine!", "Of!"), sau vocalize fără cuvinte ("Ia-lia-lia", "Na-na-na").
5. FOARTE IMPORTANT — ANTI-HALUCINAȚIE: Dacă în clip se aud DOAR instrumente (acordeon, vioară, clarinet, tobă, sintetizator) sau doar dedicații vorbite fără voce umană care cântă versuri clare (sau vocea intră abia după secunda 22), NU inventa versuri generice de manele! Setează "audioType": "instrumental_only" (sau "spoken_intro_only"), "hasUsableVocals": false, "confidence": 0 și "lines": [].
6. Nu inventa versuri care nu se aud efectiv în cele 30 de secunde (0.0 – 30.0).

Răspunde STRICT JSON valid:
{
  "audioType": "sung_vocals" | "instrumental_only" | "spoken_intro_only" | "mixed_mostly_instrumental",
  "confidence": number,
  "firstVocalSec": number,
  "hasUsableVocals": boolean,
  "lines": [
    { "startSec": number, "endSec": number, "text": string, "isFiller": boolean }
  ]
}`;

  const b64 = preview.bytes.toString('base64');
  for (let attempt = 0; attempt < 3; attempt++) {
    await waitForRateLimitSlot();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { inline_data: { mime_type: preview.mimeType, data: b64 } },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (res.status === 429) {
          const isDaily = /per day|requests_per_day|generate_content_free_tier_requests/i.test(errText);
          const delaySec = parseRetryDelaySec(errText);
          if (isDaily || (delaySec !== null && delaySec > 70)) {
            throw new DailyQuotaError(`Limita zilnică atinsă pentru ${model}: ${errText.slice(0, 220)}`);
          }
          const waitMs = Math.min(65_000, ((delaySec ?? 15) + 2) * 1000);
          console.log(`    ⏳ Rate limit RPM (429), aștept ${Math.round(waitMs / 1000)}s...`);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        console.warn(`  [Gemini HTTP ${res.status}] ${errText.slice(0, 140)}`);
        return null;
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned) as GeminiTranscriptionResponse;
      if (!Array.isArray(parsed.lines)) return null;

      const lines: RawLyricLine[] = parsed.lines
        .filter(
          (l) =>
            l &&
            typeof l.startSec === 'number' &&
            typeof l.endSec === 'number' &&
            typeof l.text === 'string' &&
            Number.isFinite(l.startSec) &&
            Number.isFinite(l.endSec) &&
            l.startSec >= 0 &&
            l.endSec > l.startSec + 0.3 &&
            l.startSec < 29.8
        )
        .map((l) => ({
          startSec: round2(Math.max(0, Math.min(29.8, l.startSec))),
          endSec: round2(Math.max(0, Math.min(30.0, l.endSec))),
          text: l.text.trim().replace(/\s+/g, ' '),
          isFiller: Boolean(l.isFiller),
        }))
        .sort((a, b) => a.startSec - b.startSec);

      const audioType = typeof parsed.audioType === 'string' ? parsed.audioType : 'sung_vocals';
      const confidence =
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? parsed.confidence
          : 0.8;
      const vocalsOk =
        Boolean(parsed.hasUsableVocals) &&
        audioType === 'sung_vocals' &&
        confidence >= (lrclib ? 0.55 : 0.72) &&
        lines.length >= 2;

      return {
        audioType,
        confidence,
        firstVocalSec:
          typeof parsed.firstVocalSec === 'number' && Number.isFinite(parsed.firstVocalSec)
            ? round2(parsed.firstVocalSec)
            : lines[0]?.startSec ?? 30,
        hasUsableVocals: vocalsOk,
        lines,
      };
    } catch (err) {
      if (err instanceof DailyQuotaError) throw err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      console.warn(`  [Gemini err]`, err instanceof Error ? err.message : err);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export function buildCutsFromLines(lines: RawLyricLine[]): ExtractedCut[] {
  const sungLines = lines.filter((l) => !l.isFiller);
  if (sungLines.length < 2) return [];

  const firstSungSec = sungLines[0].startSec;
  // Skip boring dead instrumental intros longer than 4.5s, leaving ~2.2s beat warmup
  const playFromSec = firstSungSec > 4.5 ? round1(Math.max(0, firstSungSec - 2.2)) : 0;

  const candidates: ExtractedCut[] = [];

  for (let i = 1; i < lines.length; i++) {
    const curr = lines[i];
    if (!isMeaningfulLine(curr)) continue;

    // Must finish cleanly inside the 30s preview so Reveal plays the entire missing line
    if (curr.endSec > 29.3) continue;
    if (curr.endSec - curr.startSec < 1.0) continue;

    // Must have at least 1 meaningful sung line before this line
    const prevSungLines = lines.slice(0, i).filter((l) => !l.isFiller);
    if (prevSungLines.length < 1) continue;

    const prev = lines[i - 1];
    // Skip if there's a huge instrumental solo gap (>4.5s) before this line
    const gap = curr.startSec - prev.endSec;
    if (gap > 4.5) continue;

    // Cut right before curr.startSec so on Reveal the singer starts IMMEDIATELY (<=0.25s wait)
    // and never spills into curr's first syllable!
    let cutAtSec: number;
    if (gap >= 0.45) {
      cutAtSec = curr.startSec - 0.22;
    } else if (gap >= 0.1) {
      cutAtSec = (prev.endSec + curr.startSec) / 2;
    } else {
      cutAtSec = Math.max(prev.startSec + 0.8, curr.startSec - 0.14);
    }
    cutAtSec = round2(Math.max(playFromSec + 1, Math.min(curr.startSec - 0.08, cutAtSec)));

    // Ensure enough song vibe & vocal warmup before the cut
    if (cutAtSec - playFromSec < 5.0) continue;
    if (cutAtSec - firstSungSec < 3.0) continue;

    // ZERO SPOILER RULE: skip if this exact verse (or >=75% same words) was already sung earlier!
    const alreadyHeard = lines
      .slice(0, i)
      .some((earlier) => wordOverlapRatio(earlier.text, curr.text) >= 0.75);
    if (alreadyHeard) continue;

    const immediatePrev = prevSungLines[prevSungLines.length - 1];
    let promptLine = immediatePrev.text;
    if (cleanWords(promptLine).length <= 2 && prevSungLines.length >= 2) {
      promptLine = `${prevSungLines[prevSungLines.length - 2].text} / ${promptLine}`;
    }

    const next = lines[i + 1];
    const nextLine = next && !next.isFiller ? next.text : null;

    const naturalTail = next
      ? Math.min(curr.endSec + 1.0, Math.max(curr.endSec + 0.35, next.startSec + 0.15))
      : curr.endSec + 0.9;
    const revealEndSec = round2(Math.min(29.8, Math.max(curr.endSec + 0.35, naturalTail)));

    candidates.push({
      cutIndex: 0,
      playFromSec,
      cutAtSec,
      revealEndSec,
      promptLine,
      missingLine: curr.text,
      nextLine,
      lineStartSec: curr.startSec,
      lineEndSec: curr.endSec,
    });
  }

  const deduped: ExtractedCut[] = [];
  for (const c of candidates) {
    if (deduped.some((d) => wordOverlapRatio(d.missingLine, c.missingLine) >= 0.8)) continue;
    deduped.push(c);
  }

  let selected = deduped;
  if (deduped.length > 5) {
    selected = [];
    for (let k = 0; k < 5; k++) {
      const idx = Math.round((k * (deduped.length - 1)) / 4);
      if (!selected.includes(deduped[idx])) selected.push(deduped[idx]);
    }
  }

  return selected.map((c, idx) => ({ ...c, cutIndex: idx }));
}

async function processSong(
  song: SongRow,
  effectiveScore: number,
  model: string
): Promise<ExtractedSongResult | null> {
  const lrclib = await fetchLrclibLyrics(song);
  const providerOrder: Array<'deezer' | 'itunes'> =
    song.audio_provider === 'itunes' ? ['itunes', 'deezer'] : ['deezer', 'itunes'];

  for (const prov of providerOrder) {
    const preview =
      prov === 'deezer'
        ? await resolveDeezerPreview(song)
        : await resolveItunesPreview(song);
    if (!preview) continue;

    const tx = await transcribeWithGemini(song, preview, lrclib, model);
    if (!tx || !tx.hasUsableVocals) {
      console.log(`    ↳ ${prov}: fără vocal utilizabil (intro/instrumental), încerc fallback...`);
      continue;
    }

    let finalLines = tx.lines;
    let lrcSnapped = false;
    let lrcOffsetSec: number | null = null;
    if (lrclib?.syncedLines) {
      const snapped = snapLinesWithSyncedLrc(tx.lines, lrclib.syncedLines);
      finalLines = snapped.lines;
      lrcSnapped = snapped.snapped;
      lrcOffsetSec = snapped.offsetSec;
    }

    const cuts = buildCutsFromLines(finalLines);
    if (cuts.length === 0) {
      console.log(`    ↳ ${prov}: ${finalLines.length} linii dar 0 cut-uri valide, încerc fallback...`);
      continue;
    }

    return {
      songId: song.id,
      title: song.title,
      artistDisplay: song.artist_display,
      releaseYear: song.release_year,
      coverUrl: song.cover_url,
      popularityRank: song.popularity_rank,
      effectiveScore: Math.round(effectiveScore),
      provider: preview.provider,
      deezerExternalId:
        song.audio_provider === 'deezer'
          ? song.external_id
          : song.fallback_provider === 'deezer'
            ? song.fallback_external_id
            : null,
      itunesPreviewUrl: preview.provider === 'itunes' ? preview.previewUrl : song.itunes_preview_url,
      itunesTrackId: preview.itunesTrackId,
      usedLrclib: Boolean(lrclib),
      lrcSnapped,
      lrcOffsetSec,
      firstVocalSec: finalLines[0]?.startSec ?? tx.firstVocalSec,
      allLines: finalLines,
      cuts,
    };
  }

  return null;
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  let targetSongs = 10;
  let maxScan = 35;
  let outFile = '';
  let model = DEFAULT_AUDIO_MODEL;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--target' && args[i + 1]) targetSongs = Number(args[++i]);
    else if (args[i] === '--max-scan' && args[i + 1]) maxScan = Number(args[++i]);
    else if (args[i] === '--out' && args[i + 1]) outFile = args[++i];
    else if (args[i] === '--model' && args[i + 1]) model = args[++i];
  }
  return { targetSongs, maxScan, outFile, model };
}

function saveOutput(
  outFile: string,
  model: string,
  scanned: number,
  results: ExtractedSongResult[],
  skipped: Array<{ songId: number; title: string; artist: string }>,
  startedAt: number
) {
  if (!outFile) return;
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  const totalCuts = results.reduce((sum, r) => sum + r.cuts.length, 0);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        model,
        stats: { scanned, succeeded: results.length, skipped: skipped.length, totalCuts, elapsedSec },
        skipped,
        songs: results,
      },
      null,
      2
    )
  );
}

async function main() {
  const { targetSongs, maxScan, outFile, model } = parseCliArgs();
  const dbPath = resolveDbPath();
  const db = new Database(dbPath, { readonly: true });

  const rawRows = db
    .prepare(
      `SELECT id, title, normalized_title, artist_display, artists_json, release_year,
              popularity_rank, audio_provider, external_id, fallback_provider,
              fallback_external_id, itunes_preview_url, cover_url
       FROM songs
       WHERE is_active = 1
       ORDER BY popularity_rank DESC, id ASC`
    )
    .all() as SongRow[];

  const weighted = rawRows
    .map((row) => ({
      row,
      score:
        row.popularity_rank *
        getArtistWeight(
          parseArtists(row.artists_json, row.artist_display),
          row.artist_display,
          row.title
        ),
    }))
    .sort((a, b) => b.score - a.score || b.row.popularity_rank - a.row.popularity_rank || a.row.id - b.row.id);

  console.log(`🎵 Pornesc extracția de versuri (țintă: ${targetSongs} piese valide, max scan: ${maxScan}, model: ${model})`);

  const results: ExtractedSongResult[] = [];
  const skipped: Array<{ songId: number; title: string; artist: string }> = [];
  const seenNormalizedTitles = new Set<string>();
  const startedAt = Date.now();
  let scanned = 0;

  try {
    for (const item of weighted) {
      if (results.length >= targetSongs || scanned >= maxScan) break;
      if (seenNormalizedTitles.has(item.row.normalized_title)) continue;
      seenNormalizedTitles.add(item.row.normalized_title);

      scanned++;
      console.log(
        `[${scanned}/${maxScan}] #${item.row.id} "${item.row.title}" — ${item.row.artist_display} (score=${Math.round(item.score)})`
      );

      const res = await processSong(item.row, item.score, model);
      if (res) {
        results.push(res);
        const lrcTag = res.lrcSnapped
          ? ` + LRC-SNAP(${res.lrcOffsetSec}s)`
          : res.usedLrclib
            ? ' + LRCLIB'
            : '';
        console.log(
          `  ✅ OK (${res.provider}${lrcTag}) — ${res.cuts.length} cut-uri (playFrom=${res.cuts[0].playFromSec}s) [total: ${results.length}/${targetSongs}]`
        );
      } else {
        skipped.push({ songId: item.row.id, title: item.row.title, artist: item.row.artist_display });
        console.log(`  ⏭️  Sărit (fără cut-uri valide pe Deezer/iTunes)`);
      }

      // Checkpoint after every song so zero work is ever lost
      saveOutput(outFile, model, scanned, results, skipped, startedAt);
    }
  } catch (err) {
    if (err instanceof DailyQuotaError) {
      console.error(`\n🛑 ${err.message}`);
      saveOutput(outFile, model, scanned, results, skipped, startedAt);
    } else {
      throw err;
    }
  }

  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  const totalCuts = results.reduce((sum, r) => sum + r.cuts.length, 0);
  console.log(
    `\n🏁 Gata în ${elapsedSec}s! Scannate: ${scanned}, Reușite: ${results.length} (${totalCuts} cut-uri totale), Sărite: ${skipped.length}`
  );
  if (outFile) console.log(`💾 Salvat în ${outFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
