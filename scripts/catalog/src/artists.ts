export interface SeedArtist {
  name: string;
  slug: string;
  defaultEra: '90s' | '2000s' | '2010s' | '2020s';
  createArtistPlaylist?: boolean;
  emoji?: string;
}

export const SEED_ARTISTS: SeedArtist[] = [
  // Legends & 2000s Golden Era
  { name: 'Florin Salam', slug: 'florin-salam', defaultEra: '2010s', createArtistPlaylist: true, emoji: '👑' },
  { name: 'Nicolae Guta', slug: 'nicolae-guta', defaultEra: '2000s', createArtistPlaylist: true, emoji: '🎤' },
  { name: 'Adrian Minune', slug: 'adrian-minune', defaultEra: '2000s', createArtistPlaylist: true, emoji: '💎' },
  { name: 'Vali Vijelie', slug: 'vali-vijelie', defaultEra: '2000s', createArtistPlaylist: true, emoji: '🥂' },
  { name: 'Sorin Copilul de Aur', slug: 'sorin-copilul-de-aur', defaultEra: '2000s', createArtistPlaylist: true, emoji: '✨' },
  { name: 'Liviu Guta', slug: 'liviu-guta', defaultEra: '2000s', createArtistPlaylist: true, emoji: '🔥' },
  { name: 'Denisa', slug: 'denisa', defaultEra: '2010s', createArtistPlaylist: true, emoji: '🌹' },
  { name: 'Costi Ionita', slug: 'costi-ionita', defaultEra: '2000s' },
  { name: 'Jean de la Craiova', slug: 'jean-de-la-craiova', defaultEra: '2000s', createArtistPlaylist: true, emoji: '🎺' },
  { name: 'Adi de la Valcea', slug: 'adi-de-la-valcea', defaultEra: '2000s' },
  { name: 'Laura Vass', slug: 'laura-vass', defaultEra: '2000s' },
  { name: 'Babi Minune', slug: 'babi-minune', defaultEra: '2010s' },
  { name: 'Ionut Cercel', slug: 'ionut-cercel', defaultEra: '2000s' },
  { name: 'Liviu Pustiu', slug: 'liviu-pustiu', defaultEra: '2000s' },
  { name: 'Mr. Juve', slug: 'mr-juve', defaultEra: '2000s' },
  { name: 'Susanu', slug: 'susanu', defaultEra: '2010s' },
  { name: 'Florin Peste', slug: 'florin-peste', defaultEra: '2000s' },
  { name: 'Nek', slug: 'nek', defaultEra: '2010s' },
  { name: 'Cristian Rizescu', slug: 'cristian-rizescu', defaultEra: '2000s' },
  { name: 'Cristi Dules', slug: 'cristi-dules', defaultEra: '2000s' },
  { name: 'Carmen Serban', slug: 'carmen-serban', defaultEra: '90s' },
  { name: 'Dan Armeanca', slug: 'dan-armeanca', defaultEra: '90s' },
  { name: 'Nicu Paleru', slug: 'nicu-paleru', defaultEra: '2000s' },
  { name: 'Stana Izbasa', slug: 'stana-izbasa', defaultEra: '2000s' },
  { name: 'Asu', slug: 'asu', defaultEra: '2010s' },
  { name: 'Claudia', slug: 'claudia', defaultEra: '2010s' },
  { name: 'Stefan de la Barbulesti', slug: 'stefan-de-la-barbulesti', defaultEra: '2000s' },
  { name: 'Blondu de la Timisoara', slug: 'blondu-de-la-timisoara', defaultEra: '2010s' },
  { name: 'Printesa de Aur', slug: 'printesa-de-aur', defaultEra: '2010s' },
  { name: 'Play AJ', slug: 'play-aj', defaultEra: '2000s' },
  { name: 'Florinel si Ioana', slug: 'florinel-si-ioana', defaultEra: '2000s' },

  // Modern & Trapanele (2015 - 2026)
  { name: 'Tzanca Uraganu', slug: 'tzanca-uraganu', defaultEra: '2020s', createArtistPlaylist: true, emoji: '🌪️' },
  { name: 'Bogdan DLP', slug: 'bogdan-dlp', defaultEra: '2020s', createArtistPlaylist: true, emoji: '💸' },
  { name: 'Dani Mocanu', slug: 'dani-mocanu', defaultEra: '2020s', createArtistPlaylist: true, emoji: '🦁' },
  { name: 'Luis Gabriel', slug: 'luis-gabriel', defaultEra: '2020s', createArtistPlaylist: true, emoji: '💍' },
  { name: 'Costel Biju', slug: 'costel-biju', defaultEra: '2020s', createArtistPlaylist: true, emoji: '⚡' },
  { name: 'Jador', slug: 'jador', defaultEra: '2020s', createArtistPlaylist: true, emoji: '🔥' },
  { name: 'Leo de la Rosiori', slug: 'leo-de-la-rosiori', defaultEra: '2020s', createArtistPlaylist: true, emoji: '🎻' },
  { name: 'Babasha', slug: 'babasha', defaultEra: '2020s', createArtistPlaylist: true, emoji: '🌟' },
  { name: 'Nikolas Sax', slug: 'nikolas-sax', defaultEra: '2020s' },
  { name: 'Carmen de la Salciua', slug: 'carmen-de-la-salciua', defaultEra: '2020s', createArtistPlaylist: true, emoji: '💃' },
  { name: 'Culita Sterp', slug: 'culita-sterp', defaultEra: '2020s' },
  { name: 'Georgiana Lobont', slug: 'georgiana-lobont', defaultEra: '2020s' },
  { name: 'Armin Nicoara', slug: 'armin-nicoara', defaultEra: '2020s' },
  { name: 'Iuly Neamtu', slug: 'iuly-neamtu', defaultEra: '2020s' },
  { name: 'Lele', slug: 'lele', defaultEra: '2020s' },
  { name: 'Alex Pustiu', slug: 'alex-pustiu', defaultEra: '2020s' },
  { name: 'Edy Talent', slug: 'edy-talent', defaultEra: '2020s' },
  { name: 'Florin Cercel', slug: 'florin-cercel', defaultEra: '2020s' },
  { name: 'Narcis de la Barbulesti', slug: 'narcis-de-la-barbulesti', defaultEra: '2020s' },
  { name: 'Cocos de la Calarasi', slug: 'cocos-de-la-calarasi', defaultEra: '2020s' },
];

export const DEEZER_MANELE_PLAYLIST_IDS = [
  '1598819795', // Manele (469 tracks)
  '9399548322', // MANELE (241 tracks)
  '12439092183', // manele (56 tracks)
];

export interface PlaylistDef {
  slug: string;
  name: string;
  description: string;
  category: 'era' | 'artist' | 'mood' | 'curated';
  coverEmoji: string;
  accentColor: string;
  sortOrder: number;
}

export const CORE_PLAYLISTS: PlaylistDef[] = [
  {
    slug: 'hituri-all-time',
    name: 'Hituri All-Time',
    description: 'Cele mai ascultate și cunoscute manele din toate timpurile',
    category: 'curated',
    coverEmoji: '🔥',
    accentColor: '#F59E0B',
    sortOrder: 10,
  },
  {
    slug: 'manele-90s',
    name: 'Manele ’90 — Old School',
    description: 'Clasicele autentice de casetă și începuturile genului',
    category: 'era',
    coverEmoji: '📼',
    accentColor: '#D97706',
    sortOrder: 20,
  },
  {
    slug: 'manele-2000s',
    name: 'Manele 2000s — Epoca de Aur',
    description: 'Aur curat din anii 2000: Chef de chef, Așa sunt zilele mele și clasicele nemuritoare',
    category: 'era',
    coverEmoji: '💿',
    accentColor: '#F5C542',
    sortOrder: 21,
  },
  {
    slug: 'manele-2010s',
    name: 'Manele 2010s — Club & Lux',
    description: 'Hiturile de club și petreceri din deceniul 2010–2019',
    category: 'era',
    coverEmoji: '🪩',
    accentColor: '#E11D74',
    sortOrder: 22,
  },
  {
    slug: 'manele-2020s',
    name: 'Manele Noi & Trapanele',
    description: 'Valul nou 2020+: Tzanca, Bogdan DLP, Luis Gabriel, Babasha, Costel Biju',
    category: 'era',
    coverEmoji: '⚡',
    accentColor: '#A855F7',
    sortOrder: 23,
  },
  {
    slug: 'de-petrecere',
    name: 'De Petrecere & Chef',
    description: 'Piese de ridicat toată masa în picioare',
    category: 'mood',
    coverEmoji: '🍾',
    accentColor: '#FBBF24',
    sortOrder: 30,
  },
  {
    slug: 'de-jale',
    name: 'De Jale & Inimă Albastră',
    description: 'Manele de suflet, dor, lacrimi și dragoste',
    category: 'mood',
    coverEmoji: '💔',
    accentColor: '#EC4899',
    sortOrder: 31,
  },
];
