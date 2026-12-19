import { AnimatePresence, motion } from 'framer-motion';

export type HangoverDrinkStage = 'champagne' | 'beer' | 'shots';

interface HangoverRainProps {
  active: boolean;
  stage: HangoverDrinkStage;
}

const CHAMPAGNE_DROPS = [
  { left: 10, top: 14, h: 42, w: 7, delay: 0.08, dur: 1.05, foam: false },
  { left: 17, top: 18, h: 28, w: 10, delay: 0.22, dur: 1.35, foam: true },
  { left: 23, top: 12, h: 52, w: 6, delay: 0.35, dur: 0.95, foam: false },
  { left: 29, top: 22, h: 18, w: 12, delay: 0.14, dur: 1.5, foam: true },
  { left: 35, top: 15, h: 46, w: 8, delay: 0.48, dur: 1.1, foam: false },
  { left: 41, top: 20, h: 34, w: 6, delay: 0.05, dur: 1.25, foam: false },
  { left: 47, top: 13, h: 24, w: 11, delay: 0.62, dur: 1.4, foam: true },
  { left: 53, top: 24, h: 56, w: 7, delay: 0.28, dur: 1.0, foam: false },
  { left: 59, top: 17, h: 22, w: 9, delay: 0.74, dur: 1.3, foam: true },
  { left: 65, top: 19, h: 48, w: 6, delay: 0.19, dur: 1.15, foam: false },
  { left: 71, top: 26, h: 30, w: 10, delay: 0.54, dur: 1.45, foam: true },
  { left: 77, top: 16, h: 44, w: 7, delay: 0.39, dur: 1.05, foam: false },
  { left: 84, top: 22, h: 38, w: 6, delay: 0.68, dur: 1.2, foam: false },
  { left: 90, top: 18, h: 24, w: 9, delay: 0.12, dur: 1.35, foam: true },
  { left: 26, top: 34, h: 38, w: 6, delay: 0.82, dur: 1.0, foam: false },
  { left: 50, top: 30, h: 44, w: 8, delay: 0.95, dur: 1.15, foam: false },
  { left: 68, top: 32, h: 26, w: 10, delay: 0.44, dur: 1.25, foam: true },
  { left: 14, top: 28, h: 32, w: 7, delay: 0.77, dur: 1.1, foam: false },
];

const BEER_DROPS = [
  { left: 12, top: 20, h: 44, w: 8, delay: 0.12, dur: 1.2, foam: false },
  { left: 19, top: 16, h: 26, w: 13, delay: 0.34, dur: 1.45, foam: true },
  { left: 26, top: 24, h: 52, w: 9, delay: 0.06, dur: 1.05, foam: false },
  { left: 33, top: 18, h: 32, w: 12, delay: 0.52, dur: 1.35, foam: true },
  { left: 40, top: 14, h: 48, w: 8, delay: 0.21, dur: 1.1, foam: false },
  { left: 46, top: 22, h: 22, w: 14, delay: 0.66, dur: 1.5, foam: true },
  { left: 53, top: 16, h: 58, w: 9, delay: 0.15, dur: 1.0, foam: false },
  { left: 60, top: 25, h: 30, w: 12, delay: 0.43, dur: 1.3, foam: true },
  { left: 66, top: 14, h: 46, w: 8, delay: 0.78, dur: 1.15, foam: false },
  { left: 72, top: 20, h: 28, w: 13, delay: 0.27, dur: 1.4, foam: true },
  { left: 78, top: 12, h: 54, w: 9, delay: 0.04, dur: 1.05, foam: false },
  { left: 84, top: 19, h: 34, w: 12, delay: 0.58, dur: 1.25, foam: true },
  { left: 90, top: 15, h: 42, w: 8, delay: 0.31, dur: 1.15, foam: false },
  { left: 37, top: 30, h: 40, w: 7, delay: 0.85, dur: 1.1, foam: false },
  { left: 56, top: 32, h: 26, w: 13, delay: 0.71, dur: 1.35, foam: true },
  { left: 74, top: 28, h: 50, w: 8, delay: 0.49, dur: 1.05, foam: false },
  { left: 22, top: 34, h: 36, w: 7, delay: 0.92, dur: 1.2, foam: false },
  { left: 87, top: 29, h: 28, w: 11, delay: 0.63, dur: 1.3, foam: true },
];

/**
 * Stage 1 (5s): Black & 24K Gold Luxury Champagne Bottle in Top-Left ->
 * cork & foil wire pop across screen -> dense golden champagne jet, foam bursts & splashes.
 */
function ChampagnePourStage() {
  return (
    <motion.div
      key="stage-champagne"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="pointer-events-none fixed inset-0 z-35 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Full-viewport sparkling 24K gold champagne jet & mist */}
      <svg
        viewBox="0 0 400 760"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="luxChampStream" x1="0.1" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#FFFDF2" stopOpacity="0.96" />
            <stop offset="20%" stopColor="#FCE38A" stopOpacity="0.88" />
            <stop offset="62%" stopColor="#D49B1A" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#78350F" stopOpacity="0.15" />
          </linearGradient>
          <radialGradient id="luxChampFoam" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="60%" stopColor="#FEF3C7" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#F5C542" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Primary glossy champagne cascade */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          style={{ transformOrigin: '95px 115px' }}
          transition={{ duration: 0.45, delay: 0.14, ease: 'easeOut' }}
          d="M96 112 Q180 185 218 355 T248 760 L142 760 Q142 475 124 310 Q114 205 82 128 Z"
          fill="url(#luxChampStream)"
        />
        {/* Secondary wide champagne spray fan */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 0.85 }}
          style={{ transformOrigin: '102px 112px' }}
          transition={{ duration: 0.55, delay: 0.2, ease: 'easeOut' }}
          d="M104 110 Q255 168 326 328 Q366 472 358 760 L282 760 Q284 485 244 352 Q192 218 95 122 Z"
          fill="url(#luxChampStream)"
        />
        {/* Third left-side overflow ribbon */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 0.72 }}
          style={{ transformOrigin: '86px 124px' }}
          transition={{ duration: 0.5, delay: 0.26, ease: 'easeOut' }}
          d="M86 122 Q68 260 66 450 T62 760 L114 760 Q112 465 106 285 Q102 188 94 126 Z"
          fill="url(#luxChampStream)"
        />

        {/* Animated sparkling foam streams */}
        <path
          d="M96 118 Q168 215 196 390 T210 760"
          fill="none"
          stroke="#FFFDF5"
          strokeOpacity="0.78"
          strokeWidth="12"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />
        <path
          d="M105 114 Q230 192 296 368 T324 760"
          fill="none"
          stroke="#FCE38A"
          strokeOpacity="0.65"
          strokeWidth="9"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />
        <path
          d="M88 124 Q82 280 84 470 T82 760"
          fill="none"
          stroke="#FFFBEB"
          strokeOpacity="0.58"
          strokeWidth="7"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />

        {/* High-pressure fizz burst clouds right at bottle mouth */}
        <motion.g
          initial={{ scale: 0.25, opacity: 0 }}
          animate={{ scale: [0.92, 1.15, 0.96, 1.1], opacity: 0.96 }}
          style={{ transformOrigin: '108px 124px' }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="106" cy="124" r="30" fill="url(#luxChampFoam)" />
          <circle cx="136" cy="146" r="24" fill="url(#luxChampFoam)" />
          <circle cx="122" cy="108" r="18" fill="url(#luxChampFoam)" />
          <circle cx="162" cy="172" r="20" fill="url(#luxChampFoam)" />
          <circle cx="88" cy="152" r="17" fill="url(#luxChampFoam)" />
        </motion.g>
      </svg>

      {/* Dense golden splashes, drips & effervescent foam droplets across whole screen */}
      {CHAMPAGNE_DROPS.map((d, i) => (
        <div
          key={i}
          style={{
            left: `${d.left}%`,
            top: `${d.top}%`,
            height: `${d.h}px`,
            width: `${d.w}px`,
            animationDelay: `${d.delay}s`,
            animationDuration: `${d.dur}s`,
          }}
          className={`animate-liquid-drip absolute rounded-full ${
            d.foam
              ? 'bg-gradient-to-b from-white via-[#FEF3C7] to-[#FCE38A]/45 shadow-[0_0_12px_rgba(255,244,194,0.8)]'
              : 'bg-gradient-to-b from-[#FFFDF2] via-[#F5C542] to-[#B47812]/35 shadow-[0_0_14px_rgba(245,197,66,0.75)]'
          }`}
        />
      ))}

      {/* Flying Gold-Capped Champagne Cork POP! */}
      <motion.div
        initial={{ x: 96, y: 102, rotate: 25, scale: 1, opacity: 1 }}
        animate={{
          x: [96, 235, 410],
          y: [102, 48, 170],
          rotate: [25, 230, 480],
          scale: [1, 1.25, 0.85],
          opacity: [1, 1, 0],
        }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="absolute top-0 left-0 z-20"
      >
        <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <defs>
            <linearGradient id="corkGoldCap" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF4C2" />
              <stop offset="50%" stopColor="#F5C542" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
          </defs>
          <path
            d="M10 8 C10 4.5 26 4.5 26 8 L23 17 L26 28 C26 31 10 31 10 28 L13 17 Z"
            fill="#C68B49"
            stroke="#5C3412"
            strokeWidth="1.4"
          />
          <ellipse cx="18" cy="7.5" rx="8" ry="3" fill="url(#corkGoldCap)" />
          <path d="M12 16 H24" stroke="#FCE38A" strokeWidth="2" />
        </svg>
      </motion.div>

      {/* Gold Shockwave Ring on POP! */}
      <motion.div
        initial={{ scale: 0.2, opacity: 1 }}
        animate={{ scale: 2.6, opacity: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="absolute top-[90px] left-[84px] h-14 w-14 rounded-full border-[3px] border-[#FFF4C2] shadow-[0_0_28px_#F5C542]"
      />

      {/* Refined Obsidian Black & 24K Gold Luxury Champagne Bottle (Dom Pérignon / Ace of Spades style) */}
      <motion.div
        initial={{ x: -95, y: -95, rotate: -14 }}
        animate={{ x: 0, y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        className="absolute -top-7 -left-8 z-10 w-44 sm:w-52"
      >
        <div className="animate-pour-jitter">
          <svg viewBox="0 0 185 175" fill="none" className="h-auto w-full drop-shadow-[0_16px_28px_rgba(0,0,0,0.88)]">
            <defs>
              <linearGradient id="obsBottleGlass" x1="40" y1="20" x2="132" y2="170" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#09070F" />
                <stop offset="32%" stopColor="#1E182B" />
                <stop offset="55%" stopColor="#0E0A16" />
                <stop offset="80%" stopColor="#261D36" />
                <stop offset="100%" stopColor="#06040A" />
              </linearGradient>
              <linearGradient id="luxGoldFoil" x1="64" y1="12" x2="108" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFF7D6" />
                <stop offset="28%" stopColor="#F5C542" />
                <stop offset="60%" stopColor="#B87D14" />
                <stop offset="85%" stopColor="#FCE38A" />
                <stop offset="100%" stopColor="#7C4F08" />
              </linearGradient>
              <linearGradient id="luxGoldCrest" x1="58" y1="95" x2="112" y2="145" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFF4C2" />
                <stop offset="45%" stopColor="#F5C542" />
                <stop offset="100%" stopColor="#A16207" />
              </linearGradient>
            </defs>
            <g transform="rotate(132 84 80)">
              {/* Sleek obsidian champagne silhouette */}
              <path
                d="M44 106 C44 82 64 70 70 54 L73 14 H97 L100 54 C106 70 126 82 126 106 V195 H44 Z"
                fill="url(#obsBottleGlass)"
                stroke="#F5C542"
                strokeOpacity="0.65"
                strokeWidth="1.8"
              />
              {/* 24K Metallic Foil Neck Collar with V-cut Royal Ribbon */}
              <path d="M69 56 L73 14 H97 L101 56 L85 67 Z" fill="url(#luxGoldFoil)" />
              <path d="M72 22 H98" stroke="#1A0E02" strokeOpacity="0.55" strokeWidth="1.6" />
              <path d="M71 49 H99" stroke="#FFF7D6" strokeOpacity="0.6" strokeWidth="1.2" />
              {/* Heavy champagne lip */}
              <rect x="70" y="9" width="30" height="7" rx="3" fill="url(#luxGoldFoil)" stroke="#5C3412" strokeWidth="1" />
              {/* Metallic gold shield medallion on chest (Ace of Spades / Royal Crest) */}
              <path
                d="M85 88 L111 102 V126 C111 138 99 146 85 150 C71 146 59 138 59 126 V102 Z"
                fill="url(#luxGoldCrest)"
                stroke="#FFF7D6"
                strokeWidth="1.2"
              />
              <path
                d="M85 93 L106 104 V124 C106 134 96 141 85 144 C74 141 64 134 64 124 V104 Z"
                fill="#140B20"
              />
              {/* Engraved 24K crown inside medallion */}
              <path
                d="M72 125 L76 111 L85 119 L94 111 L98 125 Z"
                fill="url(#luxGoldCrest)"
              />
              <rect x="72" y="127" width="26" height="3.2" rx="1.5" fill="#FCE38A" />
              {/* Sharp vertical crystal glass highlights */}
              <path d="M52 104 V178" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M58 100 V172" stroke="#FCE38A" strokeOpacity="0.18" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M118 104 V178" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="2" strokeLinecap="round" />
            </g>
          </svg>
        </div>
      </motion.div>
    </motion.div>
  );
}

/**
 * Stage 2 (5s): Faceted Cut-Crystal Royal Beer Tankard in Top-Right ->
 * pours a rich glowing amber waterfall, thick ivory foam cascade & dense amber/foam splashes.
 */
function BeerPourStage() {
  return (
    <motion.div
      key="stage-beer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="pointer-events-none fixed inset-0 z-35 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Full-viewport rich amber beer torrent & billowing ivory foam */}
      <svg
        viewBox="0 0 400 760"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="luxBeerWaterfall" x1="0.8" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.95" />
            <stop offset="25%" stopColor="#F59E0B" stopOpacity="0.88" />
            <stop offset="68%" stopColor="#B45309" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#451A03" stopOpacity="0.22" />
          </linearGradient>
          <radialGradient id="luxBeerFoam" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFDF7" stopOpacity="0.96" />
            <stop offset="65%" stopColor="#FEF3C7" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Primary amber cascade */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          style={{ transformOrigin: '292px 116px' }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          d="M308 112 Q218 182 178 358 T128 760 L256 760 Q258 490 278 320 Q296 200 326 128 Z"
          fill="url(#luxBeerWaterfall)"
        />
        {/* Secondary right waterfall */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 0.82 }}
          style={{ transformOrigin: '320px 120px' }}
          transition={{ duration: 0.55, delay: 0.1, ease: 'easeOut' }}
          d="M318 122 Q346 250 356 450 T362 760 L290 760 Q294 490 296 310 Q298 195 304 126 Z"
          fill="url(#luxBeerWaterfall)"
        />
        {/* Third left splash arc */}
        <motion.path
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 0.65 }}
          style={{ transformOrigin: '272px 128px' }}
          transition={{ duration: 0.55, delay: 0.16, ease: 'easeOut' }}
          d="M276 124 Q146 210 92 390 T58 760 L122 760 Q144 460 188 310 Q228 198 292 132 Z"
          fill="url(#luxBeerWaterfall)"
        />

        {/* Animated foamy flow highlights */}
        <path
          d="M302 120 Q226 215 202 390 T172 760"
          fill="none"
          stroke="#FFFDF5"
          strokeOpacity="0.74"
          strokeWidth="14"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />
        <path
          d="M316 126 Q268 242 258 430 T246 760"
          fill="none"
          stroke="#FDE68A"
          strokeOpacity="0.62"
          strokeWidth="10"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />
        <path
          d="M286 128 Q174 230 124 415 T92 760"
          fill="none"
          stroke="#FEF3C7"
          strokeOpacity="0.52"
          strokeWidth="7"
          strokeLinecap="round"
          className="animate-liquid-flow"
        />

        {/* Billowing creamy white foam spill */}
        <motion.g
          animate={{ y: [0, 9, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ellipse cx="278" cy="138" rx="54" ry="28" fill="url(#luxBeerFoam)" />
          <ellipse cx="218" cy="166" rx="40" ry="24" fill="url(#luxBeerFoam)" />
          <ellipse cx="324" cy="160" rx="40" ry="25" fill="url(#luxBeerFoam)" />
          <circle cx="250" cy="198" r="24" fill="url(#luxBeerFoam)" />
          <circle cx="182" cy="216" r="20" fill="url(#luxBeerFoam)" />
        </motion.g>
      </svg>

      {/* Dense amber & creamy foam droplets across entire screen */}
      {BEER_DROPS.map((d, i) => (
        <div
          key={i}
          style={{
            left: `${d.left}%`,
            top: `${d.top}%`,
            height: `${d.h}px`,
            width: `${d.w}px`,
            animationDelay: `${d.delay}s`,
            animationDuration: `${d.dur}s`,
          }}
          className={`animate-liquid-drip absolute rounded-full ${
            d.foam
              ? 'bg-gradient-to-b from-white via-[#FEF3C7] to-transparent shadow-[0_0_12px_rgba(255,253,245,0.75)]'
              : 'bg-gradient-to-b from-[#FDE047] via-[#D97706] to-[#78350F]/40 shadow-[0_0_14px_rgba(245,158,11,0.72)]'
          }`}
        />
      ))}

      {/* Refined Cut-Crystal Royal Tankard with 24K Gold Band in Top-Right Corner */}
      <motion.div
        initial={{ x: 100, y: -70, rotate: -75 }}
        animate={{ x: 0, y: 0, rotate: -128 }}
        transition={{ type: 'spring', stiffness: 190, damping: 17 }}
        className="absolute -top-6 -right-8 z-10 w-44 sm:w-52"
      >
        <div className="animate-pour-jitter">
          <svg viewBox="0 0 165 160" fill="none" className="h-auto w-full drop-shadow-[0_16px_28px_rgba(0,0,0,0.85)]">
            <defs>
              <linearGradient id="crystalBeerGrad" x1="22" y1="36" x2="112" y2="144" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FCD34D" />
                <stop offset="38%" stopColor="#D97706" />
                <stop offset="78%" stopColor="#92400E" />
                <stop offset="100%" stopColor="#451A03" />
              </linearGradient>
              <linearGradient id="crystalGlassEdge" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#CBD5E1" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#64748B" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient id="tankardGoldBand" x1="22" y1="0" x2="112" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#92400E" />
                <stop offset="35%" stopColor="#FCE38A" />
                <stop offset="65%" stopColor="#F5C542" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
            </defs>
            {/* Heavy faceted crystal handle */}
            <path
              d="M110 54 H131 C143 54 150 62 150 74 V104 C150 116 143 124 131 124 H110"
              stroke="url(#crystalGlassEdge)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M112 54 H130 C139 54 144 61 144 73 V104 C144 116 139 122 130 122 H112"
              stroke="#FFFFFF"
              strokeOpacity="0.35"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Thick heavy crystal tankard body */}
            <rect
              x="22"
              y="36"
              width="90"
              height="112"
              rx="12"
              fill="url(#crystalBeerGrad)"
              stroke="url(#crystalGlassEdge)"
              strokeWidth="3.5"
            />
            {/* Cut-crystal vertical dimples/facets */}
            {[36, 56, 76, 94].map((x) => (
              <rect
                key={x}
                x={x}
                y="58"
                width="10"
                height="68"
                rx="5"
                fill="#FFFFFF"
                fillOpacity="0.12"
                stroke="#FFFBEB"
                strokeOpacity="0.22"
                strokeWidth="1"
              />
            ))}
            {/* Heavy solid crystal base + 24K Gold royal trim ring */}
            <rect x="22" y="132" width="90" height="16" rx="6" fill="#FFFFFF" fillOpacity="0.24" />
            <rect x="21" y="127" width="92" height="5" rx="2" fill="url(#tankardGoldBand)" />
            <rect x="21" y="45" width="92" height="4" rx="2" fill="url(#tankardGoldBand)" />
            {/* Layered silky ivory foam crest */}
            <path
              d="M17 44 C13 26 30 16 46 21 C56 8 81 8 91 21 C107 16 122 27 117 44 C112 51 102 51 94 49 V68 C94 74 84 74 84 68 V49 C69 53 46 53 34 49 C24 51 19 49 17 44 Z"
              fill="#FFFDF7"
              stroke="#FDE68A"
              strokeWidth="1.6"
            />
            <path
              d="M34 33 Q52 24 68 31 Q84 24 102 33"
              stroke="#FDE68A"
              strokeOpacity="0.5"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface ShotSpec {
  id: string;
  glassClass: string;
  initialTilt: number;
  targetTilt: number;
  streamPath: string;
  flowPath: string;
  colorTop: string;
  colorMid: string;
  colorBot: string;
  drips: Array<{ left: number; top: number; h: number; w: number; delay: number; dur: number }>;
  delay: number;
}

const SHOT_SPECS: ShotSpec[] = [
  {
    // Left -> 24K Gold Tequila
    id: 'left-gold',
    glassClass: 'top-[13%] -left-5 w-24 sm:w-28',
    initialTilt: 65,
    targetTilt: 118,
    streamPath: 'M56 140 Q105 220 112 420 T106 760 L60 760 Q70 440 60 245 Q55 182 40 146 Z',
    flowPath: 'M50 144 Q88 240 90 440 T85 760',
    colorTop: '#FFF4C2',
    colorMid: '#F5C542',
    colorBot: '#92400E',
    drips: [
      { left: 12, top: 18, h: 42, w: 8, delay: 0.08, dur: 1.05 },
      { left: 20, top: 24, h: 52, w: 9, delay: 0.34, dur: 1.2 },
      { left: 26, top: 16, h: 30, w: 7, delay: 0.62, dur: 0.95 },
      { left: 16, top: 32, h: 38, w: 8, delay: 0.85, dur: 1.1 },
    ],
    delay: 0,
  },
  {
    // Top-center-left -> Royal Emerald Absinthe
    id: 'top-left-green',
    glassClass: '-top-3 left-[21%] sm:left-[26%] w-24 sm:w-28',
    initialTilt: 135,
    targetTilt: 162,
    streamPath: 'M134 76 Q148 240 158 460 T166 760 L114 760 Q114 460 112 240 Q112 135 110 76 Z',
    flowPath: 'M122 80 Q134 250 138 470 T142 760',
    colorTop: '#A7F3D0',
    colorMid: '#10B981',
    colorBot: '#064E3B',
    drips: [
      { left: 30, top: 12, h: 46, w: 8, delay: 0.16, dur: 1.0 },
      { left: 36, top: 20, h: 54, w: 9, delay: 0.44, dur: 1.15 },
      { left: 42, top: 15, h: 34, w: 7, delay: 0.72, dur: 0.95 },
      { left: 34, top: 28, h: 40, w: 8, delay: 0.94, dur: 1.1 },
    ],
    delay: 0.12,
  },
  {
    // Top-center-right -> Royal Ruby Berry
    id: 'top-right-berry',
    glassClass: '-top-3 right-[21%] sm:right-[26%] w-24 sm:w-28',
    initialTilt: -135,
    targetTilt: -162,
    streamPath: 'M290 76 Q276 240 266 460 T260 760 L212 760 Q220 460 234 240 Q246 135 268 76 Z',
    flowPath: 'M274 80 Q256 250 246 470 T238 760',
    colorTop: '#FECDD3',
    colorMid: '#E11D74',
    colorBot: '#701A43',
    drips: [
      { left: 56, top: 14, h: 48, w: 8, delay: 0.24, dur: 1.05 },
      { left: 62, top: 22, h: 56, w: 9, delay: 0.52, dur: 1.2 },
      { left: 68, top: 16, h: 34, w: 7, delay: 0.8, dur: 0.95 },
      { left: 60, top: 30, h: 42, w: 8, delay: 0.12, dur: 1.15 },
    ],
    delay: 0.22,
  },
  {
    // Right -> Royal Sapphire Curaçao
    id: 'right-blue',
    glassClass: 'top-[13%] -right-5 w-24 sm:w-28',
    initialTilt: -65,
    targetTilt: -118,
    streamPath: 'M344 140 Q295 220 288 420 T294 760 L340 760 Q330 440 340 245 Q345 182 360 146 Z',
    flowPath: 'M350 144 Q312 240 310 440 T315 760',
    colorTop: '#BAE6FD',
    colorMid: '#0EA5E9',
    colorBot: '#0C4A6E',
    drips: [
      { left: 74, top: 18, h: 44, w: 8, delay: 0.3, dur: 1.0 },
      { left: 81, top: 24, h: 52, w: 9, delay: 0.58, dur: 1.15 },
      { left: 88, top: 16, h: 36, w: 7, delay: 0.86, dur: 1.05 },
      { left: 78, top: 32, h: 40, w: 8, delay: 0.18, dur: 1.1 },
    ],
    delay: 0.32,
  },
];

/** Heavy-base cut-crystal shot glass with 24K gold rim band */
function CrystalShotGlass({
  colorTop,
  colorMid,
  colorBot,
}: {
  colorTop: string;
  colorMid: string;
  colorBot: string;
}) {
  const gradId = `cshot-${colorMid.replace('#', '')}`;
  const goldId = `cgold-${colorMid.replace('#', '')}`;
  return (
    <svg viewBox="0 0 92 104" fill="none" className="h-auto w-full drop-shadow-[0_12px_22px_rgba(0,0,0,0.85)]">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colorTop} />
          <stop offset="48%" stopColor={colorMid} />
          <stop offset="100%" stopColor={colorBot} />
        </linearGradient>
        <linearGradient id={goldId} x1="14" y1="14" x2="78" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B47812" />
          <stop offset="50%" stopColor="#FFF4C2" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>
      {/* Smoked crystal silhouette */}
      <path
        d="M14 14 H78 L67 88 C66 94 61 98 55 98 H37 C31 98 26 94 25 88 Z"
        fill="rgba(18, 12, 32, 0.55)"
        stroke="#E2E8F0"
        strokeOpacity="0.82"
        strokeWidth="2.4"
      />
      {/* Jewel-toned liquor inside */}
      <path d="M19 26 H73 L64 78 H28 Z" fill={`url(#${gradId})`} opacity="0.92" />
      {/* Faceted crystal specular panes */}
      <path d="M24 22 L30 74" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <path d="M46 22 V75" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M68 22 L62 74" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />
      {/* Heavy solid crystal base */}
      <path d="M27 79 H65 L62 93 C61 95 58 96 55 96 H37 C34 96 31 95 30 93 Z" fill="#FFFFFF" fillOpacity="0.28" />
      {/* 24K Gold luxury rim trim */}
      <path d="M14 14 H78" stroke={`url(#${goldId})`} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M16 20 H76" stroke={`url(#${goldId})`} strokeOpacity="0.6" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Stage 3 (5s): 4 Cut-Crystal Shot Glasses (1 left, 2 top, 1 right) pouring 4 jewel-toned liquors + dense splashes!
 */
function ShotsPourStage() {
  return (
    <motion.div
      key="stage-shots"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="pointer-events-none fixed inset-0 z-35 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* 4 Jewel-Toned Liquor Streams */}
      <svg
        viewBox="0 0 400 760"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          {SHOT_SPECS.map((s) => (
            <linearGradient key={s.id} id={`stream-${s.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.colorTop} stopOpacity="0.96" />
              <stop offset="48%" stopColor={s.colorMid} stopOpacity="0.82" />
              <stop offset="100%" stopColor={s.colorBot} stopOpacity="0.18" />
            </linearGradient>
          ))}
        </defs>

        {SHOT_SPECS.map((s) => (
          <g key={s.id}>
            <motion.path
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              style={{ transformOrigin: '200px 80px' }}
              transition={{ duration: 0.42, delay: s.delay, ease: 'easeOut' }}
              d={s.streamPath}
              fill={`url(#stream-${s.id})`}
            />
            <path
              d={s.flowPath}
              fill="none"
              stroke={s.colorTop}
              strokeOpacity="0.78"
              strokeWidth="8.5"
              strokeLinecap="round"
              className="animate-liquid-flow"
            />
          </g>
        ))}
      </svg>

      {/* 16 Colorful Droplets & Splashes raining down across all 4 shot streams */}
      {SHOT_SPECS.flatMap((s) =>
        s.drips.map((d, dIdx) => (
          <div
            key={`${s.id}-drip-${dIdx}`}
            style={{
              left: `${d.left}%`,
              top: `${d.top}%`,
              height: `${d.h}px`,
              width: `${d.w}px`,
              background: `linear-gradient(180deg, ${s.colorTop}, ${s.colorMid}, transparent)`,
              boxShadow: `0 0 14px ${s.colorMid}`,
              animationDelay: `${s.delay + d.delay}s`,
              animationDuration: `${d.dur}s`,
            }}
            className="animate-liquid-drip absolute rounded-full"
          />
        ))
      )}

      {/* The 4 Cut-Crystal Shot Glasses */}
      {SHOT_SPECS.map((s) => (
        <motion.div
          key={`glass-${s.id}`}
          initial={{ scale: 0.6, opacity: 0, rotate: s.initialTilt }}
          animate={{ scale: 1, opacity: 1, rotate: s.targetTilt }}
          transition={{ type: 'spring', stiffness: 210, damping: 16, delay: s.delay }}
          className={`absolute z-10 ${s.glassClass}`}
        >
          <div className="animate-pour-jitter">
            <CrystalShotGlass colorTop={s.colorTop} colorMid={s.colorMid} colorBot={s.colorBot} />
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}

export function HangoverRain({ active, stage }: HangoverRainProps) {
  return (
    <AnimatePresence mode="wait">
      {!active ? null : stage === 'champagne' ? (
        <ChampagnePourStage key="champagne" />
      ) : stage === 'beer' ? (
        <BeerPourStage key="beer" />
      ) : (
        <ShotsPourStage key="shots" />
      )}
    </AnimatePresence>
  );
}
