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
  // Curated & Vibe Albums
  {
    slug: 'hituri-all-time',
    name: 'Hituri All-Time',
    description: 'Cele mai celebre manele pe care le știe toată România, indiferent de generație',
    category: 'curated',
    coverEmoji: '🔥',
    accentColor: '#F59E0B',
    sortOrder: 10,
  },
  {
    slug: 'de-petrecere',
    name: 'De Petrecere & Chef',
    description: 'Piese de ridicat toată masa în picioare, chef și voie bună',
    category: 'mood',
    coverEmoji: '🍾',
    accentColor: '#FBBF24',
    sortOrder: 15,
  },
  {
    slug: 'de-jale',
    name: 'De Jale & Inimă Albastră',
    description: 'Manele de suflet, dor, lacrimi, dragoste și dezamăgire',
    category: 'mood',
    coverEmoji: '💔',
    accentColor: '#EC4899',
    sortOrder: 16,
  },
  {
    slug: 'bani-lux-dusmani',
    name: 'Bani, Lux & Dușmani',
    description: 'Valoare, șmecherie, dușmani, dolari, mașini și opulență 24K',
    category: 'mood',
    coverEmoji: '💸',
    accentColor: '#F5C542',
    sortOrder: 17,
  },
  {
    slug: 'nunta-si-botez',
    name: 'Nuntă & Botez (Pe Mese!)',
    description: 'Clasicele nelipsite de la orice nuntă, botez sau petrecere de familie',
    category: 'mood',
    coverEmoji: '💍',
    accentColor: '#FDE047',
    sortOrder: 18,
  },
  {
    slug: 'duete-legendare',
    name: 'Duete & Colaborări Legendare',
    description: 'Cele mai tari feat-uri și combinații: Guță & Denisa, Salam & Minune, Tzanca & Biju',
    category: 'curated',
    coverEmoji: '🎙️',
    accentColor: '#C084FC',
    sortOrder: 19,
  },
  {
    slug: 'trapanele',
    name: 'Trapanele & Valul Nou',
    description: 'Bass greu, trap-manele și hituri virale de club & TikTok',
    category: 'curated',
    coverEmoji: '⚡',
    accentColor: '#A855F7',
    sortOrder: 20,
  },

  // Time Periods (4 Decades)
  {
    slug: 'manele-90s',
    name: 'Manele ’90 — Old School',
    description: 'Clasicele autentice de casetă și începuturile genului (1990–1999)',
    category: 'era',
    coverEmoji: '📼',
    accentColor: '#D97706',
    sortOrder: 30,
  },
  {
    slug: 'manele-2000s',
    name: 'Manele 2000s — Epoca de Aur',
    description: 'Aur curat din anii 2000–2009: Așa sunt zilele mele, Chef de chef, Of viața mea',
    category: 'era',
    coverEmoji: '💿',
    accentColor: '#F5C542',
    sortOrder: 31,
  },
  {
    slug: 'manele-2010s',
    name: 'Manele 2010s — Club & Lux',
    description: 'Hiturile de club și petreceri din deceniul 2010–2019: Saint Tropez, Zâna mea',
    category: 'era',
    coverEmoji: '🪩',
    accentColor: '#E11D74',
    sortOrder: 32,
  },
  {
    slug: 'manele-2020s',
    name: 'Manele 2020s — Hituri Noi',
    description: 'Cele mai noi piese (2020–2026): Toate diamantele, Păi naa, Iahturi Limuzine',
    category: 'era',
    coverEmoji: '🚀',
    accentColor: '#8B5CF6',
    sortOrder: 33,
  },

  // Top 8 Iconic Artists (4 Legends + 4 Modern Kings) — with official portrait photos
  {
    slug: 'artist-florin-salam',
    name: 'Florin Salam',
    description: 'Regele — cele mai tari piese semnate Florin Salam',
    category: 'artist',
    coverEmoji: '👑',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/a3c2987c6eed0ef02dca344b6c9a4465/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 50,
  },
  {
    slug: 'artist-nicolae-guta',
    name: 'Nicolae Guță',
    description: 'Legenda manelelor — catalogul lui Nicolae Guță',
    category: 'artist',
    coverEmoji: '🎤',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/770136768795b29be22f27fe2fa8f275/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 51,
  },
  {
    slug: 'artist-adrian-minune',
    name: 'Adrian Minune',
    description: 'Clasicii nemuritori semnați Adrian Copilul Minune',
    category: 'artist',
    coverEmoji: '💎',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/7415a8acaefb3322fa53bb336c67ace0/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 52,
  },
  {
    slug: 'artist-tzanca-uraganu',
    name: 'Tzanca Uraganu',
    description: 'Uraganul hiturilor moderne — Tzanca Uraganu',
    category: 'artist',
    coverEmoji: '🌪️',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/c3e9ae7037992ee7930d0b3fe1683948/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 53,
  },
  {
    slug: 'artist-vali-vijelie',
    name: 'Vali Vijelie',
    description: 'Chef, petrecere și clasice de la Vali Vijelie',
    category: 'artist',
    coverEmoji: '🥂',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/41947cfcc578dd6746e6f6913d829602/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 54,
  },
  {
    slug: 'artist-bogdan-dlp',
    name: 'Bogdan DLP',
    description: 'Hiturile de top ale lui Bogdan de la Ploiești',
    category: 'artist',
    coverEmoji: '🕶️',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/5102e560d8e013ff94531cb2c6191062/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 55,
  },
  {
    slug: 'artist-dani-mocanu',
    name: 'Dani Mocanu',
    description: 'Stilul inconfundabil Dani Mocanu',
    category: 'artist',
    coverEmoji: '🦁',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/ad21548c6443f7e778736f9f63baf434/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 56,
  },
  {
    slug: 'artist-luis-gabriel',
    name: 'Luis Gabriel',
    description: 'Toate diamantele și hiturile lui Luis Gabriel',
    category: 'artist',
    coverEmoji: '✨',
    coverImageUrl: 'https://cdn-images.dzcdn.net/images/artist/946bcc0d14abeb2dbb7d1a10a7148b3d/250x250-000000-80-0-0.jpg',
    accentColor: '#F5C542',
    sortOrder: 57,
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

const plCols = sqlite.prepare('PRAGMA table_info(playlists)').all() as Array<{ name: string }>;
if (!plCols.some((c) => c.name === 'cover_image_url')) {
  sqlite.exec('ALTER TABLE playlists ADD COLUMN cover_image_url TEXT');
}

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

const tx = sqlite.transaction(() => {
  sqlite.prepare(`DELETE FROM playlists WHERE slug NOT IN (${placeholders})`).run(...keepSlugs);
  for (const alb of CURATED_ALBUMS) {
    upsert.run({ ...alb, coverImageUrl: alb.coverImageUrl ?? null });
  }
});
tx();

console.log(`✅ Seeded ${CURATED_ALBUMS.length} curated albums in playlists table!`);
sqlite.close();
