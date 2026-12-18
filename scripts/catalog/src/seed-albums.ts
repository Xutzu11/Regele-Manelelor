import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

export interface CuratedAlbum {
  slug: string;
  name: string;
  description: string;
  category: 'era' | 'artist' | 'mood' | 'curated';
  coverEmoji: string;
  coverImageUrl?: string | null;
  accentColor: string;
  sortOrder: number;
}

export const CURATED_ALBUMS: CuratedAlbum[] = [
  // ---- 6 Tematice (exact order requested!) ----
  {
    slug: 'nunta',
    name: 'Nuntă',
    description: 'Clasice de nuntă, chef, petrecere, botez și ridicat toată masa în picioare',
    category: 'mood',
    coverEmoji: '',
    accentColor: '#F5C542',
    sortOrder: 10,
  },
  {
    slug: 'club',
    name: 'Club',
    description: 'Mega-hituri de club, vară, lux, Dubai, Saint-Tropez și petrecere modernă',
    category: 'mood',
    coverEmoji: '',
    accentColor: '#E11D74',
    sortOrder: 11,
  },
  {
    slug: 'lautaresti',
    name: 'Lăutărești',
    description: 'Manele vechi, live, de pahar, acordeon, vioară și lăutărie autentică',
    category: 'mood',
    coverEmoji: '',
    accentColor: '#D97706',
    sortOrder: 12,
  },
  {
    slug: 'trapanele',
    name: 'Trapanele',
    description: 'Bass greu, trap-manele și valul nou viral',
    category: 'curated',
    coverEmoji: '',
    accentColor: '#A855F7',
    sortOrder: 13,
  },
  {
    slug: 'duete',
    name: 'Duete',
    description: 'Colaborări și duete celebre între artiști mari',
    category: 'curated',
    coverEmoji: '',
    accentColor: '#38BDF8',
    sortOrder: 14,
  },
  {
    slug: 'dragoste',
    name: 'Dragoste',
    description: 'Piese de dragoste, dor, iubire și suflet',
    category: 'mood',
    coverEmoji: '',
    accentColor: '#F43F5E',
    sortOrder: 15,
  },

  // ---- 4 Epoci (short clean decade labels, no repeated "Manele") ----
  {
    slug: 'manele-90s',
    name: '’90s',
    description: 'Clasicele anilor 1990–1999',
    category: 'era',
    coverEmoji: '',
    accentColor: '#D97706',
    sortOrder: 30,
  },
  {
    slug: 'manele-2000s',
    name: '2000s',
    description: 'Epoca de aur 2000–2009',
    category: 'era',
    coverEmoji: '',
    accentColor: '#F5C542',
    sortOrder: 31,
  },
  {
    slug: 'manele-2010s',
    name: '2010s',
    description: 'Hiturile deceniului 2010–2019',
    category: 'era',
    coverEmoji: '',
    accentColor: '#E11D74',
    sortOrder: 32,
  },
  {
    slug: 'manele-2020s',
    name: '2020s',
    description: 'Hiturile noi 2020–2026',
    category: 'era',
    coverEmoji: '',
    accentColor: '#8B5CF6',
    sortOrder: 33,
  },

  // ---- Top Popular Romanian Manele Artists (all verified Deezer portraits) ----
  {
    slug: 'artist-florin-salam',
    name: 'Florin Salam',
    description: 'Catalog Florin Salam',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/a3c2987c6eed0ef02dca344b6c9a4465/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 50,
  },
  {
    slug: 'artist-nicolae-guta',
    name: 'Nicolae Guță',
    description: 'Catalog Nicolae Guță',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/770136768795b29be22f27fe2fa8f275/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 51,
  },
  {
    slug: 'artist-adrian-minune',
    name: 'Adrian Minune',
    description: 'Catalog Adrian Minune',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/7415a8acaefb3322fa53bb336c67ace0/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 52,
  },
  {
    slug: 'artist-tzanca-uraganu',
    name: 'Tzancă Uraganu',
    description: 'Catalog Tzancă Uraganu',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/c3e9ae7037992ee7930d0b3fe1683948/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 53,
  },
  {
    slug: 'artist-bogdan-dlp',
    name: 'Bogdan DLP',
    description: 'Catalog Bogdan DLP',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/5102e560d8e013ff94531cb2c6191062/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 54,
  },
  {
    slug: 'artist-dani-mocanu',
    name: 'Dani Mocanu',
    description: 'Catalog Dani Mocanu',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/ad21548c6443f7e778736f9f63baf434/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 55,
  },
  {
    slug: 'artist-vali-vijelie',
    name: 'Vali Vijelie',
    description: 'Catalog Vali Vijelie',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/41947cfcc578dd6746e6f6913d829602/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 56,
  },
  {
    slug: 'artist-luis-gabriel',
    name: 'Luis Gabriel',
    description: 'Catalog Luis Gabriel',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/946bcc0d14abeb2dbb7d1a10a7148b3d/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 57,
  },
  {
    slug: 'artist-costel-biju',
    name: 'Costel Biju',
    description: 'Catalog Costel Biju',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/821628a3b0dfcddde3f3cfa3c2b4e6d4/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 58,
  },
  {
    slug: 'artist-jador',
    name: 'Jador',
    description: 'Catalog Jador',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/d0f0a8d3df86e061f1e5385312b69642/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 59,
  },
  {
    slug: 'artist-georgiana-lobont',
    name: 'Georgiana Lobonț',
    description: 'Catalog Georgiana Lobonț',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/457fbe390df95647b60f8c21908bac3f/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 60,
  },
  {
    slug: 'artist-denisa',
    name: 'Denisa',
    description: 'Catalog Denisa',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/9275ca4d7f0038034f2a331b6d082c88/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 61,
  },
  {
    slug: 'artist-leo-de-la-rosiori',
    name: 'Leo de la Roșiori',
    description: 'Catalog Leo de la Roșiori',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/e5623ded079e03ad8efc636f14ba8cc4/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 62,
  },
  {
    slug: 'artist-adi-de-la-valcea',
    name: 'Adi de la Vâlcea',
    description: 'Catalog Adi de la Vâlcea',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/eaab20ba396efbf64476164c385532f9/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 63,
  },
  {
    slug: 'artist-liviu-guta',
    name: 'Liviu Guță',
    description: 'Catalog Liviu Guță',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/4ca5f03a48df428dd816eecb7ca85314/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 64,
  },
  {
    slug: 'artist-sorin-copilul-de-aur',
    name: 'Sorin Copilul de Aur',
    description: 'Catalog Sorin Copilul de Aur',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/1ab245e98de1f61e666ec73f2784748d/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 65,
  },
  {
    slug: 'artist-ionut-cercel',
    name: 'Ionuț Cercel',
    description: 'Catalog Ionuț Cercel',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/7627dfddb965f71074d0d2b3e3160237/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 66,
  },
  {
    slug: 'artist-nicu-paleru',
    name: 'Nicu Paleru',
    description: 'Catalog Nicu Paleru',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/5eb86f344039116b8f448d55acf5a35f/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 67,
  },
  {
    slug: 'artist-carmen-de-la-salciua',
    name: 'Carmen de la Sălciua',
    description: 'Catalog Carmen de la Sălciua',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/e5ef745a63373f4135553daded4ef06c/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 68,
  },
  {
    slug: 'artist-nikolas-sax',
    name: 'Nikolas Sax',
    description: 'Catalog Nikolas Sax',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/1bb302e93649eebccaeca5dc0d654de6/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 69,
  },
  {
    slug: 'artist-iuly-neamtu',
    name: 'Iuly Neamțu',
    description: 'Catalog Iuly Neamțu',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/801b017259e9a8d557dc2a9b23456254/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 70,
  },
  {
    slug: 'artist-culita-sterp',
    name: 'Culiță Sterp',
    description: 'Catalog Culiță Sterp',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/277ffc120c9b177faf41a076daf39c5d/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 71,
  },
  {
    slug: 'artist-jean-de-la-craiova',
    name: 'Jean de la Craiova',
    description: 'Catalog Jean de la Craiova',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/9b2c4ad94e2fb4195ac5f592b30d6791/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 72,
  },
  {
    slug: 'artist-babasha',
    name: 'Babasha',
    description: 'Catalog Babasha',
    category: 'artist',
    coverEmoji: '',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/cf1cad14faa16f0355dae877d61a5a45/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 73,
  },
];

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

const sqlite = new Database(resolveDbPath());
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

// Ensure schema migrations for incremental pipeline & artist portraits
const plCols = sqlite.prepare('PRAGMA table_info(playlists)').all() as Array<{ name: string }>;
if (!plCols.some((c) => c.name === 'cover_image_url')) {
  sqlite.exec('ALTER TABLE playlists ADD COLUMN cover_image_url TEXT');
}
const songCols = sqlite.prepare('PRAGMA table_info(songs)').all() as Array<{ name: string }>;
if (!songCols.some((c) => c.name === 'ai_filtered')) {
  sqlite.exec('ALTER TABLE songs ADD COLUMN ai_filtered INTEGER NOT NULL DEFAULT 0');
}
if (!songCols.some((c) => c.name === 'ai_classified')) {
  sqlite.exec('ALTER TABLE songs ADD COLUMN ai_classified INTEGER NOT NULL DEFAULT 0');
}
// Mark already-enriched historical songs as already audited by run3
sqlite.exec('UPDATE songs SET ai_filtered = 1 WHERE is_ai_enriched = 1 AND ai_filtered = 0');

const upsert = sqlite.prepare(`
  INSERT INTO playlists (slug, name, description, category, cover_emoji, cover_image_url, accent_color, sort_order)
  VALUES (@slug, @name, @description, @category, @coverEmoji, @coverImageUrl, @accentColor, @sortOrder)
  ON CONFLICT(slug) DO UPDATE SET
    name = excluded.name,
    description = excluded.description,
    category = excluded.category,
    cover_emoji = excluded.cover_emoji,
    cover_image_url = excluded.cover_image_url,
    accent_color = excluded.accent_color,
    sort_order = excluded.sort_order
`);

const keepSlugs = CURATED_ALBUMS.map((a) => a.slug);
const placeholders = keepSlugs.map(() => '?').join(',');

// Migrate existing semantic links before deleting old thematic slugs so zero prior AI work is lost!
const migratePairs: Array<[string, string]> = [
  ['nunta-si-botez', 'nunta'],
  ['de-petrecere', 'nunta'],
  ['duete-legendare', 'duete'],
  ['de-jale', 'dragoste'],
];

const tx = sqlite.transaction(() => {
  for (const alb of CURATED_ALBUMS) {
    upsert.run({ ...alb, coverImageUrl: alb.coverImageUrl ?? null });
  }

  const getPlId = sqlite.prepare('SELECT id FROM playlists WHERE slug = ?');
  const copyLinks = sqlite.prepare(`
    INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id)
    SELECT ?, song_id FROM playlist_songs WHERE playlist_id = ?
  `);

  for (const [oldSlug, newSlug] of migratePairs) {
    const oldRow = getPlId.get(oldSlug) as { id: number } | undefined;
    const newRow = getPlId.get(newSlug) as { id: number } | undefined;
    if (oldRow && newRow) {
      copyLinks.run(newRow.id, oldRow.id);
    }
  }

  sqlite.prepare(`DELETE FROM playlists WHERE slug NOT IN (${placeholders})`).run(...keepSlugs);
});
tx();

sqlite.pragma('wal_checkpoint(TRUNCATE)');
console.log(`✅ Seeded ${CURATED_ALBUMS.length} curated albums (6 Tematice, 4 Epoci, ${CURATED_ALBUMS.filter(a => a.category === 'artist').length} Artiști)!`);
sqlite.close();
