export type AvatarGender = 'm' | 'f';

export interface AvatarConfig {
  gender: AvatarGender;
  skin: number;      // 0..4
  hair: number;      // 0..7
  accessory: number; // 0..7
  outfit: number;    // 0..9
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
  const hair = clampInt(config.hair, 0, 7);
  const acc = clampInt(config.accessory, 0, AVATAR_ACCESSORIES.length - 1);
  const outfit = clampInt(config.outfit, 0, 9);
  return `av1:${g}:${skin}:${hair}:${acc}:${outfit}`;
}

export function parseAvatar(raw: string | null | undefined): AvatarConfig {
  if (!raw || !raw.startsWith('av1:')) {
    // Deterministic conversion for legacy emoji avatars so old sessions still look distinct
    let hash = 0;
    const str = raw || 'rege';
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return {
      gender: hash % 5 === 0 ? 'f' : 'm',
      skin: hash % AVATAR_SKIN_TONES.length,
      hair: (hash >> 2) % 8,
      accessory: (hash >> 4) % AVATAR_ACCESSORIES.length,
      outfit: (hash >> 6) % 10,
    };
  }

  const parts = raw.split(':');
  const gender: AvatarGender = parts[1] === 'f' ? 'f' : 'm';
  return {
    gender,
    skin: clampInt(Number(parts[2]), 0, AVATAR_SKIN_TONES.length - 1),
    hair: clampInt(Number(parts[3]), 0, 7),
    accessory: clampInt(Number(parts[4]), 0, AVATAR_ACCESSORIES.length - 1),
    outfit: clampInt(Number(parts[5]), 0, 9),
  };
}

export function randomAvatar(gender?: AvatarGender): AvatarConfig {
  const g: AvatarGender = gender ?? (Math.random() < 0.5 ? 'm' : 'f');
  return {
    gender: g,
    skin: Math.floor(Math.random() * AVATAR_SKIN_TONES.length),
    hair: Math.floor(Math.random() * 8),
    accessory: Math.floor(Math.random() * AVATAR_ACCESSORIES.length),
    outfit: Math.floor(Math.random() * 10),
  };
}
