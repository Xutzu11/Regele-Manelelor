import { useId } from 'react';
import { motion } from 'framer-motion';

interface KingCupGraphicProps {
  fillPct: number;
  pouring?: boolean;
  draining?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function KingCupGraphic({
  fillPct,
  pouring = false,
  draining = false,
  size = 'md',
}: KingCupGraphicProps) {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, fillPct));
  const targetPct = draining ? 4 : clamped;
  // Bowl vertical liquid range inside SVG viewBox 0 0 120 150: y=26 (100%) to y=88 (0%)
  const liquidTopY = 88 - (targetPct / 100) * 60;
  const dims =
    size === 'sm' ? 'h-16 w-14' : size === 'lg' ? 'h-36 w-32' : 'h-24 w-20';

  return (
    <div className={`relative flex shrink-0 items-center justify-center ${dims}`}>
      <svg viewBox="0 0 120 150" className="h-full w-full overflow-visible drop-shadow-[0_6px_18px_rgba(245,197,66,0.35)]">
        <defs>
          <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF4C2" />
            <stop offset="45%" stopColor="#F5C542" />
            <stop offset="100%" stopColor="#9A6208" />
          </linearGradient>
          <linearGradient id={`liq-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="45%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#7C2D12" />
          </linearGradient>
          <clipPath id={`bowl-${uid}`}>
            <path d="M24 26 L96 26 L88 68 C85 82 74 90 60 90 C46 90 35 82 32 68 Z" />
          </clipPath>
        </defs>

        {/* Animated golden liquid pour stream when someone pours into the King's Cup */}
        {pouring && !draining && (
          <motion.rect
            x="57"
            y="-4"
            width="6"
            rx="3"
            fill={`url(#liq-${uid})`}
            initial={{ height: 0, opacity: 0.9 }}
            animate={{ height: Math.max(24, liquidTopY + 8), opacity: [0.95, 0.85, 0] }}
            transition={{ duration: 1.5, ease: 'easeInOut' }}
          />
        )}

        {/* Chalice bowl interior backdrop */}
        <path
          d="M24 26 L96 26 L88 68 C85 82 74 90 60 90 C46 90 35 82 32 68 Z"
          fill="#160B29"
          fillOpacity="0.88"
        />

        {/* Animated liquid fill clipped inside the chalice bowl */}
        <g clipPath={`url(#bowl-${uid})`}>
          <motion.rect
            x="18"
            width="84"
            height="72"
            fill={`url(#liq-${uid})`}
            initial={{ y: draining ? 88 - (clamped / 100) * 60 : 88 }}
            animate={{ y: liquidTopY }}
            transition={{
              duration: draining ? 2.4 : 0.95,
              ease: draining ? 'easeInOut' : 'easeOut',
            }}
          />
          {/* Subtle surface shimmer wave */}
          {targetPct > 4 && (
            <motion.ellipse
              cx="60"
              rx="34"
              ry="3.5"
              fill="#FDE68A"
              fillOpacity="0.5"
              initial={{ cy: draining ? 88 - (clamped / 100) * 60 : 88 }}
              animate={{ cy: liquidTopY }}
              transition={{ duration: draining ? 2.4 : 0.95, ease: 'easeOut' }}
            />
          )}
          {/* Rising effervescent bubbles */}
          {targetPct > 12 &&
            [
              { cx: 48, r: 2.2, delay: 0 },
              { cx: 63, r: 1.8, delay: 0.45 },
              { cx: 71, r: 2.0, delay: 0.9 },
            ].map((b, idx) => (
              <motion.circle
                key={idx}
                cx={b.cx}
                r={b.r}
                fill="#FEF3C7"
                fillOpacity="0.65"
                initial={{ cy: 86, opacity: 0 }}
                animate={{ cy: Math.max(liquidTopY + 4, 34), opacity: [0, 0.85, 0] }}
                transition={{
                  duration: 1.7,
                  delay: b.delay,
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
              />
            ))}
        </g>

        {/* Outer 24K Gold Chalice Frame, Handles, Stem & Base */}
        <path
          d="M24 26 L96 26 L88 68 C85 82 74 90 60 90 C46 90 35 82 32 68 Z"
          fill="none"
          stroke={`url(#gold-${uid})`}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        {/* Rim highlight */}
        <ellipse
          cx="60"
          cy="26"
          rx="36"
          ry="4.5"
          fill="#1B1030"
          fillOpacity="0.35"
          stroke={`url(#gold-${uid})`}
          strokeWidth="3.5"
        />
        {/* Left & Right Royal Handles */}
        <path
          d="M26 36 C12 38 12 64 29 66"
          fill="none"
          stroke={`url(#gold-${uid})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M94 36 C108 38 108 64 91 66"
          fill="none"
          stroke={`url(#gold-${uid})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Stem & Foot */}
        <path
          d="M54 90 L66 90 L64 124 L56 124 Z"
          fill={`url(#gold-${uid})`}
        />
        <ellipse cx="60" cy="107" rx="9" ry="4.5" fill="#FFF4C2" fillOpacity="0.85" />
        <path
          d="M34 134 C34 126 46 122 60 122 C74 122 86 126 86 134 L88 139 L32 139 Z"
          fill={`url(#gold-${uid})`}
        />
      </svg>
    </div>
  );
}
