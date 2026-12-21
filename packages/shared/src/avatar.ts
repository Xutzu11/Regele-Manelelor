export type AvatarGender = 'm' | 'f';

export interface AvatarConfig {
  gender: AvatarGender;
  skin: number;      // 0..4
  hair: number;      // m: 0..34 (35), f: 0..22 (23)
  accessory: number; // 0..34 (35)
  outfit: number;    // m: 0..32 (33), f: 0..20 (21)
}

export interface SkinToneOption {
  id: number;
  label: string;
  base: string;
  shade: string;
  blush: string;
}

export const AVATAR_SKIN_TONES: SkinToneOption[] = [
  { id: 0, label: 'Deschis', base: '#FDE0C6', shade: '#E6B894', blush: '#F4978E' },
  { id: 1, label: 'Cald', base: '#F1C199', shade: '#D49A6E', blush: '#E58A7E' },
  { id: 2, label: 'Bronzat', base: '#D69564', shade: '#B57444', blush: '#CE7365' },
  { id: 3, label: 'Măsliniu', base: '#AA6B3E', shade: '#874D27', blush: '#B05B4B' },
  { id: 4, label: 'Închis', base: '#704124', shade: '#512B14', blush: '#8A4435' },
];

export const AVATAR_HAIR_STYLES: Record<AvatarGender, Array<{ id: number; label: string }>> = {
  m: [
    { id: 0, label: 'Fade Clasic' },
    { id: 1, label: 'Gel Slick' },
    { id: 2, label: 'Tuns Zero' },
    { id: 3, label: 'Șapcă Lux' },
    { id: 4, label: 'Creț Modern' },
    { id: 5, label: 'Blond VIP' },
    { id: 6, label: 'Fade + Barbă' },
    { id: 7, label: 'Păr Lung' },
    { id: 8, label: 'Mustață Boss' },
    { id: 9, label: 'Pălărie Mafia' },
    { id: 10, label: 'Bandană 24K' },
    { id: 11, label: 'Creastă Gel' },
    { id: 12, label: 'Căciulă Lux' },
    { id: 13, label: 'Grizonat + Cioc' },
    { id: 14, label: 'Coc Modern' },
    // — Colecția Baron —
    { id: 15, label: 'Bucle Salam' },
    { id: 16, label: 'Fade cu Linii' },
    { id: 17, label: 'Mullet Anii ’90' },
    { id: 18, label: 'Țepi cu Șuvițe' },
    { id: 19, label: 'Vișiniu Gel' },
    { id: 20, label: 'Șuviță Platinată' },
    { id: 21, label: 'Snapback Aur' },
    { id: 22, label: 'Pălărie Panama' },
    { id: 23, label: 'Căciulă Astrahan' },
    { id: 24, label: 'Durag Mătase' },
    { id: 25, label: 'Barbă de Boier' },
    { id: 26, label: 'Perciuni Lăutar' },
    { id: 27, label: 'Chel + Tatuaj' },
    { id: 28, label: 'Cornrows' },
    { id: 29, label: 'Albastru Electric' },
    { id: 30, label: 'Pompadour + Barbă' },
    { id: 31, label: 'Cowboy + Barbă' },
    { id: 32, label: 'Argintiu + Mustață' },
    { id: 33, label: 'Dreadlocks 24K' },
    { id: 34, label: 'Undercut Auriu' },
  ],
  f: [
    { id: 0, label: 'Lung Negru' },
    { id: 1, label: 'Bucle Aurii' },
    { id: 2, label: 'Blond Platinat' },
    { id: 3, label: 'Coadă Înaltă' },
    { id: 4, label: 'Bob Glam' },
    { id: 5, label: 'Roșcat Foc' },
    { id: 6, label: 'Coc Regal' },
    { id: 7, label: 'Roz Ombre' },
    { id: 8, label: 'Două Cozi Aur' },
    { id: 9, label: 'Beretă Divă' },
    // — Colecția Baron —
    { id: 10, label: 'Valuri Hollywood' },
    { id: 11, label: 'Bob Platinat' },
    { id: 12, label: 'Coc cu Diademă' },
    { id: 13, label: 'Mov Lavandă' },
    { id: 14, label: 'Cozi Împletite' },
    { id: 15, label: 'Coadă cu Fundă' },
    { id: 16, label: 'Cleopatra' },
    { id: 17, label: 'Bucle Afro Glam' },
    { id: 18, label: 'Batic Lux' },
    { id: 19, label: 'Pălărie Divă' },
    { id: 20, label: 'Valuri Cupru' },
    { id: 21, label: 'Bucle Bentiță 24K' },
    { id: 22, label: 'Șapcă Divă 24K' },
  ],
};

export const AVATAR_ACCESSORIES: Array<{ id: number; label: string }> = [
  { id: 0, label: 'Fără' },
  { id: 1, label: 'Aviator 24K' },
  { id: 2, label: 'Ochelari Lux' },
  { id: 3, label: 'Ochelari VIP' },
  { id: 4, label: 'Diamante' },
  { id: 5, label: 'Piercing Aur' },
  { id: 6, label: 'Ochelari Club' },
  { id: 7, label: 'Combo Boss' },
  { id: 8, label: 'Trabuc' },
  { id: 9, label: 'Ochelari $' },
  { id: 10, label: '500€ Flex' },
  { id: 11, label: 'Oglindă 24K' },
  { id: 12, label: 'Monoclu 24K' },
  { id: 13, label: 'Căști 24K' },
  { id: 14, label: 'Tatuaj + Albastru' },
  // — Colecția Baron —
  { id: 15, label: 'Ochelari Inimă' },
  { id: 16, label: 'Ochelari Cartier' },
  { id: 17, label: 'Grillz Aur' },
  { id: 18, label: 'Ochelari Albi XL' },
  { id: 19, label: 'Creole Mari' },
  { id: 20, label: 'Evantai 100$' },
  { id: 21, label: 'Ochelari Toxic' },
  { id: 22, label: 'Tatuaje Față' },
  { id: 23, label: 'Microfon 24K' },
  { id: 24, label: 'Ochelari Rubin' },
  { id: 25, label: 'Lanț Nas' },
  { id: 26, label: 'Telefon de Aur' },
  { id: 27, label: 'Ochelari Cat-Eye' },
  { id: 28, label: 'Mască Venețiană' },
  { id: 29, label: 'Combo Baron' },
  { id: 30, label: 'Ochelari Pixel' },
  { id: 31, label: 'Trandafir în Gură' },
  { id: 32, label: 'Ochelari Flacără' },
  { id: 33, label: 'Șampanie VIP' },
  { id: 34, label: 'Cercei Cruce 24K' },
];

export const AVATAR_OUTFITS: Record<AvatarGender, Array<{ id: number; label: string }>> = {
  m: [
    { id: 0, label: 'Cămașă + Lanț 24K' },
    { id: 1, label: 'Sacou Revere Aur' },
    { id: 2, label: 'Baroc Versace' },
    { id: 3, label: 'Blană + Dolar $' },
    { id: 4, label: 'Albă + 3 Lanțuri' },
    { id: 5, label: 'Trening Aur' },
    { id: 6, label: 'Piele + Cruce' },
    { id: 7, label: 'Catifea Regală' },
    { id: 8, label: 'Tricou 500€' },
    { id: 9, label: 'Cămașă Leopard' },
    { id: 10, label: 'Costum Alb Naș' },
    { id: 11, label: 'Hanorac + Coroană' },
    { id: 12, label: 'Mătase 24K' },
    { id: 13, label: 'Vestă Lăutar' },
    { id: 14, label: 'Cămașă Dubai' },
    // — Colecția Baron —
    { id: 15, label: 'Puffer 24K' },
    { id: 16, label: 'Satin Albastru Regal' },
    { id: 17, label: 'Costum Roz Miami' },
    { id: 18, label: 'Tricou REGE' },
    { id: 19, label: 'Maiou + Diamant' },
    { id: 20, label: 'Cămașă Zebra' },
    { id: 21, label: 'Trening Roșu' },
    { id: 22, label: 'Monogram Maro' },
    { id: 23, label: 'Costum Smarald' },
    { id: 24, label: 'Blană Albă Baron' },
    { id: 25, label: 'Paiete Argintii' },
    { id: 26, label: 'Ie de Lăutar' },
    { id: 27, label: 'Cămașă cu Dolari' },
    { id: 28, label: 'Varsity Coroană' },
    { id: 29, label: 'Mantie Regală' },
    { id: 30, label: 'Hanorac BO$$' },
    { id: 31, label: 'Geacă Vultur 24K' },
    { id: 32, label: 'Cămașă Trandafir' },
  ],
  f: [
    { id: 0, label: 'Rochie + Diamante' },
    { id: 1, label: 'Blană Divă' },
    { id: 2, label: 'Paiete 24K' },
    { id: 3, label: 'Rochie Roșie' },
    { id: 4, label: 'Baroc Versace' },
    { id: 5, label: 'Glam Leopard' },
    { id: 6, label: 'Sacou Fucsia' },
    { id: 7, label: 'Rochie Smarald' },
    { id: 8, label: 'Trening Catifea' },
    { id: 9, label: 'Lux 500€' },
    // — Colecția Baron —
    { id: 10, label: 'Paiete Argintii' },
    { id: 11, label: 'Corset Roz + Perle' },
    { id: 12, label: 'Albastru Regal' },
    { id: 13, label: 'Sacou Alb Boss' },
    { id: 14, label: 'Top Zebra' },
    { id: 15, label: 'Boa de Pene' },
    { id: 16, label: 'Geacă Piele + Aur' },
    { id: 17, label: 'Salbă de Galbeni' },
    { id: 18, label: 'Roz Neon' },
    { id: 19, label: 'Mantie de Regină' },
    { id: 20, label: 'Rochie Trandafir' },
  ],
};

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  gender: 'm',
  skin: 1,
  hair: 0,
  accessory: 1,
  outfit: 0,
};

export const DEFAULT_AVATAR_CODE = 'av1:m:1:0:1:0';

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function encodeAvatar(config: AvatarConfig): string {
  const g: AvatarGender = config.gender === 'f' ? 'f' : 'm';
  const skin = clampInt(config.skin, 0, AVATAR_SKIN_TONES.length - 1);
  const hair = clampInt(config.hair, 0, AVATAR_HAIR_STYLES[g].length - 1);
  const acc = clampInt(config.accessory, 0, AVATAR_ACCESSORIES.length - 1);
  const outfit = clampInt(config.outfit, 0, AVATAR_OUTFITS[g].length - 1);
  return `av1:${g}:${skin}:${hair}:${acc}:${outfit}`;
}

export function parseAvatar(raw: string | null | undefined): AvatarConfig {
  if (!raw || !raw.startsWith('av1:')) {
    let hash = 0;
    const str = raw || 'rege';
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    const g: AvatarGender = hash % 5 === 0 ? 'f' : 'm';
    return {
      gender: g,
      skin: hash % AVATAR_SKIN_TONES.length,
      hair: (hash >> 2) % AVATAR_HAIR_STYLES[g].length,
      accessory: (hash >> 4) % AVATAR_ACCESSORIES.length,
      outfit: (hash >> 6) % AVATAR_OUTFITS[g].length,
    };
  }

  const parts = raw.split(':');
  const gender: AvatarGender = parts[1] === 'f' ? 'f' : 'm';
  return {
    gender,
    skin: clampInt(Number(parts[2]), 0, AVATAR_SKIN_TONES.length - 1),
    hair: clampInt(Number(parts[3]), 0, AVATAR_HAIR_STYLES[gender].length - 1),
    accessory: clampInt(Number(parts[4]), 0, AVATAR_ACCESSORIES.length - 1),
    outfit: clampInt(Number(parts[5]), 0, AVATAR_OUTFITS[gender].length - 1),
  };
}

export function randomAvatar(gender?: AvatarGender): AvatarConfig {
  const g: AvatarGender = gender ?? (Math.random() < 0.5 ? 'm' : 'f');
  return {
    gender: g,
    skin: Math.floor(Math.random() * AVATAR_SKIN_TONES.length),
    hair: Math.floor(Math.random() * AVATAR_HAIR_STYLES[g].length),
    accessory: Math.floor(Math.random() * AVATAR_ACCESSORIES.length),
    outfit: Math.floor(Math.random() * AVATAR_OUTFITS[g].length),
  };
}
