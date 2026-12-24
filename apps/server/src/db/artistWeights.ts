import { normalizeRomanian } from '@regele/shared';

/**
 * 7-Tier Hand-Curated Artist Popularity Multipliers (T1 -> T7) for Regele Manelelor.
 *
 * Used to compute `effectiveScore = popularity_rank * artistWeight` on multi-artist,
 * thematic, era, and "Toate Piesele" selections. Single-artist selections bypass
 * cross-artist weighting so each artist's own catalog sorts purely by song popularity.
 */

export const TIER_WEIGHTS = {
  T1: 2.6,  // Regi absoluți
  T2: 2.0,  // Mega-staruri
  T3: 1.55, // Foarte populari
  T4: 1.2,  // Cunoscuți
  T5: 0.9,  // Medii / de nișă
  T6: 0.65, // Secundari (și colinde)
  T7: 0.4,  // Obscuri / restul catalogului
} as const;

const TIER_1 = new Set([
  'florin salam',
  'nicolae guta',
  'tzanca uraganu',
  'tzanca',
  'tanca uraganu',
]);

const TIER_2 = new Set([
  'adrian minune',
  'adrian copilul minune',
  'copilul minune',
  'bogdan dlp',
  'bogdan de la ploiesti',
  'vali vijelie',
  'costel biju',
  'denisa',
  'iuly neamtu',
]);

const TIER_3 = new Set([
  'dani mocanu',
  'leo de la rosiori',
  'adi de la valcea',
  'liviu guta',
  'babasha',
  'mr juve',
  'mrjuve',
  'juvel',
  'susanu',
  'play aj',
  'play a j',
  'asu',
  'costi',
  'costi ionita',
  'bodo',
]);

const TIER_4 = new Set([
  'luis gabriel',
  'jador',
  'georgiana lobont',
  'sorin copilul de aur',
  'copilul de aur',
  'ionut cercel',
  'carmen de la salciua',
  'nikolas sax',
  'culita sterp',
  'jean de la craiova',
  'florinel',
  'ioana',
  'florinel si ioana',
  'florin peste',
  'cocos de la calarasi',
  'blondu de la timisoara',
  'laura vass',
  'florin cercel',
  'ticy',
  'claudia',
  'babi minune',
  'lele',
  'nek',
  'alex botea',
  'theo rose',
  'alex velea',
  'don genove',
  'desanto',
  'de santo',
  'dani printul banatului',
]);

const TIER_5 = new Set([
  'nicu paleru',
  'printesa de aur',
  'cristi dules',
  'petrica cercel',
  'stana izbasa',
  'alex pustiu',
  'boby',
  'bobby',
  'sorinel pustiu',
  'alex de la orastie',
  'edy talent',
  'nikolas',
  'mihaita piticu',
  'romeo fantastik',
  'miraj tzunami',
  'miraj tsunami',
  'gheboasa',
  'denis nuca',
  'rares',
  'dan ciotoi',
  'generic',
  'formatia generic',
  'nicoleta guta',
  'sorina',
  'vladuta lupau',
  'johny romano',
  'andrei banuta',
  'connect r',
  'connectr',
  'gya',
]);

const TIER_6 = new Set([
  'cristian rizescu',
  'liviu pustiu',
  'carmen serban',
  'dan armeanca',
  'puiu codreanu',
  'armin nicoara',
  'denis ramniceanu',
  'marius olandezu',
  'marius de la focsani',
  'narcisa',
  'letty',
  'betty salam',
  'lino golden',
  'azur',
  'demarco',
  'de marco',
]);

const TIER_7 = new Set([
  'narcis de la barbulesti',
  'stefan de la barbulesti',
  'robert calota',
  'costel ciofu',
  'marian ungureanu',
  'duetul de aur',
  'nicu albu',
  'roxana printesa ardealului',
  'patricia',
  'manelele viitorului',
]);

const COLIND_PATTERN =
  /\b(colind|colinde|colindam|craciun|lerui|domn\s+domn|mos\s+craciun|steaua\s+sus|florile\s+dalbe|betleem|iesle|iisus|isus|hristos|plugusor|sorcova)\b/i;

const ARTIST_TIER_ORDER = new Map<string, number>();
[TIER_1, TIER_2, TIER_3, TIER_4, TIER_5, TIER_6, TIER_7].forEach((tierSet) => {
  let idx = 0;
  for (const name of tierSet) {
    if (!ARTIST_TIER_ORDER.has(name)) {
      ARTIST_TIER_ORDER.set(name, idx++);
    }
  }
});

function scoreSingleArtist(rawName: string): number {
  const norm = normalizeRomanian(rawName);
  if (!norm) return TIER_WEIGHTS.T7;
  if (TIER_1.has(norm)) return TIER_WEIGHTS.T1;
  if (TIER_2.has(norm)) return TIER_WEIGHTS.T2;
  if (TIER_3.has(norm)) return TIER_WEIGHTS.T3;
  if (TIER_4.has(norm)) return TIER_WEIGHTS.T4;
  if (TIER_5.has(norm)) return TIER_WEIGHTS.T5;
  if (TIER_6.has(norm)) return TIER_WEIGHTS.T6;
  if (TIER_7.has(norm)) return TIER_WEIGHTS.T7;
  return TIER_WEIGHTS.T7;
}

/**
 * Returns the curated T1->T7 weight and within-tier order for sorting artist playlists in Lobby.
 */
export function getArtistSortRank(rawName: string): { weight: number; tierOrder: number } {
  const norm = normalizeRomanian(rawName);
  return {
    weight: scoreSingleArtist(rawName),
    tierOrder: norm ? (ARTIST_TIER_ORDER.get(norm) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER,
  };
}

/**
 * Computes the effective artist multiplier for a song.
 * Uses MAX tier across credited artists so duets with top stars stay prioritized.
 */
export function getArtistWeight(
  artists: string[],
  artistDisplay: string,
  title?: string
): number {
  const textNorm = normalizeRomanian(title || '');
  if (textNorm && COLIND_PATTERN.test(textNorm)) {
    return TIER_WEIGHTS.T6;
  }

  let best: number = TIER_WEIGHTS.T7;

  for (const a of artists) {
    const w = scoreSingleArtist(a);
    if (w > best) best = w;
  }

  if (best === TIER_WEIGHTS.T7 && artistDisplay) {
    const parts = artistDisplay.split(/\s*(?:&|,|\bfeat\.?|\bft\.?|\bcu\b|\bx\b)\s*/i);
    for (const part of parts) {
      const w = scoreSingleArtist(part);
      if (w > best) best = w;
    }
  }

  return best;
}
