import { useId } from 'react';

interface GoldCrownLogoProps {
  compact?: boolean;
}

export function GoldCrownLogo({ compact = false }: GoldCrownLogoProps) {
  const uid = useId().replace(/:/g, '');
  const goldMainId = `crown-gold-${uid}`;
  const goldDarkId = `crown-dark-${uid}`;
  const goldBandId = `crown-band-${uid}`;
  const shineGradId = `crown-shine-${uid}`;
  const clipId = `crown-clip-${uid}`;

  if (compact) {
    return (
      <div className="flex items-center gap-2 select-none">
        <svg
          viewBox="0 0 260 116"
          className="h-6 w-11 shrink-0 drop-shadow-[0_2px_8px_rgba(245,197,66,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={goldMainId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF7CC" />
              <stop offset="35%" stopColor="#FCE38A" />
              <stop offset="68%" stopColor="#F5C542" />
              <stop offset="100%" stopColor="#B87A0E" />
            </linearGradient>
          </defs>
          <path
            d="M34 80 L22 36 Q42 58 58 56 Q68 42 74 26 Q92 54 106 52 Q120 32 130 16 Q140 32 154 52 Q168 54 186 26 Q192 42 202 56 Q218 58 238 36 L226 80 Q130 92 34 80 Z"
            fill={`url(#${goldMainId})`}
          />
          <path
            d="M36 86 Q130 97 224 86 L220 99 Q130 109 40 99 Z"
            fill={`url(#${goldMainId})`}
          />
          <circle cx="22" cy="33" r="5" fill="#FFF7CC" />
          <circle cx="74" cy="23" r="6" fill="#FFF7CC" />
          <circle cx="130" cy="13" r="7.5" fill="#FFFDF0" />
          <circle cx="186" cy="23" r="6" fill="#FFF7CC" />
          <circle cx="238" cy="33" r="5" fill="#FFF7CC" />
        </svg>
        <span className="font-royal text-sm font-bold tracking-wider text-gold-24k">
          REGELE MANELELOR
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center select-none">
      {/* Grand 24K Gold Royal Crown — wide as the title, with metallic shimmer & diamond glints */}
      <div className="relative mb-1.5 flex items-center justify-center">
        {/* Ambient golden radiance */}
        <div className="pointer-events-none absolute -inset-x-6 -inset-y-2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(245,197,66,0.28)_0%,rgba(245,197,66,0.08)_48%,transparent_72%)] blur-xl" />

        <svg
          viewBox="0 0 260 118"
          className="animate-crown-float relative w-56 sm:w-64 drop-shadow-[0_10px_28px_rgba(245,197,66,0.34)]"
          aria-label="Coroană 24K Regele Manelelor"
        >
          <defs>
            {/* Primary 24K metallic gold gradient */}
            <linearGradient id={goldMainId} x1="8%" y1="0%" x2="92%" y2="100%">
              <stop offset="0%" stopColor="#FFF9D9" />
              <stop offset="22%" stopColor="#FCE38A" />
              <stop offset="50%" stopColor="#F5C542" />
              <stop offset="78%" stopColor="#CC8E16" />
              <stop offset="100%" stopColor="#8E5B08" />
            </linearGradient>

            {/* Deeper antique gold for back crown layer (3D depth) */}
            <linearGradient id={goldDarkId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#C98A12" />
              <stop offset="100%" stopColor="#5C3804" />
            </linearGradient>

            {/* Rich sculpted diadem band gradient */}
            <linearGradient id={goldBandId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9A640B" />
              <stop offset="20%" stopColor="#F5C542" />
              <stop offset="50%" stopColor="#FFF4C2" />
              <stop offset="80%" stopColor="#E6AE24" />
              <stop offset="100%" stopColor="#8C5907" />
            </linearGradient>

            {/* Sweeping specular shimmer beam */}
            <linearGradient id={shineGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="40%" stopColor="#FFFBE6" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.82" />
              <stop offset="60%" stopColor="#FFFBE6" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* Clip path matching the full crown silhouette for the sweep */}
            <clipPath id={clipId}>
              <path d="M34 80 L22 36 Q42 58 58 56 Q68 42 74 26 Q92 54 106 52 Q120 32 130 16 Q140 32 154 52 Q168 54 186 26 Q192 42 202 56 Q218 58 238 36 L226 80 Q130 92 34 80 Z" />
              <path d="M35 84 Q130 96 225 84 L220 100 Q130 111 40 100 Z" />
            </clipPath>
          </defs>

          {/* Back interior crown silhouette for 3D depth */}
          <path
            d="M44 78 L48 44 Q74 62 100 36 Q130 60 160 36 Q186 62 212 44 L216 78 Q130 88 44 78 Z"
            fill={`url(#${goldDarkId})`}
            opacity="0.72"
          />

          {/* Main front 5-spire 24K crown body */}
          <path
            d="M34 80 L22 36 Q42 58 58 56 Q68 42 74 26 Q92 54 106 52 Q120 32 130 16 Q140 32 154 52 Q168 54 186 26 Q192 42 202 56 Q218 58 238 36 L226 80 Q130 92 34 80 Z"
            fill={`url(#${goldMainId})`}
            stroke="#FFF4C2"
            strokeOpacity="0.6"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Inner engraved filigree highlight ridges */}
          <path
            d="M43 75 Q130 85 217 75"
            fill="none"
            stroke="#FFF9D9"
            strokeOpacity="0.55"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M130 24 L130 76"
            stroke="#FFF8D6"
            strokeOpacity="0.45"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M76 34 L82 76 M184 34 L178 76"
            stroke="#FFF8D6"
            strokeOpacity="0.32"
            strokeWidth="1.1"
            strokeLinecap="round"
          />

          {/* Sculpted lower royal diadem band */}
          <path
            d="M35 84 Q130 96 225 84 L220 100 Q130 111 40 100 Z"
            fill={`url(#${goldBandId})`}
            stroke="#FFF4C2"
            strokeOpacity="0.5"
            strokeWidth="1.1"
          />

          {/* Band top & bottom fine metallic bevels */}
          <path
            d="M38 87 Q130 98 222 87"
            fill="none"
            stroke="#FFFDF0"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />

          {/* Center royal crimson diamond jewel + side gems on band */}
          <polygon
            points="130,89 137,96.5 130,104 123,96.5"
            fill="#E11D74"
            stroke="#FFF4C2"
            strokeWidth="1.2"
          />
          <polygon
            points="130,91.5 133.5,96 130,97.5 126.5,96"
            fill="#FDA4AF"
            opacity="0.7"
          />
          <polygon
            points="88,89 93,94.5 88,100 83,94.5"
            fill="#FFF7CC"
            stroke="#8E5B08"
            strokeWidth="1"
          />
          <polygon
            points="172,89 177,94.5 172,100 167,94.5"
            fill="#FFF7CC"
            stroke="#8E5B08"
            strokeWidth="1"
          />
          <circle cx="55" cy="91.5" r="3" fill="#FCE38A" stroke="#8E5B08" strokeWidth="0.9" />
          <circle cx="205" cy="91.5" r="3" fill="#FCE38A" stroke="#8E5B08" strokeWidth="0.9" />

          {/* Sweeping specular shimmer across gold metal */}
          <g clipPath={`url(#${clipId})`}>
            <rect
              x="0"
              y="0"
              width="72"
              height="120"
              fill={`url(#${shineGradId})`}
              className="animate-crown-shimmer"
            />
          </g>

          {/* Spire pearls & central royal diamond finial */}
          <g>
            <circle cx="22" cy="33" r="4.5" fill={`url(#${goldMainId})`} stroke="#FFF9D9" strokeWidth="1" />
            <circle cx="74" cy="23" r="5.5" fill={`url(#${goldMainId})`} stroke="#FFF9D9" strokeWidth="1" />
            <circle cx="186" cy="23" r="5.5" fill={`url(#${goldMainId})`} stroke="#FFF9D9" strokeWidth="1" />
            <circle cx="238" cy="33" r="4.5" fill={`url(#${goldMainId})`} stroke="#FFF9D9" strokeWidth="1" />

            {/* Grand center pearl + specular dot */}
            <circle cx="130" cy="13" r="7" fill={`url(#${goldMainId})`} stroke="#FFFDF0" strokeWidth="1.2" />
            <circle cx="128" cy="11" r="2.2" fill="#FFFFFF" opacity="0.9" />
          </g>

          {/* Twinkling 4-point diamond starlight glints */}
          <path
            d="M130 2 L132 10 L140 12 L132 14 L130 22 L128 14 L120 12 L128 10 Z"
            fill="#FFFDF0"
            className="animate-crown-twinkle"
          />
          <path
            d="M74 15 L75.4 20.6 L81 22 L75.4 23.4 L74 29 L72.6 23.4 L67 22 L72.6 20.6 Z"
            fill="#FCE38A"
            className="animate-crown-twinkle"
            style={{ animationDelay: '0.9s' }}
          />
          <path
            d="M236 26 L237.2 30.8 L242 32 L237.2 33.2 L236 38 L234.8 33.2 L230 32 L234.8 30.8 Z"
            fill="#FFF7CC"
            className="animate-crown-twinkle"
            style={{ animationDelay: '1.7s' }}
          />
        </svg>
      </div>

      <h1 className="font-royal text-3xl sm:text-4xl font-extrabold tracking-[0.12em] text-gold-24k drop-shadow-[0_4px_24px_rgba(245,197,66,0.32)]">
        REGELE MANELELOR
      </h1>
      <p className="mt-1.5 text-xs sm:text-sm font-medium tracking-widest uppercase text-[#E6D5A9]/75">
        Ghicește piesa · Ia coroana
      </p>
    </div>
  );
}
