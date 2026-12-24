import {
  computeTitleSimilarity,
  damerauLevenshtein,
  evaluateSongGuess,
  normalizeRomanian,
  type MatchStrictness,
} from '@regele/shared';
import type { CatalogSong, ICatalogRepository } from '../db/index.js';

export interface CuratedArtistSpec {
  name: string;
  aliases: readonly string[];
}

/**
 * The 19 curated T1–T3 mega-artists used for "Zi o Manea de la [Artist]".
 * Every artist here has dozens to hundreds of recognizable hits in the catalog.
 */
export const TOP_TIER_ARTISTS: readonly CuratedArtistSpec[] = [
  // T1
  { name: 'Florin Salam', aliases: ['florin salam'] },
  { name: 'Nicolae Guță', aliases: ['nicolae guta'] },
  { name: 'Tzancă Uraganu', aliases: ['tzanca uraganu', 'tanca uraganu', 'tzanca'] },
  // T2
  {
    name: 'Adrian Minune',
    aliases: ['adrian minune', 'adrian copilul minune', 'copilul minune'],
  },
  { name: 'Bogdan DLP', aliases: ['bogdan dlp', 'bogdan de la ploiesti'] },
  { name: 'Vali Vijelie', aliases: ['vali vijelie'] },
  { name: 'Costel Biju', aliases: ['costel biju'] },
  { name: 'Denisa', aliases: ['denisa'] },
  { name: 'Iuly Neamțu', aliases: ['iuly neamtu'] },
  // T3
  { name: 'Dani Mocanu', aliases: ['dani mocanu'] },
  { name: 'Leo de la Roșiori', aliases: ['leo de la rosiori'] },
  { name: 'Adi de la Vâlcea', aliases: ['adi de la valcea'] },
  { name: 'Liviu Guță', aliases: ['liviu guta'] },
  { name: 'Babasha', aliases: ['babasha'] },
  { name: 'Mr. Juve', aliases: ['mr juve', 'mrjuve', 'juvel'] },
  { name: 'Susanu', aliases: ['susanu'] },
  { name: 'Play AJ', aliases: ['play aj', 'play a j'] },
  { name: 'Asu', aliases: ['asu'] },
  { name: 'Costi Ioniță', aliases: ['costi ionita', 'costi'] },
];

export function pickUniqueArtistChallenge(
  catalog: ICatalogRepository,
  recentArtistNames: string[],
  singleArtistSlug: string | null
): { artistName: string; aliases: readonly string[]; songs: CatalogSong[] } | null {
  if (!catalog.getSongsByArtistAliases) return null;

  // If room specifically selected one single artist playlist, honor that artist when possible
  if (singleArtistSlug) {
    const slugNorm = normalizeRomanian(singleArtistSlug.replace(/^artist-/, '').replace(/-/g, ' '));
    const direct = TOP_TIER_ARTISTS.find((a) =>
      a.aliases.some((al) => al === slugNorm || slugNorm.includes(al) || al.includes(slugNorm))
    );
    if (direct) {
      const songs = catalog.getSongsByArtistAliases(direct.aliases);
      if (songs.length >= 2) {
        return { artistName: direct.name, aliases: direct.aliases, songs };
      }
    }
  }

  const eligible: Array<{ spec: CuratedArtistSpec; songs: CatalogSong[] }> = [];
  for (const spec of TOP_TIER_ARTISTS) {
    const songs = catalog.getSongsByArtistAliases(spec.aliases);
    if (songs.length >= 2) {
      eligible.push({ spec, songs });
    }
  }
  if (eligible.length === 0) return null;

  // Prefer artists with >= 6 songs when available (real DB has 50–400+), else keep any with >= 2
  const richPool = eligible.filter((e) => e.songs.length >= 6);
  const basePool = richPool.length > 0 ? richPool : eligible;

  const recentSet = new Set(recentArtistNames);
  const fresh = basePool.filter((e) => !recentSet.has(e.spec.name));
  const pool = fresh.length > 0 ? fresh : basePool;

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    artistName: chosen.spec.name,
    aliases: chosen.spec.aliases,
    songs: chosen.songs,
  };
}

export function songCreditsArtist(song: CatalogSong, aliases: readonly string[]): boolean {
  const normAliases = aliases.map((a) => normalizeRomanian(a)).filter(Boolean);
  const credits = [
    ...song.artists.map((a) => normalizeRomanian(a)),
    normalizeRomanian(song.artistDisplay),
  ].filter(Boolean);
  return credits.some((c) =>
    normAliases.some((a) => c === a || (a.length >= 4 && c.includes(a)))
  );
}

/**
 * Matches a player's typed song title against ALL catalog tracks by the prompted artist,
 * locking onto the highest-scoring canonical song (ties broken by popularityRank).
 */
export function matchArtistSongGuess(
  rawGuess: string,
  artistSongs: CatalogSong[],
  strictness: MatchStrictness
): { song: CatalogSong; canonicalKey: string } | null {
  const clean = rawGuess.trim();
  if (!clean) return null;

  let bestSong: CatalogSong | null = null;
  let bestScore = -1;

  for (const song of artistSongs) {
    const evalRes = evaluateSongGuess(
      clean,
      {
        title: song.title,
        aliases: song.aliases,
        artists: song.artists,
      },
      strictness
    );
    if (evalRes.status !== 'correct') continue;
    if (
      evalRes.score > bestScore ||
      (evalRes.score === bestScore &&
        bestSong !== null &&
        song.popularityRank > bestSong.popularityRank)
    ) {
      bestScore = evalRes.score;
      bestSong = song;
    }
  }

  if (!bestSong) return null;
  const canonicalKey = normalizeRomanian(bestSong.title) || String(bestSong.id);
  return { song: bestSong, canonicalKey };
}

/**
 * Computes symmetric 0..1 text similarity between a player's bluff and a reference
 * (the real lyric/title or another player's fake), combining character Damerau-Levenshtein
 * and word-overlap so >= 0.80 reliably catches near-verbatim answers!
 */
export function computeBluffSimilarity(candidate: string, reference: string): number {
  const normA = normalizeRomanian(candidate);
  const normB = normalizeRomanian(reference);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const titleSim = computeTitleSimilarity(normA, normB);
  const maxLen = Math.max(normA.length, normB.length);
  const charSim = Math.max(0, 1 - damerauLevenshtein(normA, normB) / maxLen);

  const wordsA = normA.split(' ').filter(Boolean);
  const wordsB = normB.split(' ').filter(Boolean);
  const setB = new Set(wordsB);
  let overlap = 0;
  for (const w of wordsA) {
    if (setB.has(w)) overlap++;
  }
  const jaccard = overlap / Math.max(1, new Set([...wordsA, ...wordsB]).size);

  return Math.max(titleSim, charSim, jaccard);
}
