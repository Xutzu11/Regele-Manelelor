import { normalizeRomanian } from '@regele/shared';

const JUNK_PATTERNS = [
  /\binstrumental\b/i,
  /\bkaraoke\b/i,
  /\bcolaj\b/i,
  /\bmedley\b/i,
  /\bprogram\s+live\b/i,
  /\bmegamix\b/i,
  /\bpotpuriu\b/i,
  /\bnegativ\b/i,
  /\bslowed\b/i,
  /\bsped\s*up\b/i,
  /\b8d\s+audio\b/i,
  /\bpodcast\b/i,
];

const PARTY_KEYWORDS = [
  'chef',
  'petrecere',
  'dans',
  'dansez',
  'nunta',
  'banii',
  'bani',
  'dolari',
  'euro',
  'valoare',
  'smecher',
  'rege',
  'barosan',
  'bem',
  'pahare',
  'vin',
  'sampanie',
  'saint tropez',
  'havana',
  'club',
  'sistem',
  'baza',
  'femei',
  'diamante',
  'iaht',
  'limuzin',
  'buric',
  'noapte',
  'lux',
  'moda',
  'bomba',
];

const JALE_KEYWORDS = [
  'jale',
  'dor',
  'lacrimi',
  'plang',
  'sufer',
  'inima',
  'suflet',
  'iubesc',
  'iubire',
  'dragoste',
  'minti',
  'pierde',
  'mama',
  'tata',
  'dusmani',
  'viata',
  'singur',
  'trist',
  'oftez',
  'greu',
  'doamne',
  'suparare',
  'tradare',
  'pleci',
  'ramai',
  'destin',
  'strainatate',
];

export interface CleanedTrackMetadata {
  title: string;
  normalizedTitle: string;
  aliases: string[];
  artists: string[];
  artistDisplay: string;
  isJunk: boolean;
}

export function cleanRawTrack(
  rawTitle: string,
  primaryArtist: string,
  durationSec?: number
): CleanedTrackMetadata {
  const isTooLongColaj = typeof durationSec === 'number' && durationSec > 460;
  const isJunkPattern = JUNK_PATTERNS.some((re) => re.test(rawTitle));

  const artistsSet = new Set<string>([primaryArtist.trim()]);
  let title = rawTitle.trim();

  // Extract featured artists inside parentheses: "(feat. X & Y)"
  const featMatch = title.match(/[\(\[]\s*(?:feat\.?|ft\.?|cu)\s+([^\)\]]+)[\)\]]/i);
  if (featMatch) {
    for (const part of featMatch[1].split(/[,&+]|\bsi\b|\bși\b/i)) {
      const cleaned = part.trim();
      if (cleaned.length >= 2) artistsSet.add(cleaned);
    }
  }

  // Strip noisy tags in parentheses/brackets
  title = title
    .replace(/\(\s*(?:feat\.?|ft\.?|cu|official|video|audio|hd|4k|remix|radio edit|live|original|manele|trapanele)[^)]*\)/gi, ' ')
    .replace(/\[\s*(?:feat\.?|ft\.?|cu|official|video|audio|hd|4k|remix|radio edit|live|original|manele|trapanele)[^\]]*\]/gi, ' ')
    .replace(/\b(?:official\s+video|official\s+audio|videoclip\s+oficial|hd\s*4k|manele\s+noi|manele\s+vechi)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip "Artist - Title" prefix if rawTitle starts with artist name
  const normArtist = normalizeRomanian(primaryArtist);
  const dashIdx = title.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < 45) {
    const left = title.slice(0, dashIdx);
    const right = title.slice(dashIdx + 3).trim();
    if (right.length >= 2 && normalizeRomanian(left).includes(normArtist.split(' ')[0])) {
      title = right;
    }
  }

  // Strip trailing separators
  title = title.replace(/[\-\|:,]+$/, '').trim();
  if (!title) title = rawTitle.trim();

  const normalizedTitle = normalizeRomanian(title);

  // Generate helpful automatic aliases
  const aliasesSet = new Set<string>();

  // If title has "Part A - Part B" or "Part A, Part B", add meaningful shorter clause if >= 2 words
  if (title.includes(' - ')) {
    for (const part of title.split(' - ')) {
      const p = part.trim();
      if (p.length >= 5 && p !== title) aliasesSet.add(p);
    }
  }

  // Well-known iconic Romanian manele alias expansions
  if (normalizedTitle.includes('marrakech') && normalizedTitle.includes('tropez')) {
    aliasesSet.add('Saint Tropez');
    aliasesSet.add('St Tropez');
  }
  if (normalizedTitle.includes('asa sunt zilele mele')) {
    aliasesSet.add('Zilele mele');
  }
  if (normalizedTitle.includes('made in romania')) {
    aliasesSet.add('Ya lele');
    aliasesSet.add('Ia lele');
  }
  if (normalizedTitle.includes('zana mea printesa mea')) {
    aliasesSet.add('Zana mea');
    aliasesSet.add('Printesa mea');
  }

  const artists = Array.from(artistsSet);
  const artistDisplay =
    artists.length <= 2 ? artists.join(' & ') : `${artists[0]} feat. ${artists.slice(1).join(', ')}`;

  const isJunk = isTooLongColaj || isJunkPattern || normalizedTitle.length < 2;

  return {
    title,
    normalizedTitle,
    aliases: Array.from(aliasesSet),
    artists,
    artistDisplay,
    isJunk,
  };
}

export function inferEraFromYear(
  year: number | null,
  fallbackEra: '90s' | '2000s' | '2010s' | '2020s'
): '90s' | '2000s' | '2010s' | '2020s' {
  if (!year || year < 1985 || year > 2030) return fallbackEra;
  if (year < 2000) return '90s';
  if (year < 2010) return '2000s';
  if (year < 2020) return '2010s';
  return '2020s';
}

export function inferMoodPlaylists(normalizedTitle: string): string[] {
  const moods: string[] = [];
  if (PARTY_KEYWORDS.some((kw) => normalizedTitle.includes(kw))) {
    moods.push('de-petrecere');
  }
  if (JALE_KEYWORDS.some((kw) => normalizedTitle.includes(kw))) {
    moods.push('de-jale');
  }
  return moods;
}
