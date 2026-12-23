import {
  Calendar,
  Dices,
  Flame,
  ListChecks,
  Mic,
  Music,
  Quote,
  Scale,
  Star,
  Swords,
  VenetianMask,
  Zap,
} from 'lucide-react';
import type { RoundType } from '@regele/shared';

export type SabotageType = 'freeze' | 'hangover' | 'tax' | 'spam' | 'buddy' | 'target';

export interface ActiveSpamPopup {
  id: string;
  headline: string;
  subtitle: string;
  topPct: number;
  leftPct: number;
  rotateDeg: number;
  closeSide: 'left' | 'right';
}

export const SPAM_SLOTS: Array<{
  topPct: number;
  leftPct: number;
  rotateDeg: number;
  closeSide: 'left' | 'right';
}> = [
  { topPct: 12, leftPct: 5, rotateDeg: -3.5, closeSide: 'right' },
  { topPct: 52, leftPct: 13, rotateDeg: 3, closeSide: 'left' },
  { topPct: 28, leftPct: 16, rotateDeg: -2.5, closeSide: 'right' },
  { topPct: 68, leftPct: 4, rotateDeg: 4, closeSide: 'left' },
  { topPct: 20, leftPct: 7, rotateDeg: 2.5, closeSide: 'left' },
  { topPct: 42, leftPct: 4, rotateDeg: -4, closeSide: 'right' },
  { topPct: 60, leftPct: 15, rotateDeg: -2, closeSide: 'right' },
  { topPct: 16, leftPct: 14, rotateDeg: 3.5, closeSide: 'left' },
  { topPct: 36, leftPct: 10, rotateDeg: 2, closeSide: 'left' },
  { topPct: 64, leftPct: 9, rotateDeg: -3, closeSide: 'right' },
];

export const SPAM_HEADLINES = [
  'FĂRĂ NUMĂR!',
  'SĂ MOARĂ DUȘMANII!',
  'PENTRU ȘEFU’ BANILOR!',
  'DIN PARTEA NAȘULUI!',
  'SE ȘTIE VALOAREA!',
  'ARUNCĂ CU BANI!',
  'DEDICAȚIE SPECIALĂ!',
  'SĂ CÂNTE FORMAȚIA!',
  'DIN SUFLET ȘI VALOARE!',
  'LA MULȚI ANI, BOSS!',
];

export const SABOTAGE_META: Record<
  SabotageType,
  {
    title: string;
    pickerTitle: string;
    ctaLabel: string;
    accentBorder: string;
    accentBg: string;
    accentPill: string;
  }
> = {
  freeze: {
    title: 'Sechestru',
    pickerTitle: 'SECHESTRU · ALEGE ȚINTA',
    ctaLabel: 'Sechestru',
    accentBorder: 'border-slate-400/40 hover:border-slate-300',
    accentBg: 'bg-slate-900/55',
    accentPill: 'bg-slate-400/20 text-slate-100',
  },
  hangover: {
    title: 'Mahmureală',
    pickerTitle: 'MAHMUREALĂ · ALEGE ȚINTA',
    ctaLabel: 'Mahmureală',
    accentBorder: 'border-purple-400/35 hover:border-purple-300',
    accentBg: 'bg-purple-950/40',
    accentPill: 'bg-purple-400/20 text-purple-200',
  },
  tax: {
    title: 'Taxă de Rege',
    pickerTitle: 'TAXĂ DE REGE · ALEGE ȚINTA',
    ctaLabel: 'Taxează',
    accentBorder: 'border-[#F5C542]/40 hover:border-[#F5C542]',
    accentBg: 'bg-[#F5C542]/12',
    accentPill: 'bg-[#F5C542]/25 text-[#FCE38A]',
  },
  spam: {
    title: 'Fără Număr!',
    pickerTitle: 'FĂRĂ NUMĂR! · ALEGE ȚINTA',
    ctaLabel: 'Trimite',
    accentBorder: 'border-rose-400/40 hover:border-rose-300',
    accentBg: 'bg-rose-950/40',
    accentPill: 'bg-rose-400/20 text-rose-200',
  },
  buddy: {
    title: 'Frăție',
    pickerTitle: 'FRĂȚIE · ALEGE PARTENERUL',
    ctaLabel: 'Alege',
    accentBorder: 'border-amber-400/40 hover:border-amber-300',
    accentBg: 'bg-amber-950/40',
    accentPill: 'bg-amber-400/20 text-amber-200',
  },
  target: {
    title: 'Țintă Vie',
    pickerTitle: 'ȚINTĂ VIE · ALEGE RIVALUL',
    ctaLabel: 'Marchează',
    accentBorder: 'border-rose-400/45 hover:border-rose-300',
    accentBg: 'bg-rose-950/40',
    accentPill: 'bg-rose-400/20 text-rose-200',
  },
};

export function getRoundChallengeMeta(roundType: RoundType) {
  switch (roundType) {
    case 'song_options':
      return { title: 'Ghicește Piesa', placeholder: '', Icon: ListChecks };
    case 'artist_classic':
      return { title: 'Ghicește Artistul', placeholder: 'Numele artistului...', Icon: Mic };
    case 'artist_options':
      return { title: 'Ghicește Artistul', placeholder: '', Icon: Mic };
    case 'true_false':
      return { title: 'Adevărat sau Fals', placeholder: '', Icon: Scale };
    case 'year_slider':
      return { title: 'Ghicește Anul', placeholder: '', Icon: Calendar };
    case 'flash_options':
      return { title: 'Rundă Fulger', placeholder: '', Icon: Zap };
    case 'lyric_complete':
      return { title: 'Continuă Versul', placeholder: 'Scrie continuarea versului...', Icon: Quote };
    case 'song_rating':
      return { title: 'Nota Manelei', placeholder: '', Icon: Star };
    case 'song_duel':
      return { title: 'Duelul Manelelor', placeholder: '', Icon: Swords };
    case 'artist_unique_song':
      return { title: 'Numește o Manea', placeholder: 'Scrie o manea a artistului...', Icon: Flame };
    case 'party_roulette':
      return { title: 'Ruleta Norocului', placeholder: '', Icon: Dices };
    case 'bluff_lyric':
      return {
        title: 'Versul Fals',
        placeholder: 'Inventează o continuare credibilă...',
        Icon: VenetianMask,
      };
    case 'bluff_title':
      return {
        title: 'Titlul Fals',
        placeholder: 'Inventează un titlu fals de manea...',
        Icon: VenetianMask,
      };
    case 'song_classic':
    default:
      return { title: 'Ghicește Piesa', placeholder: 'Numele piesei...', Icon: Music };
  }
}
