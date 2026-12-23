import { normalizeRomanian } from '@regele/shared';

export interface LyricGuessInput {
  playerId: string;
  guessText: string;
}

export interface LyricScoreResult {
  playerId: string;
  aiScore: number; // 0..100 granular integer
  feedback: string;
  source: 'ai' | 'local';
}

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite-preview',
];
let activeModelIdx = 0;

/**
 * Exact user-specified time-aware lyric points formula:
 *   normalBasePoints = 500 + 500 * (remainingMs / answerDurationMs)   [500..1000]
 *   points = round(0.01 * aiScore * normalBasePoints) * goldenMultiplier
 */
export function computeLyricRoundPoints(
  aiScore: number,
  answerElapsedMs: number,
  answerDurationMs: number,
  goldenMultiplier = 1
): number {
  const clampedAi = Math.max(0, Math.min(100, Math.round(aiScore)));
  if (clampedAi <= 0) return 0;
  const clampedElapsed = Math.max(0, Math.min(answerDurationMs, answerElapsedMs));
  const remainingMs = Math.max(0, answerDurationMs - clampedElapsed);
  const normalBasePoints = 500 + Math.round(500 * (remainingMs / Math.max(1, answerDurationMs)));
  return Math.round(0.01 * clampedAi * normalBasePoints) * goldenMultiplier;
}

export function localScoreLyricGuess(
  guess: string,
  missingLine: string,
  promptLine: string,
  nextLine: string | null
): { aiScore: number; feedback: string } {
  const clean = (s: string) =>
    normalizeRomanian(s)
      .split(/\s+/)
      .filter((w) => w.length > 0);

  const gWords = clean(guess);
  const mWords = clean(missingLine);
  if (gWords.length === 0 || mWords.length === 0) {
    return { aiScore: 0, feedback: 'Fără răspuns.' };
  }

  const pSet = new Set(clean(promptLine));
  const mSet = new Set(mWords);
  const nSet = new Set(nextLine ? clean(nextLine) : []);

  let matchMissing = 0;
  let matchNext = 0;
  let onlyPrompt = 0;
  for (const w of gWords) {
    if (mSet.has(w)) matchMissing++;
    if (nSet.has(w)) matchNext++;
    if (pSet.has(w) && !mSet.has(w) && !nSet.has(w)) onlyPrompt++;
  }

  const mRecall = matchMissing / Math.max(1, mSet.size);
  const gPrecision = Math.min(1, (matchMissing + matchNext) / Math.max(1, gWords.length));
  const hasNext = nSet.size > 0;
  // Primary line counts up to 100%; next line adds up to +15% safety cushion (total capped at 100%)
  const extraWrongWords = Math.max(0, gWords.length - matchMissing - matchNext);
  const junkPenalty = Math.min(35, extraWrongWords * 7);
  const primaryPart = (mRecall * 0.72 + gPrecision * 0.28) * 100;
  const nextBonus = hasNext ? (matchNext / Math.max(1, nSet.size)) * 15 : 0;

  const promptPenalty = onlyPrompt / Math.max(1, gWords.length) > 0.6 ? 0.25 : 1;
  const aiScore = Math.max(
    0,
    Math.min(100, Math.round((primaryPart + nextBonus - junkPenalty) * promptPenalty))
  );
  const feedback =
    aiScore >= 85
      ? 'Aproape perfect!'
      : aiScore >= 55
        ? 'Bine prins!'
        : aiScore >= 25
          ? 'Parțial corect.'
          : 'Pe lângă vers.';
  return { aiScore, feedback };
}

/**
 * Scores all players' 1-shot lyric guesses for a round in ONE single batched Gemini call
 * (100% missingLine + up to +15% safety cushion from nextLine, capped at 100, semantic-aware,
 * granular 0..100 unit precision), with instant local fallback.
 */
export async function scoreLyricGuessesBatch(params: {
  songTitle: string;
  artistDisplay: string;
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
  guesses: LyricGuessInput[];
}): Promise<LyricScoreResult[]> {
  const resultsMap = new Map<string, LyricScoreResult>();
  const nonEmpty: LyricGuessInput[] = [];

  for (const g of params.guesses) {
    const trimmed = (g.guessText || '').trim();
    if (!trimmed) {
      resultsMap.set(g.playerId, {
        playerId: g.playerId,
        aiScore: 0,
        feedback: 'Nu a răspuns.',
        source: 'local',
      });
    } else {
      nonEmpty.push({ playerId: g.playerId, guessText: trimmed });
    }
  }

  if (nonEmpty.length === 0) {
    return params.guesses.map((g) => resultsMap.get(g.playerId)!);
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const fillFallback = () => {
    for (const g of nonEmpty) {
      if (!resultsMap.has(g.playerId)) {
        const loc = localScoreLyricGuess(
          g.guessText,
          params.missingLine,
          params.promptLine,
          params.nextLine
        );
        resultsMap.set(g.playerId, {
          playerId: g.playerId,
          aiScore: loc.aiScore,
          feedback: loc.feedback,
          source: 'local',
        });
      }
    }
    return params.guesses.map((g) => resultsMap.get(g.playerId)!);
  };

  if (!apiKey) return fillFallback();

  const hasNext = Boolean(params.nextLine && params.nextLine.trim().length > 0);
  const weightBlock = hasNext
    ? `Structura punctajului (0–100, plafonat la 100):
- 0–100 puncte: potrivirea cu VERSUL CURENT ("${params.missingLine}"). Dacă jucătorul scrie corect DOAR versul curent, merită 95–100 (NU îl penaliza deloc că nu a scris și versul următor!).
- Bonus de siguranță (maxim +15 puncte, totalul rămâne plafonat la 100): dacă jucătorul a continuat corect și în VERSUL URMĂTOR ("${params.nextLine}") sau a prins cuvinte din el când a ratat o parte din versul curent, adaugă până la +15 puncte ca plasă de siguranță.`
    : `Structura punctajului (0–100):
- 100% din scor depinde de potrivirea cu VERSUL CURENT ("${params.missingLine}").`;

  const guessesBlock = nonEmpty
    .map((g, idx) => `  ${idx}. playerId=${JSON.stringify(g.playerId)} | guess=${JSON.stringify(g.guessText)}`)
    .join('\n');

  const prompt = `Ești arbitrul STRICT dar corect al unui joc românesc „Continuă versul” pe manele.
Piesă: "${params.songTitle}" — ${params.artistDisplay}
Vers anterior (deja auzit de jucători): "${params.promptLine}"
Vers curent de ghicit (0–100%): "${params.missingLine}"
${hasNext ? `Versul următor (bonus de siguranță MAXIM +15%, fără penalizare dacă lipsește): "${params.nextLine}"` : ''}

${weightBlock}

Răspunsurile jucătorilor:
${guessesBlock}

Calibrare OBLIGATORIE (calculează proporțional cu câte cuvinte/idei din versul curent chiar sunt corecte):
- 98–100: versul curent exact (iartă diacritice, 1–2 litere greșite, prescurtări gen „pt”, „mn”, „sa-ti”).
- 92–97: aproape exact, doar 1 cuvânt minor diferit (ex. „ca” în loc de „cum”).
- 84–93: același sens / sinonim clar pentru 1–2 cuvinte (ex. „inima mea” în loc de „iubirea mea”, „fete” în loc de „femei”).
- 55–75: a prins ~65–80% din versul curent (lipsește o parte importantă din final/început).
- 32–48: a prins doar JUMĂTATE din versul curent (ex. 4 din 8 cuvinte) — chiar dacă începutul e identic, lipsa celeilalte jumătăți NU poate lua peste 50! Dacă adaugă și umpluturi gen „nu mai știu” / „ceva” / cuvinte inventate, MAI SCADE 8–15 puncte (ajunge pe la 28–42)!
- 12–28: doar 1–2 cuvinte corecte izolate din versul curent.
- 0: complet pe lângă, cuvinte inventate fără legătură, sau a repetat doar versul anterior deja auzit.
- Dacă a prins jumătate din versul curent + jumătate din versul următor: baza ~45 + bonus max +15 = ~55–62 (NU 85+!).
- Dă un număr întreg GRANULAR 0–100 la unitate (ex. 37, 64, 94 — NU rotunji artificial la multipli de 5).

Răspunde STRICT JSON valid (un array cu exact ${nonEmpty.length} obiecte):
[
  { "playerId": "...", "score": 84, "feedback": "maxim 7 cuvinte scurte în română" }
]`;

  for (let attempt = 0; attempt < GEMINI_MODELS.length; attempt++) {
    const model = GEMINI_MODELS[(activeModelIdx + attempt) % GEMINI_MODELS.length];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
              maxOutputTokens: 120 * nonEmpty.length + 128,
            },
          }),
        }
      );

      if (res.status === 429 || res.status >= 500) {
        activeModelIdx = (activeModelIdx + 1) % GEMINI_MODELS.length;
        continue;
      }
      if (!res.ok) continue;

      const j = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned) as Array<{
        playerId?: string;
        score?: number;
        feedback?: string;
      }>;
      if (!Array.isArray(parsed)) continue;

      for (const item of parsed) {
        if (!item || typeof item.playerId !== 'string') continue;
        const clamped = Math.max(0, Math.min(100, Math.round(Number(item.score) || 0)));
        resultsMap.set(item.playerId, {
          playerId: item.playerId,
          aiScore: clamped,
          feedback:
            typeof item.feedback === 'string' && item.feedback.trim()
              ? item.feedback.trim().slice(0, 64)
              : clamped >= 70
                ? 'Bravo!'
                : 'Aproape!',
          source: 'ai',
        });
      }
      break;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return fillFallback();
}

export interface BluffNormalizationInput {
  playerId: string;
  rawText: string;
}

function localUniformBluffFormat(text: string, reference: string, kind: 'lyric' | 'title'): string {
  const cleaned = text.trim().replace(/\s+/g, ' ').replace(/[.!?…]+$/, '');
  if (!cleaned) return '';
  if (kind === 'title') {
    // Sentence/Title clean capitalization matching reference first-letter case
    const refStartsUpper = /^[A-ZĂÂÎȘȚ]/.test(reference.trim());
    return refStartsUpper
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : cleaned.toLowerCase();
  }
  const refStartsUpper = /^[A-ZĂÂÎȘȚ]/.test(reference.trim());
  const firstFixed = refStartsUpper
    ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
    : cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
  return firstFixed;
}

/**
 * Normalizes all player-written fake lyrics/titles in ONE batched Gemini Flash Lite call
 * so Romanian diacritics, capitalization, and punctuation match the real answer cleanly
 * without changing the player's invented words/meaning!
 * Falls back cleanly to uniform local formatting (applied to BOTH real & fakes) on timeout/no key.
 */
export async function normalizeBluffEntriesBatch(params: {
  kind: 'lyric' | 'title';
  realText: string;
  entries: BluffNormalizationInput[];
}): Promise<{ realFormatted: string; byPlayerId: Map<string, string> }> {
  const byPlayerId = new Map<string, string>();
  const fallback = () => {
    const realFormatted = localUniformBluffFormat(params.realText, params.realText, params.kind);
    for (const e of params.entries) {
      if (!byPlayerId.has(e.playerId)) {
        byPlayerId.set(
          e.playerId,
          localUniformBluffFormat(e.rawText, realFormatted, params.kind)
        );
      }
    }
    return { realFormatted, byPlayerId };
  };

  if (params.entries.length === 0) {
    return { realFormatted: params.realText.trim(), byPlayerId };
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return fallback();

  const itemsBlock = params.entries
    .map((e, i) => `  ${i}. playerId=${JSON.stringify(e.playerId)} | text=${JSON.stringify(e.rawText)}`)
    .join('\n');

  const kindLabel = params.kind === 'lyric' ? 'vers de manea' : 'titlu de manea';
  const prompt = `Normalizează textele scrise de jucători pentru un joc românesc de cacealma (${kindLabel}).
Modelul de stil (varianta reală): ${JSON.stringify(params.realText)}

Textele jucătorilor:
${itemsBlock}

Reguli STRICTE:
- Adaugă diacritice românești corecte (ă, â, î, ș, ț) acolo unde lipsesc.
- Aliniază capitalizarea (literă mare/mică) și punctuația finală exact după stilul modelului de mai sus, ca nicio variantă să nu se dea de gol vizual.
- Corectează doar greșeli evidente de tastare, dar NU schimba cuvintele, gluma sau sensul inventat de jucător!
- Răspunde STRICT JSON valid:
{
  "realFormatted": "varianta reală cu același stil curat",
  "items": [
    { "playerId": "...", "text": "text normalizat" }
  ]
}`;

  for (let attempt = 0; attempt < GEMINI_MODELS.length; attempt++) {
    const model = GEMINI_MODELS[(activeModelIdx + attempt) % GEMINI_MODELS.length];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
              maxOutputTokens: 90 * params.entries.length + 128,
            },
          }),
        }
      );

      if (res.status === 429 || res.status >= 500) {
        activeModelIdx = (activeModelIdx + 1) % GEMINI_MODELS.length;
        continue;
      }
      if (!res.ok) continue;

      const j = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned) as {
        realFormatted?: string;
        items?: Array<{ playerId?: string; text?: string }>;
      };
      if (!parsed || !Array.isArray(parsed.items)) continue;

      const realFormatted =
        typeof parsed.realFormatted === 'string' && parsed.realFormatted.trim().length > 0
          ? parsed.realFormatted.trim()
          : params.realText.trim();

      for (const item of parsed.items) {
        if (item && typeof item.playerId === 'string' && typeof item.text === 'string') {
          const t = item.text.trim().slice(0, 140);
          if (t) byPlayerId.set(item.playerId, t);
        }
      }
      // Fill any missing playerId cleanly using local formatter matching realFormatted
      for (const e of params.entries) {
        if (!byPlayerId.has(e.playerId)) {
          byPlayerId.set(
            e.playerId,
            localUniformBluffFormat(e.rawText, realFormatted, params.kind)
          );
        }
      }
      return { realFormatted, byPlayerId };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return fallback();
}
