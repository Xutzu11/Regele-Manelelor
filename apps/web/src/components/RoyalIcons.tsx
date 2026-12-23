import {
  AudioLines,
  Award,
  Disc3,
  Flame,
  Headphones,
  Heart,
  Mic2,
  Music2,
  PartyPopper,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';

interface PlaylistIconProps {
  slug: string;
  name: string;
  coverImageUrl?: string | null;
  large?: boolean;
}

/**
 * Luxury 24K Gold / Dark-Velvet vector icons for albums & playlists (zero system emojis).
 * - Artists: real circular Deezer portrait
 * - Eras: authentic decade music medium (Cassette -> CD -> Headphones -> Waveform, zero repeated year text)
 * - Themes: bespoke 24K gold emblems inside dark-velvet medallions
 */
export function PlaylistIcon({ slug, name, coverImageUrl, large = false }: PlaylistIconProps) {
  const boxSize = large ? 'h-12 w-12' : 'h-9 w-9';

  if (coverImageUrl) {
    return (
      <img
        src={coverImageUrl}
        alt={name}
        loading="lazy"
        className={`${boxSize} shrink-0 rounded-full border border-[#F5C542]/60 object-cover shadow-sm`}
      />
    );
  }

  // Hero 24K Royal Crown for "Toate Piesele"
  if (slug === 'toate-piesele') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/65 bg-gradient-to-br from-[#F5C542]/28 via-[#C98A12]/16 to-[#140A24] shadow-[0_0_20px_rgba(245,197,66,0.28)]`}
      >
        <svg viewBox="0 0 120 58" className={large ? 'w-8 h-auto' : 'w-6 h-auto'} aria-hidden="true">
          <defs>
            <linearGradient id="pl-crown-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF8D6" />
              <stop offset="45%" stopColor="#F5C542" />
              <stop offset="100%" stopColor="#B87A0E" />
            </linearGradient>
          </defs>
          <path
            d="M16 42 L10 18 Q24 30 32 28 Q38 19 42 13 Q50 28 54 26 Q58 15 60 9 Q62 15 66 26 Q70 28 78 13 Q82 19 88 28 Q96 30 110 18 L104 42 Q60 49 16 42 Z"
            fill="url(#pl-crown-gold)"
          />
          <path d="M18 45 Q60 52 102 45 L99 52 Q60 58 21 52 Z" fill="url(#pl-crown-gold)" />
          <circle cx="60" cy="7" r="4" fill="#FFFDF0" />
        </svg>
      </span>
    );
  }

  // Era Icons (music medium per decade — NO year digits so there's zero repetition!)
  if (slug === 'manele-90s') {
    // Classic Retro Audio Cassette Tape SVG
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-500/20 to-[#140A24] text-[#FCE38A]`}
      >
        <svg viewBox="0 0 28 22" className="h-5 w-6" fill="none" aria-hidden="true">
          <rect x="1.5" y="2.5" width="25" height="17" rx="3" stroke="#F5C542" strokeWidth="1.7" />
          <rect x="5" y="5.5" width="18" height="7" rx="1.5" stroke="#FCE38A" strokeOpacity="0.65" strokeWidth="1.2" />
          <circle cx="9.5" cy="9" r="2.2" stroke="#F5C542" strokeWidth="1.5" />
          <circle cx="18.5" cy="9" r="2.2" stroke="#F5C542" strokeWidth="1.5" />
          <path d="M7.5 19.5 L9.5 15.5 H18.5 L20.5 19.5" stroke="#F5C542" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (slug === 'manele-2000s') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/50 bg-gradient-to-br from-[#F5C542]/24 to-[#140A24] text-[#FCE38A]`}
      >
        <Disc3 className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'manele-2010s') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-pink-400/45 bg-gradient-to-br from-pink-500/20 to-[#140A24] text-pink-200`}
      >
        <Headphones className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'manele-2020s') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-violet-400/45 bg-gradient-to-br from-violet-500/22 to-[#140A24] text-violet-200`}
      >
        <AudioLines className="h-5 w-5" />
      </span>
    );
  }

  // Thematic Icons (6 curated luxury emblems)
  if (slug === 'nunta' || slug === 'nunta-si-botez' || slug === 'de-petrecere') {
    // Intertwined 24K Gold Wedding/Party Rings SVG
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/50 bg-gradient-to-br from-[#F5C542]/22 to-[#140A24]`}
      >
        <svg viewBox="0 0 28 24" className="h-5 w-6" fill="none" aria-hidden="true">
          <circle cx="10.5" cy="13.5" r="6" stroke="#FCE38A" strokeWidth="1.9" />
          <circle cx="17.5" cy="13.5" r="6" stroke="#F5C542" strokeWidth="1.9" />
          <polygon points="10.5,4.2 12.6,6.8 10.5,8.4 8.4,6.8" fill="#FFF4C2" />
        </svg>
      </span>
    );
  }

  if (slug === 'club') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/45 bg-gradient-to-br from-fuchsia-500/22 to-[#140A24] text-fuchsia-200`}
      >
        <Sparkles className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'lautaresti') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-amber-500/45 bg-gradient-to-br from-amber-600/22 to-[#140A24] text-amber-200`}
      >
        <Music2 className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'trapanele') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-purple-400/50 bg-gradient-to-br from-purple-500/25 to-[#140A24] text-purple-200`}
      >
        <Zap className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'duete' || slug === 'duete-legendare') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-sky-400/45 bg-gradient-to-br from-sky-500/20 to-[#140A24] text-sky-200`}
      >
        <Mic2 className="h-5 w-5" />
      </span>
    );
  }

  if (slug === 'dragoste' || slug === 'de-jale') {
    return (
      <span
        className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-rose-400/45 bg-gradient-to-br from-rose-500/22 to-[#140A24] text-rose-200`}
      >
        <Heart className="h-5 w-5" />
      </span>
    );
  }

  return (
    <span
      className={`${boxSize} flex shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/40 bg-[#F5C542]/14 text-[#FCE38A]`}
    >
      <Music2 className="h-5 w-5" />
    </span>
  );
}

/**
 * Luxury 24K gold circular icon medallions for Podium awards (zero emojis).
 */
export function AwardIcon({ title }: { title: string }) {
  const lower = title.toLowerCase();
  if (lower.includes('deget') || lower.includes('rapid')) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F5C542]/55 bg-gradient-to-br from-[#F5C542]/28 to-[#160B26] text-[#FCE38A] shadow-sm">
        <Zap className="h-4.5 w-4.5" />
      </span>
    );
  }
  if (lower.includes('neoprit') || lower.includes('serie')) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-orange-400/55 bg-gradient-to-br from-orange-500/25 to-[#160B26] text-orange-300 shadow-sm">
        <Flame className="h-4.5 w-4.5" />
      </span>
    );
  }
  if (lower.includes('enciclopedie') || lower.includes('ghicit')) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/55 bg-gradient-to-br from-emerald-500/25 to-[#160B26] text-emerald-300 shadow-sm">
        <Target className="h-4.5 w-4.5" />
      </span>
    );
  }
  if (lower.includes('suflet') || lower.includes('social')) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-fuchsia-400/55 bg-gradient-to-br from-fuchsia-500/25 to-[#160B26] text-fuchsia-300 shadow-sm">
        <PartyPopper className="h-4.5 w-4.5" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F5C542]/50 bg-[#F5C542]/18 text-[#FCE38A]">
      <Award className="h-4.5 w-4.5" />
    </span>
  );
}
