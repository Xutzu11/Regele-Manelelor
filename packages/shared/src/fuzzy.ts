import type { GuessEvaluation, MatchStrictness } from './types.js';

const RO_STOPWORDS = new Set([
  'a',
  'ai',
  'al',
  'ale',
  'am',
  'are',
  'as',
  'au',
  'ca',
  'ce',
  'cu',
  'da',
  'de',
  'din',
  'doar',
  'e',
  'el',
  'ea',
  'eu',
  'fi',
  'i',
  'il',
  'in',
  'imi',
  'iti',
  'la',
  'le',
  'ma',
  'mai',
  'me',
  'mea',
  'mei',
  'meu',
  'mi',
  'ne',
  'ni',
  'nu',
  'o',
  'pe',
  'sa',
  'se',
  'si',
  'sunt',
  'ta',
  'tai',
  'tau',
  'te',
  'ti',
  'tu',
  'un',
  'una',
  'va',
  've',
  'voi',
]);

const NUMBER_WORDS: Record<string, string> = {
  '0': 'zero',
  '1': 'unu',
  '2': 'doi',
  '3': 'trei',
  '4': 'patru',
  '5': 'cinci',
  '6': 'sase',
  '7': 'sapte',
  '8': 'opt',
  '9': 'noua',
  '10': 'zece',
  '11': 'unsprezece',
  '12': 'doisprezece',
  '13': 'treisprezece',
  '14': 'paisprezece',
  '15': 'cincisprezece',
  '16': 'saisprezece',
  '17': 'saptesprezece',
  '18': 'optsprezece',
  '19': 'nouasprezece',
  '20': 'douazeci',
  '21': 'douazeci si unu',
  '22': 'douazeci si doi',
  '23': 'douazeci si trei',
  '24': 'douazeci si patru',
  '25': 'douazeci si cinci',
  '26': 'douazeci si sase',
  '27': 'douazeci si sapte',
  '28': 'douazeci si opt',
  '29': 'douazeci si noua',
  '30': 'treizeci',
  '40': 'patruzeci',
  '50': 'cincizeci',
  '60': 'saizeci',
  '70': 'saptezeci',
  '80': 'optzeci',
  '90': 'nouazeci',
  '100': 'suta',
  '200': 'doi suta',
  '300': 'trei suta',
  '400': 'patru suta',
  '500': 'cinci suta',
  '1000': 'mie',
  '2000': 'doi mie',
  '1000000': 'milion',
};

// Unambiguous Romanian feminine/plural number inflections mapped to canonical form
const NUMBER_INFLECTIONS: Record<string, string> = {
  doua: 'doi',
  douasprezece: 'doisprezece',
  sute: 'suta',
  mii: 'mie',
  milioane: 'milion',
  miliarde: 'miliard',
};

const NUMBER_EQUIV_GROUPS: ReadonlyArray<ReadonlySet<string>> = [
  new Set(['unu', 'una', 'un']),
  new Set(['doi', 'doua']),
  new Set(['suta', 'sute']),
  new Set(['mie', 'mii']),
  new Set(['milion', 'milioane']),
  new Set(['miliard', 'miliarde']),
  new Set(['doisprezece', 'douasprezece']),
];

function isEquivalentNumberToken(a: string, b: string): boolean {
  for (const group of NUMBER_EQUIV_GROUPS) {
    if (group.has(a) && group.has(b)) return true;
  }
  return false;
}

const STRICTNESS_THRESHOLDS: Record<MatchStrictness, { pass: number; close: number }> = {
  relaxed: { pass: 0.70, close: 0.52 },
  normal: { pass: 0.75, close: 0.56 },
  strict: { pass: 0.85, close: 0.65 },
};

/**
 * Strips Romanian diacritics, punctuation, parenthetical noise, repeated letters,
 * and normalizes numbers to Romanian words.
 */
export function normalizeRomanian(input: string, collapseHyphens = false): string {
  let s = input
    .toLowerCase()
    .replace(/[ăâàáä]/g, 'a')
    .replace(/[îïìí]/g, 'i')
    .replace(/[șş]/g, 's')
    .replace(/[țţ]/g, 't')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Strip common parenthetical tags like (feat. ...), [official video], (live)
  s = s.replace(/\((?:feat|ft|official|video|audio|live|remix|edit|version|hd|4k)[^)]*\)/gi, ' ');
  s = s.replace(/\[(?:feat|ft|official|video|audio|live|remix|edit|version|hd|4k)[^\]]*\]/gi, ' ');

  if (collapseHyphens) {
    s = s.replace(/[-'’`]/g, '');
  } else {
    s = s.replace(/[-'’`]/g, ' ');
  }

  // Replace non-alphanumeric with space
  s = s.replace(/[^a-z0-9\s]/g, ' ');

  // Collapse 3+ repeated letters ("femeiiii" -> "femei", "daaaa" -> "da")
  s = s.replace(/([a-z])\1{2,}/g, '$1');

  // Normalize standalone digits & abbreviations
  const tokens = s
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      if (tok === 'nr') return 'numarul';
      if (NUMBER_WORDS[tok]) return NUMBER_WORDS[tok];
      if (NUMBER_INFLECTIONS[tok]) return NUMBER_INFLECTIONS[tok];
      return tok;
    });

  return tokens.join(' ');
}

/**
 * Secondary Romanian texting phonetic normalization:
 * "viatza" -> "viata", "shtiu" -> "stiu", "kef" -> "cef", double letters collapsed.
 */
export function phoneticRomanian(normalized: string): string {
  return normalized
    .replace(/tz/g, 't')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/k/g, 'c')
    .replace(/y/g, 'i')
    .replace(/w/g, 'v')
    .replace(/([a-z])\1+/g, '$1');
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance supporting adjacent transpositions.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1); // transposition
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function charSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return Math.max(0, 1 - damerauLevenshtein(a, b) / maxLen);
}

function tokenSimilarity(guessTok: string, targetTok: string): number {
  if (guessTok === targetTok) return 1;
  if (isEquivalentNumberToken(guessTok, targetTok)) return 1;
  // Prefix abbreviation bonus (e.g., "av" for "avut", "diam" for "diamante")
  if (guessTok.length >= 2 && targetTok.startsWith(guessTok) && targetTok.length >= 3) {
    return 0.65 + 0.35 * (guessTok.length / targetTok.length);
  }
  const sim = charSimilarity(guessTok, targetTok);
  // Require meaningful token similarity so unrelated short words don't add fake score
  return sim >= 0.55 ? sim : 0;
}

function scoreNormalizedPair(g: string, t: string): number {
  if (!g || !t) return 0;
  if (g === t) return 1;

  // Compact (no-space) check handles "amavutmultefemei" or "mi e" vs "mie"
  const gCompact = g.replace(/\s+/g, '');
  const tCompact = t.replace(/\s+/g, '');
  const compactSim = charSimilarity(gCompact, tCompact);

  const gTokens = g.split(' ').filter(Boolean);
  const tTokens = t.split(' ').filter(Boolean);

  // Guard against ultra-short random guesses unless exact
  if (gCompact.length < 2 && tCompact.length > 2) return 0;

  // Single-word targets rely strictly on character similarity
  if (tTokens.length === 1) {
    if (gTokens.length === 1) {
      return charSimilarity(gTokens[0], tTokens[0]);
    }
    return Math.min(compactSim, charSimilarity(g, t));
  }

  const cSim = Math.max(charSimilarity(g, t), compactSim * 0.96);

  // Content-word weighted fuzzy token matching
  const targetContentTokens = tTokens.filter((tok) => !RO_STOPWORDS.has(tok) && tok.length >= 3);
  const hasContentWords = targetContentTokens.length > 0;

  let totalTargetWeight = 0;
  let matchedTargetWeight = 0;
  let matchedContentCount = 0;

  // Track best score achieved by each guess token for precision penalty
  const guessTokenBest = new Array<number>(gTokens.length).fill(0);

  for (const tw of tTokens) {
    const isStop = hasContentWords && RO_STOPWORDS.has(tw);
    const weight = isStop ? 0.5 : Math.max(1.0, Math.min(2.2, tw.length / 3));
    totalTargetWeight += weight;

    let best = 0;
    let bestIdx = -1;
    for (let i = 0; i < gTokens.length; i++) {
      const s = tokenSimilarity(gTokens[i], tw);
      if (s > best) {
        best = s;
        bestIdx = i;
      }
    }
    matchedTargetWeight += best * weight;
    if (!isStop && tw.length >= 3 && best >= 0.7) {
      matchedContentCount++;
    }
    if (bestIdx >= 0 && best > guessTokenBest[bestIdx]) {
      guessTokenBest[bestIdx] = best;
    }
  }

  // Anti-false-positive guard: if target has content words, must match at least one!
  if (targetContentTokens.length >= 2 && matchedContentCount === 0) {
    return Math.min(0.35, cSim * 0.5);
  }
  if (targetContentTokens.length === 1 && matchedContentCount === 0 && cSim < 0.78) {
    return Math.min(0.45, cSim * 0.65);
  }

  const recall = totalTargetWeight > 0 ? matchedTargetWeight / totalTargetWeight : 0;

  let totalGuessWeight = 0;
  let matchedGuessWeight = 0;
  for (let i = 0; i < gTokens.length; i++) {
    const gw = gTokens[i];
    const w = hasContentWords && RO_STOPWORDS.has(gw) ? 0.5 : Math.max(1.0, Math.min(2.0, gw.length / 3));
    totalGuessWeight += w;
    matchedGuessWeight += guessTokenBest[i] * w;
  }
  const precision = totalGuessWeight > 0 ? matchedGuessWeight / totalGuessWeight : 0;

  const tokScore = 0.72 * recall + 0.28 * precision;
  const blended = 0.45 * cSim + 0.55 * tokScore;
  const orderAgnostic =
    tTokens.length >= 3 && matchedContentCount >= 2 && recall >= 0.92 && precision >= 0.88
      ? tokScore * 0.94
      : 0;

  // If no-space char similarity or full-word match is very strong, allow it
  return Math.max(blended, orderAgnostic, compactSim >= 0.86 ? compactSim * 0.97 : 0);
}

/**
 * Computes best Romanian-aware similarity score [0..1] between a player guess and a target title.
 */
export function computeTitleSimilarity(rawGuess: string, rawTarget: string): number {
  const g1 = normalizeRomanian(rawGuess, false);
  const t1 = normalizeRomanian(rawTarget, false);
  if (!g1 || !t1) return 0;

  const score1 = scoreNormalizedPair(g1, t1);

  // Hyphen-collapsed pass ("mi-e dor" <-> "mie dor", "s-a rupt" <-> "sa rupt")
  const g2 = normalizeRomanian(rawGuess, true);
  const t2 = normalizeRomanian(rawTarget, true);
  const score2 = g2 !== g1 || t2 !== t1 ? scoreNormalizedPair(g2, t2) : score1;

  // Romanian texting phonetic pass ("viatza" <-> "viata", "shtiu" <-> "stiu")
  const g3 = phoneticRomanian(g1);
  const t3 = phoneticRomanian(t1);
  const score3 = scoreNormalizedPair(g3, t3) * 0.98;

  return Math.max(score1, score2, score3);
}

export interface SongMatchTarget {
  title: string;
  aliases: string[];
  artists: string[];
}

/**
 * Evaluates a player's typed guess against a song's canonical title, aliases, and artist names.
 */
export function evaluateSongGuess(
  rawGuess: string,
  target: SongMatchTarget,
  strictness: MatchStrictness = 'normal'
): GuessEvaluation {
  const { pass, close } = STRICTNESS_THRESHOLDS[strictness];
  const candidates = [target.title, ...target.aliases].filter(Boolean);

  let bestScore = 0;
  for (const cand of candidates) {
    const s = computeTitleSimilarity(rawGuess, cand);
    if (s > bestScore) bestScore = s;
  }

  if (bestScore >= pass) {
    return {
      status: 'correct',
      score: bestScore,
      message: 'Corect! Bravo, Rege!',
    };
  }

  // Check if the player accidentally typed the artist name instead of the song title
  let bestArtistScore = 0;
  for (const artist of target.artists) {
    const s = computeTitleSimilarity(rawGuess, artist);
    if (s > bestArtistScore) bestArtistScore = s;
  }
  if (bestArtistScore >= 0.78 && bestArtistScore > bestScore + 0.12) {
    return {
      status: 'artist',
      score: bestScore,
      message: 'Ăla e artistul — scrie numele piesei!',
    };
  }

  if (bestScore >= close) {
    return {
      status: 'close',
      score: bestScore,
      message: 'Ești aproape! Mai încearcă!',
    };
  }

  return {
    status: 'wrong',
    score: bestScore,
    message: 'Nu e asta, mai încearcă!',
  };
}

const GENERIC_ARTIST_TOKENS = new Set([
  'florin',
  'nicolae',
  'adrian',
  'adi',
  'bogdan',
  'liviu',
  'alex',
  'alexandru',
  'carmen',
  'cristi',
  'cristian',
  'costel',
  'sorin',
  'sorinel',
  'ionut',
  'daniel',
  'dani',
  'andrei',
  'laura',
  'diana',
  'stefan',
  'robert',
  'marian',
  'denis',
  'george',
  'georgiana',
  'petrica',
  'mihai',
  'mihaita',
  'valentin',
  'vali',
  'claudia',
  'roxana',
  'patricia',
  'radu',
  'nicu',
  'formatia',
  'orchestra',
  'grupul',
  'de',
  'la',
  'din',
  'cu',
  'si',
  'feat',
  'ft',
  'mr',
  'dj',
  'mc',
  'aur',
  'cercel',
  'pustiu',
  'minune',
]);

const ARTIST_SHORT_ALIASES: Record<string, string[]> = {
  'florin salam': ['salam'],
  'nicolae guta': ['guta'],
  'adrian minune': ['adrian', 'minune', 'adi minune', 'adrian copilul minune'],
  'tzanca uraganu': ['tzanca', 'tanca', 'uraganu', 'uraganul', 'tzanca uraganul', 'tanca uraganu'],
  'tzanca uraganul': ['tzanca', 'tanca', 'uraganu', 'uraganul', 'tzanca uraganu'],
  'bogdan dlp': ['bdlp', 'bogdan', 'bogdan de la ploiesti', 'dlp'],
  'bogdan de la ploiesti': ['bdlp', 'bogdan', 'bogdan dlp', 'dlp'],
  'dani mocanu': ['mocanu'],
  'vali vijelie': ['vijelie'],
  'costel biju': ['biju'],
  'luis gabriel': ['luis'],
  'georgiana lobont': ['lobont', 'georgiana'],
  'leo de la rosiori': ['leo', 'rosiori', 'leo rosiori'],
  'adi de la valcea': ['valcea', 'adi valcea'],
  'liviu guta': ['liviu guta'],
  'sorin copilul de aur': ['copilul de aur', 'sorin copilul'],
  'ionut cercel': ['ionut cercel'],
  'petrica cercel': ['petrica cercel', 'petrica'],
  'florin cercel': ['florin cercel'],
  'nicu paleru': ['paleru'],
  'carmen de la salciua': ['salciua', 'carmen salciua'],
  'carmen serban': ['serban', 'carmen serban'],
  'nikolas sax': ['nikolas', 'nicolas', 'nicolas sax'],
  'iuly neamtu': ['iuly', 'iuli', 'neamtu', 'iuli neamtu'],
  'culita sterp': ['culita', 'sterp'],
  'jean de la craiova': ['jean', 'jan', 'jean craiova'],
  'mr juve': ['juve', 'mr juve'],
  'play aj': ['play aj', 'playaj', 'susanu', 'mr juve', 'juve'],
  'susanu': ['susanu', 'susanul'],
  'jador': ['jador'],
  'denisa': ['denisa', 'denisa manelista'],
  'asu': ['asu'],
  'sandu ciorba': ['ciorba', 'sandu', 'sandu ciorba'],
  'babasha': ['babasa', 'babasha'],
  'costi ionita': ['costi'],
  'costi': ['costi ionita'],
  'laura vass': ['vass'],
  'babi minune': ['babi'],
  'florin peste': ['peste'],
  'stana izbasa': ['stana', 'izbasa'],
  'liviu pustiu': ['liviu pustiu'],
  'sorinel pustiu': ['sorinel pustiu', 'sorinel'],
  'alex pustiu': ['alex pustiu'],
  'dan armeanca': ['armeanca', 'dan armeanca'],
  'cristian rizescu': ['rizescu'],
  'cocos de la calarasi': ['cocos', 'calarasi'],
  'blondu de la timisoara': ['blondu', 'timisoara'],
  'printesa de aur': ['printesa'],
  'cristi dules': ['dules'],
  'mihaita piticu': ['piticu', 'mihaita'],
  'puiu codreanu': ['codreanu', 'puiu'],
  'armin nicoara': ['armin', 'nicoara'],
  'alex de la orastie': ['orastie'],
  'edy talent': ['edi talent', 'edy'],
  'lele': ['lele'],
  'ticy': ['ticy', 'tici'],
  'boby': ['boby', 'bobby'],
  'narcis de la barbulesti': ['narcis', 'narcis barbulesti'],
  'stefan de la barbulesti': ['stefan barbulesti'],
};

export interface ArtistMatchTarget {
  title: string;
  aliases?: string[];
  artists: string[];
  artistDisplay?: string;
}

/**
 * Evaluates a player's typed artist guess. Accepts ANY artist on multi-artist tracks,
 * Romanian diacritic/phonetic variants, and well-known stage-name shortcuts (e.g. "salam", "tzanca", "bdlp").
 */
export function evaluateArtistGuess(
  rawGuess: string,
  target: ArtistMatchTarget,
  strictness: MatchStrictness = 'normal'
): GuessEvaluation {
  const { pass, close } = STRICTNESS_THRESHOLDS[strictness];
  const gNorm = normalizeRomanian(rawGuess, false);
  if (!gNorm) {
    return { status: 'wrong', score: 0, message: 'Nu e acest artist, mai încearcă!' };
  }

  const rawArtists = new Set<string>();
  for (const a of target.artists) {
    if (a.trim()) rawArtists.add(a.trim());
  }
  if (rawArtists.size === 0 && target.artistDisplay) {
    for (const part of target.artistDisplay.split(/\s*(?:&|,|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)) {
      if (part.trim()) rawArtists.add(part.trim());
    }
  }

  let bestScore = 0;

  for (const artist of rawArtists) {
    const fullSim = computeTitleSimilarity(rawGuess, artist);
    if (fullSim > bestScore) bestScore = fullSim;

    const aNorm = normalizeRomanian(artist, false);
    const aliases = ARTIST_SHORT_ALIASES[aNorm];
    if (aliases) {
      for (const alias of aliases) {
        const s = computeTitleSimilarity(rawGuess, alias);
        if (s > bestScore) bestScore = s;
      }
    }

    // Also allow distinctive non-generic single token (>=5 chars) from artist name (e.g. surname/stage name)
    const tokens = aNorm.split(' ').filter((t) => t.length >= 5 && !GENERIC_ARTIST_TOKENS.has(t));
    for (const tok of tokens) {
      const s = computeTitleSimilarity(rawGuess, tok);
      // Slight discount so only strong matches to a distinctive surname pass
      const adjusted = s >= 0.84 ? s : s * 0.85;
      if (adjusted > bestScore) bestScore = adjusted;
    }
  }

  if (bestScore >= pass) {
    return {
      status: 'correct',
      score: bestScore,
      message: 'Corect! Ai nimerit artistul!',
    };
  }

  // Check if player typed the song title instead of the artist
  const titleCandidates = [target.title, ...(target.aliases ?? [])].filter(Boolean);
  let bestTitleScore = 0;
  for (const tc of titleCandidates) {
    const s = computeTitleSimilarity(rawGuess, tc);
    if (s > bestTitleScore) bestTitleScore = s;
  }
  if (bestTitleScore >= 0.78 && bestTitleScore > bestScore + 0.12) {
    return {
      status: 'artist',
      score: bestScore,
      message: 'Ăla e titlul — scrie numele artistului!',
    };
  }

  if (bestScore >= close) {
    return {
      status: 'close',
      score: bestScore,
      message: 'Ești aproape! Verifică numele artistului!',
    };
  }

  return {
    status: 'wrong',
    score: bestScore,
    message: 'Nu e acest artist, mai încearcă!',
  };
}

/**
 * Generates a Hangman-style partial title hint uncovering ~45% of letters,
 * always revealing the first letter of each word for fair playability.
 */
export function buildPartialTitleHint(title: string): string {
  const words = title.trim().split(/\s+/);
  const revealedWords = words.map((word) => {
    const chars = Array.from(word);
    if (chars.length <= 2) {
      return chars.map((ch, idx) => (idx === 0 || !/[a-zA-ZăâîșțĂÂÎȘȚ0-9]/.test(ch) ? ch : '_')).join(' ');
    }
    return chars
      .map((ch, idx) => {
        if (!/[a-zA-ZăâîșțĂÂÎȘȚ0-9]/.test(ch)) return ch;
        // Reveal first letter and roughly every 2nd/3rd letter deterministically
        if (idx === 0 || idx === chars.length - 1 && chars.length >= 6 || idx % 3 === 0) {
          return ch;
        }
        return '_';
      })
      .join(' ');
  });
  return revealedWords.join('   ');
}
