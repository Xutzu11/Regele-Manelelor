/**
 * Colecția „Baron” — extensia de avatar (a doua jumătate a garderobei).
 *
 *  • Păr bărbați   15..34  (20 stiluri)
 *  • Păr femei     10..22  (13 stiluri)
 *  • Accesorii     15..34  (20 accesorii unisex)
 *  • Haine bărbați 15..32  (18 ținute)
 *  • Haine femei   10..20  (11 ținute)
 *
 * Același sistem de coordonate 120×120 ca în PlayerAvatar.tsx:
 *  - cap bărbat: x 39–81, y 26–77 · cap femeie: x 40–80, y 27–76
 *  - ochi (51,53) / (69,53) · sprâncene y≈47 · gură y≈66 · urechi (38,55) / (82,55)
 *  - corp/umeri încep de la y≈82 (BODY_PATH)
 */
import type { ReactNode } from 'react';

type Gender = 'm' | 'f';

const GOLD = '#F5C542';
const GOLD_LIGHT = '#FCE38A';
const GOLD_PALE = '#FFF4C2';
const GOLD_DARK = '#A86E0B';
const DIAMOND = '#E0F7FF';

const BODY_PATH = 'M 14 122 C 16 90, 34 82, 60 82 C 86 82, 104 90, 106 122 Z';

/* ----------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

/** Points on a quadratic Bézier — used to string coins / pearls / fluff along a curve. */
function quadPoints(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  count: number
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    pts.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]);
  }
  return pts;
}

function GoldCoinNecklace({ goldGradId }: { goldGradId: string }) {
  const coins = quadPoints([40, 89], [60, 113], [80, 89], 9);
  return (
    <g>
      <path d="M40 89 Q60 113 80 89" fill="none" stroke={GOLD_DARK} strokeWidth="1.2" />
      {coins.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y + 2.6} r={i === 4 ? 4.4 : 3.3} fill={`url(#${goldGradId})`} stroke={GOLD_DARK} strokeWidth="0.7" />
          <circle cx={x} cy={y + 2.6} r={i === 4 ? 2.6 : 1.8} fill="none" stroke={GOLD_DARK} strokeWidth="0.55" opacity="0.8" />
        </g>
      ))}
    </g>
  );
}

function CartierGlasses() {
  return (
    <g>
      <rect x="40" y="49" width="17" height="11" rx="4.5" fill="#7C4A1E" fillOpacity="0.55" />
      <rect x="63" y="49" width="17" height="11" rx="4.5" fill="#7C4A1E" fillOpacity="0.55" />
      <path d="M41 49.6 L56 49.6 M64 49.6 L79 49.6" stroke={GOLD} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M57 51 Q60 49.2 63 51 M57 53 Q60 51.2 63 53" fill="none" stroke={GOLD} strokeWidth="1.2" />
      <path d="M40 50.5 L36 52 M80 50.5 L84 52" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="41.4" cy="50.6" r="1.1" fill={GOLD_PALE} />
      <circle cx="78.6" cy="50.6" r="1.1" fill={GOLD_PALE} />
      <line x1="43" y1="52.5" x2="47" y2="56.5" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="66" y1="52.5" x2="70" y2="56.5" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  );
}

function GoldGrillz() {
  return (
    <g>
      <path
        d="M53 65.2 Q60 67.4 67 64.8 Q65.8 70.6 60 70.9 Q54.2 70.6 53 65.2 Z"
        fill="#320B10"
        stroke="#4A171C"
        strokeWidth="0.6"
      />
      <path
        d="M54.1 65.8 Q60 67.6 65.9 65.5 L65.5 68.3 Q60 69.6 54.5 68.5 Z"
        fill={GOLD}
        stroke={GOLD_DARK}
        strokeWidth="0.45"
      />
      <path d="M57 66.5 L57 68.8 M60 66.8 L60 69.2 M63 66.5 L63 68.8" stroke={GOLD_DARK} strokeWidth="0.55" />
      <polygon points="61.6,66.6 62.6,67.5 61.6,68.5 60.6,67.5" fill={DIAMOND} />
      <path d="M54.8 66.2 Q57.5 67.1 59.4 67" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="0.6" />
    </g>
  );
}

function DiamondStuds() {
  const earY = 56;
  return (
    <g>
      <polygon points={`36,${earY - 3} 39,${earY} 36,${earY + 3} 33,${earY}`} fill={DIAMOND} stroke={GOLD} strokeWidth="1" />
      <polygon points={`84,${earY - 3} 87,${earY} 84,${earY + 3} 81,${earY}`} fill={DIAMOND} stroke={GOLD} strokeWidth="1" />
      <circle cx="36" cy={earY - 1} r="1" fill="#FFFFFF" />
      <circle cx="84" cy={earY - 1} r="1" fill="#FFFFFF" />
    </g>
  );
}

/** Generic V-neck (skin) used by many shirts. */
function VNeck({ skinBase, depth = 100 }: { skinBase: string; depth?: number }) {
  return <path d={`M51 82 L60 ${depth} L69 82 Z`} fill={skinBase} />;
}

function GoldChain({ goldGradId, deep = 102, width = 3.4 }: { goldGradId: string; deep?: number; width?: number }) {
  return (
    <path
      d={`M46 84 Q60 ${deep} 74 84`}
      fill="none"
      stroke={`url(#${goldGradId})`}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}

/** Tapered zebra stripes, clipped to the garment shape. */
function ZebraStripes({ clipId, clipPath }: { clipId: string; clipPath: string }) {
  const ys = [88, 96, 104, 112, 120];
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <path d={clipPath} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`} fill="#111014">
        {ys.map((y, i) => (
          <g key={y}>
            <path d={`M8 ${y} C22 ${y - 6}, 34 ${y - 3}, ${44 - (i % 2) * 4} ${y + 3} C34 ${y + 0.5}, 22 ${y - 1}, 8 ${y + 4.5} Z`} />
            <path d={`M112 ${y + 3} C98 ${y - 3}, 86 ${y}, ${76 + (i % 2) * 4} ${y + 6} C86 ${y + 3.5}, 98 ${y + 2}, 112 ${y + 7.5} Z`} />
          </g>
        ))}
        <path d="M52 108 C55 112, 56 116, 55 122 L53 122 C53.5 117, 53 112, 52 108 Z" />
        <path d="M66 104 C64 109, 64 114, 66 120 L64.5 120 C62.5 114, 63 109, 66 104 Z" />
      </g>
    </g>
  );
}

/** Royal ermine collar (white fur with black tails) for the mantles. */
function ErmineCollar() {
  const spots: Array<[number, number]> = [
    [30, 97], [40, 92], [50, 95], [70, 95], [80, 92], [90, 97], [35, 102], [85, 102],
  ];
  return (
    <g>
      <path
        d="M19 104 C21 87, 37 81, 50 85 L60 96 L70 85 C83 81, 99 87, 101 104 C91 108, 79 102, 70 99 L60 104 L50 99 C41 102, 29 108, 19 104 Z"
        fill="#FAF8F2"
        stroke="#DDD6C8"
        strokeWidth="1"
      />
      {spots.map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 2} L${x + 1.3} ${y + 1.6} L${x} ${y + 3} L${x - 1.3} ${y + 1.6} Z`} fill="#111014" />
      ))}
    </g>
  );
}

/** Sculpted crimson velvet rose motif used on garments and accessories. */
function RoseBloom({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      <circle cx="0" cy="0" r="6.5" fill="#9F1239" />
      <path d="M-5.2 -2 C-6.2 -6, 0 -7.6, 4.2 -4.6 C7.2 -2, 6.6 4, 2 6.2 C-3 7.2, -7.2 3, -5.2 -2 Z" fill="#E11D48" />
      <path d="M-3.8 -1 C-3 -4.5, 2 -5, 4 -2 C5 1, 2.5 4.2, -1 3.8 C-4 3.5, -4.6 1, -3.8 -1 Z" fill="#F43F5E" />
      <path d="M-2.4 -0.2 C-1.6 -2.8, 2 -2.8, 2.6 -0.4 C3 1.6, 0.8 2.8, -1.2 2" fill="none" stroke="#FECDD3" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="0" cy="-0.2" r="1.25" fill="#881337" />
    </g>
  );
}

/* ----------------------------------------------------------------------------
 * HAIR — back layer (drawn before outfit / head)
 * ------------------------------------------------------------------------- */

export function renderExtraBackHair(gender: Gender, hair: number): ReactNode {
  if (gender === 'm') {
    switch (hair) {
      case 15: // Bucle Salam — volum creț în jurul capului
        return (
          <g fill="#1A1214">
            <circle cx="36" cy="40" r="9" />
            <circle cx="34" cy="53" r="8" />
            <circle cx="37" cy="65" r="7" />
            <circle cx="84" cy="40" r="9" />
            <circle cx="86" cy="53" r="8" />
            <circle cx="83" cy="65" r="7" />
            <circle cx="45" cy="26" r="10" />
            <circle cx="60" cy="21" r="11" />
            <circle cx="75" cy="26" r="10" />
          </g>
        );
      case 17: // Mullet Anii '90 — șuvițe stratificate pe ceafă
        return (
          <g>
            <path
              d="M36 52 C33 66, 31 78, 34 90 C38 89, 41 91, 46 92 L74 92 C79 91, 82 89, 86 90 C89 78, 87 66, 84 52 Z"
              fill="#3B2314"
            />
            <path
              d="M35 64 C34 73, 35 81, 38 88 M41 68 C40 76, 41 83, 43 89 M85 64 C86 73, 85 81, 82 88 M79 68 C80 76, 79 83, 77 89"
              fill="none"
              stroke="#6B4228"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
        );
      case 24: // Durag Mătase — codițele fluide din spate
        return (
          <g>
            <path d="M77 41 C91 48, 95 68, 90 88 L83 86 C87 69, 85 56, 74 47 Z" fill="#4C1D95" stroke={GOLD} strokeWidth="0.9" />
            <path d="M75 43 C85 55, 87 72, 81 91 L76 89 C80 74, 79 59, 72 49 Z" fill="#5B21B6" />
          </g>
        );
      case 33: // Dreadlocks 24K — șuvițe împletite pe laterale
        return (
          <g>
            {[32, 36.5, 41, 79, 83.5, 88].map((x, i) => (
              <g key={x}>
                <path
                  d={`M${x} 44 C${x + (x < 60 ? -2 : 2)} 62, ${x + (x < 60 ? -3 : 3)} 76, ${x + (x < 60 ? -1.5 : 1.5)} ${88 + (i % 2) * 5}`}
                  fill="none"
                  stroke="#1B1316"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                />
                <path
                  d={`M${x} 48 C${x + (x < 60 ? -2 : 2)} 64, ${x + (x < 60 ? -3 : 3)} 76, ${x + (x < 60 ? -1.5 : 1.5)} ${86 + (i % 2) * 4}`}
                  fill="none"
                  stroke="#3E2E35"
                  strokeWidth="1.2"
                  strokeDasharray="2 2.2"
                />
              </g>
            ))}
            <rect x="28.2" y="70" width="5.5" height="2.6" rx="1" fill={GOLD} />
            <rect x="33" y="79" width="5.5" height="2.6" rx="1" fill={GOLD_LIGHT} />
            <rect x="86.3" y="70" width="5.5" height="2.6" rx="1" fill={GOLD} />
            <rect x="81.5" y="79" width="5.5" height="2.6" rx="1" fill={GOLD_LIGHT} />
          </g>
        );
      default:
        return null;
    }
  }

  switch (hair) {
    case 10: // Valuri Hollywood — castaniu cu balayage auriu
      return (
        <g>
          <path
            d="M30 44 C22 56, 30 64, 24 74 C18 84, 28 92, 26 104 L94 104 C92 92, 102 84, 96 74 C90 64, 98 56, 90 44 C86 22, 34 22, 30 44 Z"
            fill="#5E3318"
          />
          <path d="M26 74 C20 84, 29 92, 27 104 L40 104 C36 94, 34 84, 36 74 Z" fill="#C8893F" opacity="0.75" />
          <path d="M94 74 C100 84, 91 92, 93 104 L80 104 C84 94, 86 84, 84 74 Z" fill="#C8893F" opacity="0.75" />
        </g>
      );
    case 11: // Bob Platinat cu breton
      return (
        <path d="M32 45 C29 60, 30 74, 36 81 L84 81 C90 74, 91 60, 88 45 C85 24, 35 24, 32 45 Z" fill="#E4DED2" />
      );
    case 12: // Coc Înalt cu Diademă
      return (
        <g>
          <circle cx="60" cy="15.5" r="12" fill="#2A1712" />
          <path d="M51 11.5 Q60 6 69 11.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 13: // Mov Lavandă — valuri fluide degrade
      return (
        <g>
          <path
            d="M30 45 C23 58, 28 69, 24 81 C22 91, 27 98, 33 104 L87 104 C93 98, 98 91, 96 81 C92 69, 97 58, 90 45 C86 22, 34 22, 30 45 Z"
            fill="#7C5CE0"
          />
          <path
            d="M25 76 C23 88, 27 96, 33 104 L87 104 C93 96, 97 88, 95 76 C84 82, 72 84, 60 82 C48 84, 36 82, 25 76 Z"
            fill="#C4B5FD"
            opacity="0.65"
          />
          <path
            d="M30 56 C27 68, 30 80, 33 94 M90 56 C93 68, 90 80, 87 94"
            fill="none"
            stroke="#EDE9FE"
            strokeOpacity="0.45"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      );
    case 14: // Cozi Împletite (box braids)
      return (
        <g>
          <path d="M30 44 C25 66, 26 90, 31 104 L89 104 C94 90, 95 66, 90 44 C86 22, 34 22, 30 44 Z" fill="#22171C" />
          <g stroke="#503A44" strokeWidth="1.6" strokeDasharray="2.4 1.6" fill="none">
            <path d="M31 58 L30 102" />
            <path d="M35.5 56 L35 102" />
            <path d="M84.5 56 L85 102" />
            <path d="M89 58 L90 102" />
          </g>
        </g>
      );
    case 15: // Coadă cu Fundă Roz — coada înaltă vizibilă cu luciu
      return (
        <g>
          <path
            d="M60 20 C82 12, 98 30, 95 56 C93 74, 89 88, 83 100 C80 82, 82 62, 76 44 Z"
            fill="#1D151D"
          />
          <path
            d="M78 24 C90 36, 92 56, 88 78"
            fill="none"
            stroke="#543D4B"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.72"
          />
        </g>
      );
    case 16: // Cleopatra — drept, negru
      return (
        <path d="M31 44 C29 66, 29 88, 31 104 L89 104 C91 88, 91 66, 89 44 C85 22, 35 22, 31 44 Z" fill="#0E0A10" />
      );
    case 17: // Bucle Afro Glam
      return (
        <g fill="#2A1610">
          <circle cx="34" cy="40" r="11" />
          <circle cx="30" cy="56" r="10" />
          <circle cx="32" cy="72" r="10" />
          <circle cx="37" cy="87" r="9" />
          <circle cx="86" cy="40" r="11" />
          <circle cx="90" cy="56" r="10" />
          <circle cx="88" cy="72" r="10" />
          <circle cx="83" cy="87" r="9" />
          <circle cx="44" cy="25" r="12" />
          <circle cx="60" cy="19" r="13" />
          <circle cx="76" cy="25" r="12" />
        </g>
      );
    case 18: // Batic Lux — falduri elegante roșii cu chenar auriu
      return (
        <g>
          <path
            d="M32 45 C27 64, 30 82, 37 94 L83 94 C90 82, 93 64, 88 45 C85 22, 35 22, 32 45 Z"
            fill="#991B1B"
          />
          <path d="M32 56 Q34 74 39 90 M88 56 Q86 74 81 90" fill="none" stroke={GOLD} strokeWidth="1.4" strokeDasharray="2.5 2.5" opacity="0.85" />
          {/* Side silk knot & flowing tail behind right ear */}
          <path d="M84 52 C94 60, 96 76, 91 92 L85 89 C88 76, 88 64, 82 57 Z" fill="#B91C1C" stroke={GOLD} strokeWidth="0.9" />
        </g>
      );
    case 19: // Pălărie Divă — păr lung ondulat sub pălărie
      return (
        <g>
          <path
            d="M30 46 C24 64, 28 78, 25 90 C24 98, 28 103, 33 104 L87 104 C92 103, 96 98, 95 90 C92 78, 96 64, 90 46 C86 26, 34 26, 30 46 Z"
            fill="#1C1418"
          />
          <path d="M29 66 C27 78, 29 88, 32 98 M91 66 C93 78, 91 88, 88 98" fill="none" stroke="#46333D" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </g>
      );
    case 20: // Valuri Cupru — șaten-roșcat cupru ondulat
      return (
        <g>
          <path
            d="M29 45 C21 57, 29 66, 23 78 C19 88, 26 97, 31 104 L89 104 C94 97, 101 88, 97 78 C91 66, 99 57, 91 45 C87 21, 33 21, 29 45 Z"
            fill="#9A3412"
          />
          <path d="M26 70 C22 82, 28 92, 31 103 L42 103 C38 92, 35 81, 36 70 Z" fill="#EA580C" opacity="0.65" />
          <path d="M94 70 C98 82, 92 92, 89 103 L78 103 C82 92, 85 81, 84 70 Z" fill="#EA580C" opacity="0.65" />
          <path d="M29 60 Q26 72 30 85 M91 60 Q94 72 90 85" fill="none" stroke="#FDBA74" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        </g>
      );
    case 21: // Bucle Bentiță 24K — bucle bogate ciocolatii
      return (
        <g fill="#361D14">
          <circle cx="33" cy="46" r="10" />
          <circle cx="29" cy="61" r="9.5" />
          <circle cx="31" cy="76" r="9.5" />
          <circle cx="36" cy="90" r="8.5" />
          <circle cx="87" cy="46" r="10" />
          <circle cx="91" cy="61" r="9.5" />
          <circle cx="89" cy="76" r="9.5" />
          <circle cx="84" cy="90" r="8.5" />
          <path d="M35 30 C42 20, 78 20, 85 30 L85 52 L35 52 Z" fill="#361D14" />
        </g>
      );
    case 22: // Șapcă Divă 24K — păr lung castaniu sub șapcă
      return (
        <g>
          <path
            d="M31 46 C25 66, 26 88, 32 104 L88 104 C94 88, 95 66, 89 46 C85 26, 35 26, 31 46 Z"
            fill="#4A2716"
          />
          <path d="M30 62 C28 76, 30 89, 34 100 M90 62 C92 76, 90 89, 86 100" fill="none" stroke="#8C5432" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
        </g>
      );
    default:
      return null;
  }
}

/* ----------------------------------------------------------------------------
 * HAIR — front layer (drawn over the face)
 * ------------------------------------------------------------------------- */

export function renderExtraFrontHair(gender: Gender, hair: number, skinShade: string): ReactNode {
  if (gender === 'm') {
    switch (hair) {
      case 15: // Bucle Salam
        return (
          <g>
            <g fill="#1A1214">
              <circle cx="42" cy="37" r="6.5" />
              <circle cx="48" cy="30" r="7.5" />
              <circle cx="57" cy="26" r="8" />
              <circle cx="67" cy="26" r="8" />
              <circle cx="75" cy="31" r="7" />
              <circle cx="79" cy="38" r="5.5" />
              <circle cx="53" cy="35" r="5" />
              <circle cx="66" cy="34" r="5.5" />
            </g>
            <path d="M55 37 Q52 41 56 43" fill="none" stroke="#1A1214" strokeWidth="2.4" strokeLinecap="round" />
            <g fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.4" strokeLinecap="round">
              <path d="M45 27 Q48 25 51 26" />
              <path d="M55 22 Q58 20 61 21" />
              <path d="M66 22 Q69 21 71 23" />
            </g>
          </g>
        );
      case 16: // Fade cu Linii — tăieturi duble clare pe tâmple
        return (
          <g>
            <path
              d="M38 46 C37 31, 46 23, 60 23 C74 23, 83 31, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
              fill="#151114"
            />
            <path d="M42 32 C46 25, 74 25, 78 32 C70 29, 50 29, 42 32 Z" fill="#0B090C" />
            <path d="M39.5 41 L47.5 34.5 M41.2 44.2 L49 38" stroke={skinShade} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M80.5 41 L72.5 34.5 M78.8 44.2 L71 38" stroke={skinShade} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M49 27 Q60 24 71 27" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 17: // Mullet Anii '90 — breton stratificat + mustață clasică
        return (
          <g>
            <path
              d="M37 47 C36 29, 46 21, 60 21 C74 21, 84 29, 83 47 C80 39, 75 35, 67 34 C61 33, 55 34, 49 36 C44 37, 40 41, 37 47 Z"
              fill="#3B2314"
            />
            <path d="M46 27 Q60 22.5 74 27.5" fill="none" stroke="#A66E44" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
            <path d="M51 33 Q59 30 68 32.5" fill="none" stroke="#6B4228" strokeWidth="1.4" strokeLinecap="round" />
            {/* Classic '90s mustache */}
            <path d="M49.5 63.5 Q55 59.5 60 61.8 Q65 59.5 70.5 63.5 Q65 65.2 60 63.6 Q55 65.2 49.5 63.5 Z" fill="#2A170D" />
          </g>
        );
      case 18: // Țepi cu Șuvițe (frosted tips, stil 2000s)
        return (
          <g>
            <path
              d="M38 46 C37 32, 43 24, 48 24 L44 16 L51 22 L53 13 L58 21 L61 12 L65 21 L70 13.5 L71 22 L78 17 L75 26 C80 29, 83 36, 82 46 C79 38, 72 34.5, 60 34.5 C48 34.5, 41 38, 38 46 Z"
              fill="#22150E"
              strokeLinejoin="round"
            />
            <g fill="#F7DC7E">
              <polygon points="44,16 45.7,21.2 48.8,19.8" />
              <polygon points="53,13 52.1,18.8 55.8,18" />
              <polygon points="61,12 59.1,18 63.2,18" />
              <polygon points="70,13.5 67.1,18 70.5,18.8" />
              <polygon points="78,17 73.8,20.2 76.2,22.2" />
            </g>
          </g>
        );
      case 19: // Vișiniu Gel — pompadour vopsit
        return (
          <g>
            <path
              d="M37 46 C36 29, 44 18, 63 19.5 C79 20.5, 85 31, 83 46 C80 37, 73 33, 59 33 C47 33, 41 38, 37 46 Z"
              fill="#7A1430"
            />
            <path d="M46 25.5 Q62 20.5 75 27.5" fill="none" stroke="#F0789C" strokeOpacity="0.65" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M50 30 Q62 27 72 31" fill="none" stroke="#B3244D" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 20: // Șuviță Platinată — șuvițe argintii naturale integrate în breton
        return (
          <g>
            <path
              d="M37 47 C35 29, 46 21, 62 21 C76 21, 85 30, 83 46 C80 39, 74 35, 65 35 C56 35, 48 39, 42 43 C39.5 44.5, 38 46, 37 47 Z"
              fill="#141114"
            />
            <path
              d="M50 25 C58 22.5, 67 24, 74 30 C67 29.5, 60 31.5, 53 35.5 C54.5 31, 53 27.5, 50 25 Z"
              fill="#CBD5E1"
            />
            <path
              d="M53 26.2 Q62 24.5 71 29 M53 29.5 Q61 28 68 30.8 M56 24.5 Q64 23.5 72 27.2"
              fill="none"
              stroke="#F8FAFC"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path d="M58 25.5 Q62 28 60 32" fill="none" stroke="#141114" strokeWidth="1" opacity="0.55" />
          </g>
        );
      case 21: // Snapback Aur — calotă înaltă (acoperă complet capul) + cozoroc drept
        return (
          <g>
            <path d="M38 46 C38 43, 39 41, 41 40 L41 46 Z M82 46 C82 43, 81 41, 79 40 L79 46 Z" fill="#141116" />
            <path d="M36 41 C36 21, 46 17, 60 17 C74 17, 84 21, 84 41 Z" fill="#12101A" />
            <path d="M60 18 L60 40 M47 21 Q45 30 45 40 M73 21 Q75 30 75 40" stroke="#282436" strokeWidth="1" fill="none" />
            <circle cx="60" cy="17.5" r="1.8" fill={GOLD} />
            <text x="60" y="34.5" textAnchor="middle" fontSize="12.5" fontWeight="900" fill={GOLD}>$</text>
            <path d="M32 39.5 L88 39.5 L89.5 43.8 Q60 42.5 30.5 43.8 Z" fill="#0A0910" stroke={GOLD} strokeWidth="1" strokeLinejoin="round" />
            <circle cx="78.5" cy="41.6" r="2" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.5" />
          </g>
        );
      case 22: // Pălărie Panama — așezată corect pe frunte, zero cap vizibil
        return (
          <g>
            <path d="M38 46 C38 42, 40 40, 42 39 L42 46 Z M82 46 C82 42, 80 40, 78 39 L78 46 Z" fill="#171315" />
            <path d="M39 39 L43 20 Q60 15.5 77 20 L81 39 Z" fill="#EFE3C4" />
            <path d="M49 20.5 Q60 25 71 20.5" fill="none" stroke="#CBB687" strokeWidth="1.4" />
            <path d="M40 33 Q60 30 80 33 L81 38.5 Q60 35.5 39 38.5 Z" fill="#1A1420" />
            <circle cx="73" cy="34.5" r="1.7" fill={GOLD} />
            <ellipse cx="60" cy="39.5" rx="32" ry="5.6" fill="#E6D7AF" stroke="#C4AD7A" strokeWidth="1" />
            <path d="M35 39 Q60 36 85 39" fill="none" stroke="#FAF3DF" strokeOpacity="0.6" strokeWidth="1" />
          </g>
        );
      case 23: // Căciulă Astrahan — model boieresc sculptat natural
        return (
          <g>
            <path d="M38 46 C38 42, 40 40, 42 39 L42 46 Z M82 46 C82 42, 80 40, 78 39 L78 46 Z" fill="#171315" />
            <path
              d="M37 42 C36 27, 40 16, 46 14 Q60 11 74 14 C80 16, 84 27, 83 42 Q60 37.5 37 42 Z"
              fill="#27272F"
              stroke="#17171D"
              strokeWidth="0.9"
            />
            <g fill="none" stroke="#525260" strokeWidth="1.2" strokeLinecap="round" opacity="0.85">
              <path d="M43 20 Q46 17 49 20 M53 18 Q56 15.5 59 18 M63 18 Q66 15.5 69 18 M72 20 Q75 18 77 21" />
              <path d="M40 27 Q43 24 47 26.5 M50 25 Q54 22.5 58 25 M62 25 Q66 22.5 70 25 M73 27 Q76 24.5 79 27" />
              <path d="M40 34 Q44 31 48 33.5 M51 32 Q55 29.5 59 32 M63 32 Q67 29.5 71 32 M73 34 Q77 31.5 80 34" />
            </g>
            <path d="M37.5 41.5 Q60 37.2 82.5 41.5" fill="none" stroke="#16161C" strokeWidth="2" />
            <polygon points="60,32.5 63.2,36 60,39.5 56.8,36" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.7" />
          </g>
        );
      case 24: // Durag Mătase mov — acoperă 100% craniul
        return (
          <g>
            <path
              d="M37 45 C36 26.5, 46 22, 60 22 C74 22, 84 26.5, 83 45 Q60 37.5 37 45 Z"
              fill="#5B21B6"
            />
            <path d="M45 35 Q55 29 69 30.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M60 22.5 L60 39" stroke="#7C3AED" strokeWidth="1.2" />
            <path d="M37.5 43.5 Q60 36.5 82.5 43.5" fill="none" stroke={GOLD} strokeWidth="1.6" />
          </g>
        );
      case 25: // Barbă de Boier — volum bogat sus + barbă plină conturată
        return (
          <g>
            <path
              d="M38 46 C37 29, 46 21, 61 21 C75 21, 84 29, 82 46 C79 37, 72 33, 60 33 C48 33, 41 37, 38 46 Z"
              fill="#2B1D18"
            />
            <path d="M46 26 Q60 22 74 26 M48 29.5 Q60 26.5 72 29.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.6" strokeLinecap="round" />
            <path
              d="M39 51 C38 70, 46 86, 60 88 C74 86, 82 70, 81 51 C80 59, 77 64, 72 70 C68 73, 63 74, 60 74 C57 74, 52 73, 48 70 C43 64, 40 59, 39 51 Z"
              fill="#2B1D18"
            />
            <path d="M49 64 Q55 59.5 60 62 Q65 59.5 71 64 Q65 66.5 60 64.6 Q55 66.5 49 64 Z" fill="#2B1D18" />
            <path d="M55 68.5 Q60 70.5 65 68.5" fill="none" stroke="#5E2F26" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M52 78 Q60 82 68 78" fill="none" stroke="#4A352C" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 26: // Perciuni Lăutar — perciuni naturali pe marginea urechilor + mustață fină
        return (
          <g>
            <path
              d="M38 47 C36 30, 46 22, 61 22 C75 22, 84 30, 82 46 C80 39, 74 35, 64 34 L50 34 C44 36, 40 41, 38 47 Z"
              fill="#141012"
            />
            <path d="M50 24.5 Q48.5 29.5 50 34" fill="none" stroke={skinShade} strokeWidth="1.1" />
            <path d="M53 26.5 Q64 23.5 76 29.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.8" strokeLinecap="round" />
            {/* Sideburns hugging the outer jaw edge next to ears */}
            <path d="M38.5 44 L41.5 44 L41.8 55 Q40.6 58.5 39.2 57.5 Q38.5 53 38.5 44 Z" fill="#141012" />
            <path d="M81.5 44 L78.5 44 L78.2 55 Q79.4 58.5 80.8 57.5 Q81.5 53 81.5 44 Z" fill="#141012" />
            <path d="M52 62.6 Q60 60.4 68 62.6" fill="none" stroke="#141012" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        );
      case 27: // Chel + Tatuaj coroană + barbă nerasă
        return (
          <g>
            <ellipse cx="52" cy="33" rx="6" ry="2.6" fill="#FFFFFF" opacity="0.28" transform="rotate(-14 52 33)" />
            <polygon
              points="68,40 68.8,35.5 71,37.8 72.5,34.5 74,37.8 76.2,35.5 77,40"
              fill="none"
              stroke="#1E293B"
              strokeWidth="1.1"
              strokeLinejoin="round"
              opacity="0.78"
            />
            <path
              d="M41 58 C42 70, 50 77, 60 77 C70 77, 78 70, 79 58 C76 66, 70 70, 60 70 C50 70, 44 66, 41 58 Z"
              fill="#1A1212"
              opacity="0.2"
            />
          </g>
        );
      case 28: // Cornrows — împletituri sculptate cu cărări clare și inele aurii
        return (
          <g>
            <path
              d="M38 46 C37 31, 46 23.5, 60 23.5 C74 23.5, 83 31, 82 46 C79 39.5, 72 36.5, 60 36.5 C48 36.5, 41 39.5, 38 46 Z"
              fill="#151013"
            />
            {/* Parting lines */}
            <g fill="none" stroke={skinShade} strokeWidth="0.9" opacity="0.65">
              <path d="M46 39 C47 32, 50 27, 54 24.5" />
              <path d="M55 36.5 C55.5 31, 56.5 26.5, 58 24" />
              <path d="M65 36.5 C64.5 31, 63.5 26.5, 62 24" />
              <path d="M74 39 C73 32, 70 27, 66 24.5" />
            </g>
            {/* Raised braid highlights */}
            <g fill="none" stroke="#4A3C42" strokeWidth="1.6" strokeDasharray="2.2 1.4" strokeLinecap="round">
              <path d="M42 41 C43 34, 46 29, 50 26" />
              <path d="M50.5 37.5 C51.5 32, 53.5 27, 56 24.5" />
              <path d="M60 36.5 L60 24" />
              <path d="M69.5 37.5 C68.5 32, 66.5 27, 64 24.5" />
              <path d="M78 41 C77 34, 74 29, 70 26" />
            </g>
            <circle cx="40.5" cy="43.5" r="1.4" fill={GOLD} />
            <circle cx="79.5" cy="43.5" r="1.4" fill={GOLD} />
          </g>
        );
      case 29: // Albastru Electric — fade închis + păr ondulat texturat albastru electric
        return (
          <g>
            <path
              d="M38 46 C37 32, 46 24, 60 24 C74 24, 83 32, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
              fill="#0F172A"
            />
            <path
              d="M39 39 C38 25, 48 18, 63 19 C76 20, 83 27, 81 39 C76 34, 69 32, 59 33 C50 33.5, 44 35, 39 39 Z"
              fill="#2563EB"
            />
            <path d="M44 29 Q56 21 73 25" fill="none" stroke="#60A5FA" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M48 33 Q60 27.5 75 31" fill="none" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M46 25 Q54 20 64 21" fill="none" stroke="#BFDBFE" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
          </g>
        );
      case 30: // Pompadour + Barbă (cu barbă/mustață #1)
        return (
          <g>
            <path
              d="M37 46 C35 28, 43 16, 62 17 C78 18, 86 29, 83 46 C80 37, 73 33, 59 33 C47 33, 41 38, 37 46 Z"
              fill="#171216"
            />
            <path d="M45 24 Q62 18 76 26" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M49 28.5 Q62 24.5 74 29.5" fill="none" stroke="#473A44" strokeWidth="1.5" strokeLinecap="round" />
            {/* Sharp luxury contoured beard + mustache leaving smile crisp */}
            <path
              d="M39 53 C38.5 71, 47.5 81, 60 81.5 C72.5 81, 81.5 71, 81 53 C79 62, 74 68.5, 67 69.5 C64 71.5, 56 71.5, 53 69.5 C46 68.5, 41 62, 39 53 Z"
              fill="#1A1315"
              opacity="0.94"
            />
            <path d="M50 63.5 Q55.5 60 60 62.2 Q64.5 60 70 63.5 Q65 65.2 60 63.8 Q55 65.2 50 63.5 Z" fill="#171214" />
            <path d="M55 75.5 Q60 77.5 65 75.5" fill="none" stroke="#3D2F34" strokeWidth="1.1" strokeLinecap="round" />
          </g>
        );
      case 31: // Pălărie Cowboy + Barbă (cu barbă/mustață #2)
        return (
          <g>
            {/* Side hair beneath cowboy hat */}
            <path d="M38 46 C38 42, 40 40, 42 39 L42 46 Z M82 46 C82 42, 80 40, 78 39 L78 46 Z" fill="#231814" />
            {/* Pinched Stetson crown covering 100% of skull */}
            <path d="M39 39 L44 19 Q52 15 60 19 Q68 15 76 19 L81 39 Z" fill="#241916" />
            <path d="M50 18.5 Q60 22.5 70 18.5" fill="none" stroke="#3E2C26" strokeWidth="1.5" />
            {/* 24K gold band + buckle */}
            <path d="M40 34 Q60 31.5 80 34 L81 38.5 Q60 36 39 38.5 Z" fill={GOLD} />
            <rect x="56.5" y="33" width="7" height="4.8" rx="1" fill="#1B120F" stroke={GOLD_PALE} strokeWidth="0.9" />
            {/* Upturned curved cowboy brim */}
            <path
              d="M25 35 C34 42, 48 42.5, 60 42 C72 42.5, 86 42, 95 35 C90 43.5, 76 46, 60 45 C44 46, 30 43.5, 25 35 Z"
              fill="#19110E"
              stroke={GOLD}
              strokeWidth="0.8"
            />
            {/* Rugged trimmed beard + mustache */}
            <path
              d="M39.5 57 C40 72, 48.5 80.5, 60 81 C71.5 80.5, 80 72, 80.5 57 C77.5 65, 72 69.5, 66.5 70 C63.5 71.5, 56.5 71.5, 53.5 70 C48 69.5, 42.5 65, 39.5 57 Z"
              fill="#2B1C16"
              opacity="0.93"
            />
            <path d="M49.5 63.5 Q55 60 60 62 Q65 60 70.5 63.5 Q65 65.2 60 63.6 Q55 65.2 49.5 63.5 Z" fill="#231612" />
          </g>
        );
      case 32: // Argintiu + Mustață Boier (cu barbă/mustață #3)
        return (
          <g>
            <path
              d="M37 46 C36 29, 45 19, 61 19.5 C77 20, 84 29, 83 46 C80 37, 73 33, 60 33 C47 33, 40 37, 37 46 Z"
              fill="#CBD5E1"
            />
            <path d="M38 46 C38 40, 40 36, 43 35 L42 46 Z M82 46 C82 40, 80 36, 77 35 L78 46 Z" fill="#64748B" />
            <path d="M46 25 Q60 21 75 26 M48 29 Q60 26 72 30" fill="none" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
            {/* Iconic curled handlebar mustache + soul patch */}
            <path
              d="M45.5 62.5 C46.5 65.5, 51 66, 56 64 Q60 62.8 64 64 C69 66, 73.5 65.5, 74.5 62.5 C72 63.5, 69 62.2, 65 61 Q60 60.2 55 61 C51 62.2, 48 63.5, 45.5 62.5 Z"
              fill="#64748B"
              stroke="#475569"
              strokeWidth="0.5"
            />
            <path d="M58 71.5 L62 71.5 L60 75.8 Z" fill="#64748B" />
          </g>
        );
      case 33: // Dreadlocks 24K (fără barbă)
        return (
          <g>
            <path
              d="M36 46 C36 27, 46 21, 60 21 C74 21, 84 27, 84 46 C80 37, 72 34, 60 34 C48 34, 40 37, 36 46 Z"
              fill="#1B1316"
            />
            <g fill="none" stroke="#1B1316" strokeWidth="4.6" strokeLinecap="round">
              <path d="M44 26 Q37 35 37 49" />
              <path d="M51 23.5 Q47 31 45 41" />
              <path d="M60 22.5 Q60 30 59 38.5" />
              <path d="M69 23.5 Q73 31 75 41" />
              <path d="M76 26 Q83 35 83 49" />
            </g>
            <g fill="none" stroke="#4D3B43" strokeWidth="1.3" strokeDasharray="1.8 1.8">
              <path d="M44 27 Q38 36 38 47" />
              <path d="M51 24.5 Q48 31 46 39" />
              <path d="M60 23.5 Q60 30 59 37" />
              <path d="M69 24.5 Q72 31 74 39" />
              <path d="M76 27 Q82 36 82 47" />
            </g>
            {/* Gold cuffs on outer temple locks (not across forehead) */}
            <rect x="34.5" y="45" width="4.8" height="2.4" rx="1" fill={GOLD} />
            <rect x="80.7" y="45" width="4.8" height="2.4" rx="1" fill={GOLD} />
          </g>
        );
      case 34: // Undercut Auriu — quiff asimetric ondulat auriu (fără barbă)
        return (
          <g>
            {/* Clean dark tapered undercut sides */}
            <path
              d="M38 46 C38 35, 43 29, 50 28 L50 38 C44 39, 40 42, 38 46 Z M82 46 C82 35, 77 29, 70 28 L70 38 C76 39, 80 42, 82 46 Z"
              fill="#271D19"
            />
            {/* Sculpted asymmetric golden-caramel quiff sweeping right-to-left */}
            <path
              d="M39 39 C38 25, 46 16, 62 17.5 C76 19, 85 24, 83 36 C78 32, 71 31, 61 32 C54 33, 47 37, 42 40.5 C40.5 40, 39.5 39.5, 39 39 Z"
              fill="#D99B38"
            />
            <path d="M43 32 C49 23, 62 19.5, 78 25" fill="none" stroke="#FCE38A" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M48 35 C56 28, 67 26.5, 79 30.5" fill="none" stroke="#FFF4C2" strokeOpacity="0.72" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M43 27 Q52 21 63 21.5" fill="none" stroke="#B47318" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />
          </g>
        );
      default:
        return null;
    }
  }

  switch (hair) {
    case 10: // Valuri Hollywood — cărare laterală adâncă
      return (
        <g>
          <path
            d="M37 50 C36 30, 48 22, 62 23 C76 24, 84 32, 83 50 C80 40, 74 35, 66 34 C58 36, 50 40, 44 46 C41 48, 39 49, 37 50 Z"
            fill="#5E3318"
          />
          <path d="M46 31 Q58 25 72 29" fill="none" stroke="#D99A52" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
          <path d="M44 40 Q52 34 62 33" fill="none" stroke="#D99A52" strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />
        </g>
      );
    case 11: // Bob Platinat cu breton fin stratificat
      return (
        <g>
          <path
            d="M37 54 C36 29, 47 23, 60 23 C73 23, 84 29, 83 54 C81.5 47, 79 44, 75 43.5 Q60 41.5 45 43.5 C41 44, 38.5 47, 37 54 Z"
            fill="#F1EDE4"
          />
          <g stroke="#CFC6B4" strokeWidth="0.9" fill="none" strokeLinecap="round">
            <path d="M49 35 Q48.5 39 48 43 M56 34 L55.5 42.5 M64 34 L64.5 42.5 M71 35 Q71.5 39 72 43" />
          </g>
          <path d="M43 30 Q58 24.5 74 29.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 12: // Coc Înalt + Diademă regală așezată corect pe frunte
      return (
        <g>
          <path
            d="M38 48 C37 30, 48 24, 60 24 C72 24, 83 30, 82 48 C79 38, 70 32, 60 32 C50 32, 41 38, 38 48 Z"
            fill="#2A1712"
          />
          <path d="M44 33 Q60 26.5 76 33" fill="none" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
          <polygon points="49,31.2 51.5,24.5 54.5,29.5" fill={DIAMOND} stroke={GOLD} strokeWidth="0.85" />
          <polygon points="65.5,29.5 68.5,24.5 71,31.2" fill={DIAMOND} stroke={GOLD} strokeWidth="0.85" />
          <polygon points="56,29 60,20.5 64,29" fill={DIAMOND} stroke={GOLD} strokeWidth="0.95" />
          <circle cx="60" cy="27" r="1.9" fill="#E11D74" />
        </g>
      );
    case 13: // Mov Lavandă — breton lateral fluid
      return (
        <g>
          <path
            d="M37 49 C36 28, 48 22.5, 60 22.5 C72 22.5, 84 28, 83 49 C80 39, 73 34, 64 33 C55 34, 46 38, 37 49 Z"
            fill="#9D85F0"
          />
          <path d="M43 31 Q57 25.5 73 31.5" fill="none" stroke="#EDE9FE" strokeOpacity="0.75" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M43 39 Q51 34.5 60 33.5" fill="none" stroke="#DDD6FE" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 14: // Cozi Împletite — evidențiate clar cu inele aurii
      return (
        <g>
          <path
            d="M37 50 C36 30, 48 23, 60 23 C72 23, 84 30, 83 50 C80 40, 72 33, 61 32 L59 32 C48 33, 40 40, 37 50 Z"
            fill="#22171C"
          />
          <path d="M60 23.5 L60 32" stroke="#503A44" strokeWidth="1" />
          <path d="M38.5 44 C36.5 56, 36.5 70, 38.5 84" fill="none" stroke="#22171C" strokeWidth="4.8" strokeLinecap="round" />
          <path d="M81.5 44 C83.5 56, 83.5 70, 81.5 84" fill="none" stroke="#22171C" strokeWidth="4.8" strokeLinecap="round" />
          <path d="M38.5 46 C36.5 58, 36.5 70, 38.5 82" fill="none" stroke="#5E4450" strokeWidth="1.5" strokeDasharray="2.2 1.6" />
          <path d="M81.5 46 C83.5 58, 83.5 70, 81.5 82" fill="none" stroke="#5E4450" strokeWidth="1.5" strokeDasharray="2.2 1.6" />
          <rect x="35.3" y="63.5" width="5.4" height="2.6" rx="1.1" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.45" />
          <rect x="35.5" y="75.5" width="5.4" height="2.6" rx="1.1" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.45" />
          <rect x="79.3" y="63.5" width="5.4" height="2.6" rx="1.1" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.45" />
          <rect x="79.1" y="75.5" width="5.4" height="2.6" rx="1.1" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.45" />
        </g>
      );
    case 15: // Coadă cu Fundă Roz
      return (
        <g>
          <path
            d="M38 48 C37 29, 48 24, 60 24 C72 24, 83 29, 82 48 C79 38, 70 32, 60 32 C50 32, 41 38, 38 48 Z"
            fill="#1D151D"
          />
          <path d="M44 32 Q58 26 74 31" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M60 22 L46 14 L47.5 30 Z" fill="#EC4899" stroke="#F9A8D4" strokeWidth="1" strokeLinejoin="round" />
          <path d="M60 22 L74 14 L72.5 30 Z" fill="#EC4899" stroke="#F9A8D4" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="60" cy="22" r="3.2" fill="#BE185D" stroke="#F9A8D4" strokeWidth="0.8" />
        </g>
      );
    case 16: // Cleopatra — breton drept + bentiță aurie
      return (
        <g>
          <path
            d="M36 72 L36 44 C36 28, 48 22, 60 22 C72 22, 84 28, 84 44 L84 72 L80 72 L80 46 L40 46 L40 72 Z"
            fill="#0E0A10"
          />
          <path d="M37 37 Q60 31 83 37" fill="none" stroke={GOLD} strokeWidth="1.8" />
          <polygon points="60,31.5 62.5,34.5 60,37.5 57.5,34.5" fill="#0EA5E9" stroke={GOLD_LIGHT} strokeWidth="0.8" />
          <path d="M44 27 Q60 23 76 27" fill="none" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 17: // Bucle Afro Glam
      return (
        <g>
          <g fill="#3A2016">
            <circle cx="43" cy="34" r="7" />
            <circle cx="51" cy="28" r="7.5" />
            <circle cx="60" cy="26" r="8" />
            <circle cx="69" cy="28" r="7.5" />
            <circle cx="77" cy="34" r="7" />
          </g>
          <g fill="none" stroke="#B07A45" strokeWidth="1.3" strokeLinecap="round" opacity="0.7">
            <path d="M47 25 Q50 23 53 24" />
            <path d="M57 21 Q60 19.5 63 21" />
            <path d="M67 24 Q70 23 72 25" />
          </g>
        </g>
      );
    case 18: // Batic Lux — drapat regal din mătase roșie cu bănuți aurii (fără „urechi”)
      return (
        <g>
          {/* Soft dark hair framing forehead beneath silk scarf */}
          <path
            d="M38 48 C38 39, 46 35, 60 35 C74 35, 82 39, 82 48 C79 41, 70 38, 60 38 C50 38, 41 41, 38 48 Z"
            fill="#1D1216"
          />
          {/* Draped silk hood covering crown cleanly */}
          <path
            d="M35 48 C33 27, 46 19.5, 60 19.5 C74 19.5, 87 27, 85 48 C81 40, 72 34.5, 60 34.5 C48 34.5, 39 40, 35 48 Z"
            fill="#B91C1C"
            stroke="#7F1D1D"
            strokeWidth="0.8"
          />
          {/* Silk fold sheen */}
          <path d="M43 27 Q60 22 77 27" fill="none" stroke="#FCA5A5" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
          {/* Delicate 24K gold coin-trim arch along brow edge */}
          <path d="M37 44 Q60 33 83 44" fill="none" stroke={GOLD} strokeWidth="1.5" />
          {quadPoints([41, 41.5], [60, 34.5], [79, 41.5], 7).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === 3 ? 2.1 : 1.4} fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.45" />
          ))}
        </g>
      );
    case 19: // Pălărie Divă — așezată ferm pe frunte, boruri largi cu panglică aurie și trandafir
      return (
        <g>
          <path
            d="M37 50 C37 40, 46 36, 60 36 C74 36, 83 40, 83 50 C79 42, 70 38, 58 38 C48 38, 41 42, 37 50 Z"
            fill="#1C1418"
          />
          <g transform="rotate(-4 60 37)">
            <ellipse cx="60" cy="37.5" rx="35" ry="6.8" fill="#120D16" stroke={GOLD} strokeWidth="1" />
            <path d="M39 37 C39 18, 48 14, 60 14 C72 14, 81 18, 81 37 Z" fill="#0F0B12" />
            <path d="M40 31.5 Q60 28 80 31.5 L80.8 36.5 Q60 33 39.2 36.5 Z" fill={GOLD} />
            <path d="M49 20 Q58 17 69 19.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />
            <RoseBloom cx={73} cy={33} scale={0.72} />
          </g>
        </g>
      );
    case 20: // Valuri Cupru — breton lateral ondulat arămiu
      return (
        <g>
          <path
            d="M37 50 C36 28, 48 21.5, 62 22 C76 22.5, 84 31, 83 50 C80 39, 73 34, 65 33 C56 34.5, 48 39, 42 45 C40 47, 38.5 49, 37 50 Z"
            fill="#9A3412"
          />
          <path d="M45 30 Q59 23.5 74 28.5" fill="none" stroke="#FB923C" strokeWidth="2.3" strokeLinecap="round" opacity="0.85" />
          <path d="M43 39 Q52 33.5 62 32.5" fill="none" stroke="#FDBA74" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </g>
      );
    case 21: // Bucle Bentiță 24K — bentiță împletită de aur cu perle
      return (
        <g>
          <path
            d="M37 49 C36 28, 47 22, 60 22 C73 22, 84 28, 83 49 C79 39, 70 33, 60 33 C50 33, 41 39, 37 49 Z"
            fill="#361D14"
          />
          <path d="M44 27 Q60 22.5 76 27" fill="none" stroke="#6E412D" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
          {/* 24K braided headband */}
          <path d="M38 41 Q60 26 82 41" fill="none" stroke={GOLD} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M38 41 Q60 26 82 41" fill="none" stroke={GOLD_PALE} strokeWidth="1.1" strokeDasharray="3 2.5" strokeLinecap="round" />
          {quadPoints([44, 36.5], [60, 29], [76, 36.5], 5).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === 2 ? 2.1 : 1.5} fill="#FFF8EB" stroke={GOLD_DARK} strokeWidth="0.45" />
          ))}
        </g>
      );
    case 22: // Șapcă Divă 24K — șapcă neagră lux cu coroană aurie
      return (
        <g>
          <path d="M37 48 C37 43, 39 40, 42 39 L41 49 Z M83 48 C83 43, 81 40, 78 39 L79 49 Z" fill="#4A2716" />
          <path d="M36 41 C36 21, 46 17.5, 60 17.5 C74 17.5, 84 21, 84 41 Z" fill="#15101B" />
          <path d="M47 21 Q45 30 45 40 M73 21 Q75 30 75 40" stroke="#2C2238" strokeWidth="1" fill="none" />
          <circle cx="60" cy="18" r="1.7" fill={GOLD} />
          {/* Gold crown emblem on cap */}
          <polygon points="54,34 55,27.5 57.5,30.5 60,26 62.5,30.5 65,27.5 66,34" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.5" />
          <path d="M32 40.5 Q60 35 88 40.5 Q60 45 32 40.5 Z" fill="#0C0910" stroke={GOLD} strokeWidth="1" />
        </g>
      );
    default:
      return null;
  }
}

/* ----------------------------------------------------------------------------
 * ACCESSORIES (unisex) 15..34
 * ------------------------------------------------------------------------- */

export function renderExtraAccessory(acc: number, gender: Gender): ReactNode {
  switch (acc) {
    case 15: // Ochelari Inimă — ramă 24K cu punte și brațe
      return (
        <g>
          <path d="M41.5 50.5 L37 52 M78.5 50.5 L83 52" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M49.5 60.5 C40 54, 42.5 46, 49.5 50.5 C56.5 46, 59 54, 49.5 60.5 Z"
            fill="#E11D48"
            fillOpacity="0.78"
            stroke={GOLD_LIGHT}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M70.5 60.5 C61 54, 63.5 46, 70.5 50.5 C77.5 46, 80 54, 70.5 60.5 Z"
            fill="#E11D48"
            fillOpacity="0.78"
            stroke={GOLD_LIGHT}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M56.8 51.2 Q60 49.6 63.2 51.2" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.8" />
          <path d="M45 51.2 Q46.5 49.8 48 50.8 M66 51.2 Q67.5 49.8 69 50.8" fill="none" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      );
    case 16: // Ochelari Cartier
      return <CartierGlasses />;
    case 17: // Grillz Aur
      return <GoldGrillz />;
    case 18: // Ochelari Albi XL — proporționați sub sprâncene
      return (
        <g>
          <rect x="39" y="48.5" width="18.5" height="12" rx="4" fill="#0D0B12" stroke="#F8FAFC" strokeWidth="2.1" />
          <rect x="62.5" y="48.5" width="18.5" height="12" rx="4" fill="#0D0B12" stroke="#F8FAFC" strokeWidth="2.1" />
          <path d="M57.5 52.5 L62.5 52.5" stroke="#F8FAFC" strokeWidth="2.2" />
          <circle cx="40.8" cy="50.2" r="1" fill={GOLD} />
          <circle cx="79.2" cy="50.2" r="1" fill={GOLD} />
          <line x1="42" y1="51.5" x2="46.5" y2="56" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="65.5" y1="51.5" x2="70" y2="56" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    case 19: // Creole Mari de Aur — prinse direct pe lobul urechii
      return (
        <g>
          <circle cx="37.2" cy="65.5" r="6.8" fill="none" stroke={GOLD} strokeWidth="2.2" />
          <circle cx="82.8" cy="65.5" r="6.8" fill="none" stroke={GOLD} strokeWidth="2.2" />
          <circle cx="37.5" cy="58.7" r="1.5" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.4" />
          <circle cx="82.5" cy="58.7" r="1.5" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.4" />
          <path d="M32.5 62.5 Q33.8 60 36 59.5" fill="none" stroke={GOLD_PALE} strokeWidth="1" strokeLinecap="round" />
          <path d="M78 62.5 Q79.3 60 81.5 59.5" fill="none" stroke={GOLD_PALE} strokeWidth="1" strokeLinecap="round" />
        </g>
      );
    case 20: // Evantai de bani 100$ — poziționat curat lângă obraz/umăr
      return (
        <g>
          {[-38, -18, 2, 22].map((a, i) => (
            <g key={a} transform={`rotate(${a} 88 94)`}>
              <rect x="82.5" y="69" width="11" height="24" rx="1.6" fill={i % 2 ? '#15803D' : '#16A34A'} stroke="#BBF7D0" strokeWidth="0.9" />
              <rect x="84.4" y="71.6" width="7.2" height="18.5" rx="1" fill="none" stroke="#86EFAC" strokeWidth="0.6" />
              {i === 3 && (
                <text x="88" y="84" textAnchor="middle" fontSize="8" fontWeight="900" fill="#DCFCE7">$</text>
              )}
            </g>
          ))}
          <circle cx="88" cy="94" r="2.3" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.5" />
        </g>
      );
    case 21: // Ochelari Toxic (vizieră sport neon)
      return (
        <g>
          <path
            d="M38.5 49.5 L81.5 49.5 L79.5 59 Q70 61.5 60 56.5 Q50 61.5 40.5 59 Z"
            fill="#84CC16"
            fillOpacity="0.74"
            stroke="#ECFCCB"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="43" y1="52.2" x2="55" y2="52.2" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="65" y1="52.5" x2="72" y2="56.5" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="77.8" cy="52.3" r="1.3" fill="#ECFCCB" />
        </g>
      );
    case 22: // Tatuaje Față — lacrimă + stea + cruciuliță
      return (
        <g fill="#1E293B" opacity="0.88">
          <path d="M47 59.5 Q45.4 62.8 47 64.2 Q48.6 62.8 47 59.5 Z" />
          <polygon points="75,44.5 75.9,46.9 78.4,46.9 76.4,48.4 77.2,50.8 75,49.4 72.8,50.8 73.6,48.4 71.6,46.9 74.1,46.9" />
          <path d="M75 61 L75 66 M73 62.6 L77 62.6" stroke="#1E293B" strokeWidth="1.05" strokeLinecap="round" />
        </g>
      );
    case 23: // Microfon 24K — ținut lateral lângă zâmbet (nu acoperă gura!)
      return (
        <g>
          <path d="M74 73.5 L85 95" stroke={GOLD} strokeWidth="4.6" strokeLinecap="round" />
          <path d="M74 73.5 L85 95" stroke={GOLD_DARK} strokeWidth="1" strokeLinecap="round" opacity="0.55" />
          <rect x="75" y="78.8" width="5.8" height="2.4" rx="1" fill="#181220" transform="rotate(-27 77.9 80)" />
          <circle cx="72" cy="70" r="5.5" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.95" />
          <g stroke={GOLD_DARK} strokeWidth="0.6" opacity="0.8">
            <path d="M67.2 68.2 L76.8 68.2 M66.8 70.3 L77.2 70.3 M67.6 72.5 L76.4 72.5" />
            <path d="M69.6 65 L69.6 75 M72 64.5 L72 75.5 M74.4 65 L74.4 75" />
          </g>
          <circle cx="70" cy="67.8" r="1.1" fill="#FFFFFF" opacity="0.85" />
        </g>
      );
    case 24: // Ochelari Rubin (octogonali eleganți cu brațe)
      return (
        <g>
          <path d="M40.5 52 L37 53 M79.5 52 L83 53" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
          <polygon
            points="45.8,47.5 52.2,47.5 56.8,51.5 56.8,57 52.2,61 45.8,61 41.2,57 41.2,51.5"
            fill="#DC2626"
            fillOpacity="0.72"
            stroke={GOLD}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <polygon
            points="67.8,47.5 74.2,47.5 78.8,51.5 78.8,57 74.2,61 67.8,61 63.2,57 63.2,51.5"
            fill="#DC2626"
            fillOpacity="0.72"
            stroke={GOLD}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <line x1="56.8" y1="52.5" x2="63.2" y2="52.5" stroke={GOLD} strokeWidth="1.9" />
          <path d="M44.2 51 L48 54.8 M66.2 51 L70 54.8" stroke="#FECACA" strokeOpacity="0.85" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      );
    case 25: // Lanț Nas–Ureche — vizibil și strălucitor
      return (
        <g>
          <circle cx="62.6" cy="59.8" r="2.2" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.7" />
          <circle cx="62.6" cy="59.8" r="1" fill={DIAMOND} />
          <path
            d="M64.4 61.2 Q73.5 70.5 82.6 58.2"
            fill="none"
            stroke={GOLD}
            strokeWidth="1.8"
            strokeDasharray="2.2 1.1"
            strokeLinecap="round"
          />
          <path
            d="M64.6 62.6 Q73.5 72.5 82.6 59.5"
            fill="none"
            stroke={GOLD_PALE}
            strokeWidth="0.9"
            strokeDasharray="1.4 2"
            strokeLinecap="round"
          />
          <circle cx="83" cy="57.8" r="2.3" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.7" />
          <circle cx="37" cy="57.8" r="2.1" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.7" />
        </g>
      );
    case 26: // Telefon de Aur Pro — lipit natural de ureche
      return (
        <g transform="rotate(14 85 57)">
          <rect x="79.5" y="45" width="11.5" height="23.5" rx="2.8" fill={GOLD} stroke={GOLD_PALE} strokeWidth="1" />
          <rect x="81" y="46.8" width="8.5" height="19.8" rx="1.7" fill="#D99B1A" stroke={GOLD_DARK} strokeWidth="0.55" />
          {/* Triple Pro camera module */}
          <rect x="81.6" y="47.4" width="4.6" height="5" rx="1.1" fill="#181220" stroke={GOLD_PALE} strokeWidth="0.45" />
          <circle cx="83.1" cy="48.9" r="0.85" fill="#60A5FA" />
          <circle cx="83.1" cy="51.1" r="0.85" fill="#60A5FA" />
          <circle cx="85" cy="50" r="0.85" fill="#60A5FA" />
          <polygon points="85.2,57 87.2,59.5 85.2,62 83.2,59.5" fill={DIAMOND} stroke={GOLD_DARK} strokeWidth="0.45" />
          <line x1="87.8" y1="53" x2="87.8" y2="63" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.9" strokeLinecap="round" />
        </g>
      );
    case 27: // Ochelari Cat-Eye roz cu strasuri — poziționați precis pe ochi
      return (
        <g>
          <path
            d="M36 47.5 Q46.5 49.5 57 51.5 Q56.5 59.5 49 60.5 Q41 60 40 53 Z"
            fill="#1F0A1A"
            fillOpacity="0.9"
            stroke="#F472B6"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M84 47.5 Q73.5 49.5 63 51.5 Q63.5 59.5 71 60.5 Q79 60 80 53 Z"
            fill="#1F0A1A"
            fillOpacity="0.9"
            stroke="#F472B6"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M57 52.8 Q60 51.2 63 52.8" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.6" />
          <g fill="#FFFFFF">
            <circle cx="38" cy="48.4" r="1" />
            <circle cx="41" cy="49.3" r="0.8" />
            <circle cx="82" cy="48.4" r="1" />
            <circle cx="79" cy="49.3" r="0.8" />
          </g>
        </g>
      );
    case 28: // Mască Venețiană aurie cu pană curbată
      return (
        <g>
          {/* Graceful masquerade plume */}
          <path d="M81 48 C88 41, 93 33, 92 22 C87 28, 84 36, 79 46 Z" fill="#9333EA" stroke="#E9D5FF" strokeWidth="0.7" />
          <path d="M82 47 C89 43, 96 38, 97 29 C91 34, 87 40, 81 47 Z" fill="#C026D3" opacity="0.85" />
          <path d="M82 47 C86 39, 90 32, 91.5 24" fill="none" stroke={GOLD_LIGHT} strokeWidth="0.9" strokeLinecap="round" />
          <path
            d="M36 50.5 C40 44.5, 52 44.5, 58 49.5 Q60 51.5 62 49.5 C68 44.5, 80 44.5, 84 50.5 C83 57.5, 75 61.5, 68 59.5 Q62 57.5 60 55.5 Q58 57.5 52 59.5 C45 61.5, 37 57.5, 36 50.5 Z"
            fill={GOLD}
            stroke={GOLD_DARK}
            strokeWidth="0.95"
          />
          <ellipse cx="51" cy="53" rx="5.5" ry="3.6" fill="#140A1E" stroke={GOLD_PALE} strokeWidth="0.6" />
          <ellipse cx="69" cy="53" rx="5.5" ry="3.6" fill="#140A1E" stroke={GOLD_PALE} strokeWidth="0.6" />
          <circle cx="51" cy="53" r="2.3" fill="#2A1A2E" />
          <circle cx="69" cy="53" r="2.3" fill="#2A1A2E" />
          <circle cx="52" cy="52.2" r="0.8" fill="#FFFFFF" />
          <circle cx="70" cy="52.2" r="0.8" fill="#FFFFFF" />
          <path d="M39 51 Q42 48 45 48.5 M81 51 Q78 48 75 48.5" fill="none" stroke={GOLD_DARK} strokeWidth="0.85" />
          <polygon points="60,47.2 61.9,49.6 60,52 58.1,49.6" fill="#E11D74" stroke={GOLD_PALE} strokeWidth="0.65" />
        </g>
      );
    case 29: // Combo Baron — Cartier + Grillz + Diamante
      return (
        <g>
          <CartierGlasses />
          <GoldGrillz />
          <DiamondStuds />
        </g>
      );
    case 30: // Ochelari Pixel (Thug Life)
      return (
        <g>
          {/* Main pixelated frame */}
          <rect x="38" y="49" width="44" height="3.5" fill="#0B090F" />
          <rect x="40.5" y="52.5" width="16.5" height="3.5" fill="#0B090F" />
          <rect x="43" y="56" width="11.5" height="3" fill="#0B090F" />
          <rect x="63" y="52.5" width="16.5" height="3.5" fill="#0B090F" />
          <rect x="65.5" y="56" width="11.5" height="3" fill="#0B090F" />
          {/* Iconic white pixel reflections */}
          <rect x="43" y="52.5" width="2.8" height="2.8" fill="#FFFFFF" />
          <rect x="46.2" y="55.3" width="2.8" height="2.8" fill="#FFFFFF" />
          <rect x="65.5" y="52.5" width="2.8" height="2.8" fill="#FFFFFF" />
          <rect x="68.7" y="55.3" width="2.8" height="2.8" fill="#FFFFFF" />
          {/* 24K gold bridge pixel accent */}
          <rect x="58.5" y="49.4" width="3" height="2.6" fill={GOLD} />
        </g>
      );
    case 31: // Trandafir în Gură
      return (
        <g>
          {/* Green stem clamped cleanly between lips */}
          <path d="M61.5 66.5 Q73 68.5 85 73" fill="none" stroke="#15803D" strokeWidth="2.1" strokeLinecap="round" />
          {/* Emerald leaves */}
          <path d="M72 68.5 C74 64.5, 78.5 64.5, 77.5 68.5 Z" fill="#16A34A" />
          <path d="M74.5 70 C75 74, 79.5 74.8, 80 70.8 Z" fill="#15803D" />
          {/* Crimson rose bloom at end of stem */}
          <RoseBloom cx={86.5} cy={73.5} scale={0.95} />
        </g>
      );
    case 32: // Ochelari Flacără
      return (
        <g>
          <path d="M57 53 Q60 51.2 63 53" fill="none" stroke={GOLD} strokeWidth="1.8" />
          {/* Left sculpted flame lens */}
          <path
            d="M57 52 C55 48, 49 48.5, 45 50 C42 47.5, 38 45.5, 34 46.5 C37.5 49.2, 38.8 51.5, 36 53.5 C39.5 54, 41 55.2, 38.5 57.8 C44 59.8, 55.5 60, 57 52 Z"
            fill="#EA580C"
            fillOpacity="0.86"
            stroke="#FDE047"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Right sculpted flame lens */}
          <path
            d="M63 52 C65 48, 71 48.5, 75 50 C78 47.5, 82 45.5, 86 46.5 C82.5 49.2, 81.2 51.5, 84 53.5 C80.5 54, 79 55.2, 81.5 57.8 C76 59.8, 64.5 60, 63 52 Z"
            fill="#EA580C"
            fillOpacity="0.86"
            stroke="#FDE047"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Fiery yellow-gold inner gleam */}
          <path d="M43 52 Q48 50.5 53 53 M77 52 Q72 50.5 67 53" fill="none" stroke="#FEF08A" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 33: // Șampanie VIP — cupă de cristal cu bule aurii
      return (
        <g transform="rotate(14 86 78)">
          {/* Flute glass body */}
          <path
            d="M80 60 L90 60 L88.2 76 C87.8 79.5, 82.2 79.5, 81.8 76 Z"
            fill="#E0F7FF"
            fillOpacity="0.28"
            stroke="#F8FAFC"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Bubbling 24K gold champagne */}
          <path d="M81 65.5 L89 65.5 L88 75.5 C87.6 78.6, 82.4 78.6, 82 75.5 Z" fill={GOLD} fillOpacity="0.88" />
          <line x1="81" y1="65.5" x2="89" y2="65.5" stroke={GOLD_PALE} strokeWidth="1.1" />
          {/* Stem & base */}
          <line x1="85" y1="79" x2="85" y2="91" stroke="#F8FAFC" strokeWidth="1.4" />
          <line x1="80.5" y1="91" x2="89.5" y2="91" stroke="#F8FAFC" strokeWidth="1.6" strokeLinecap="round" />
          {/* Fizz sparkles */}
          <circle cx="83.8" cy="69" r="0.9" fill="#FFFFFF" />
          <circle cx="86.3" cy="72" r="0.8" fill="#FFFFFF" />
          <circle cx="85" cy="56.5" r="1.2" fill={GOLD_PALE} />
          <circle cx="88.5" cy="54" r="0.9" fill="#FFFFFF" />
        </g>
      );
    case 34: // Cercei Cruce 24K — prinși curat pe lobul ambelor urechi
      return (
        <g>
          {[37.2, 82.8].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="58.6" r="1.7" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.2" />
              <rect x={cx - 1.2} y="60.4" width="2.4" height="10.2" rx="0.7" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.45" />
              <rect x={cx - 3.6} y="62.8" width="7.2" height="2.3" rx="0.7" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.45" />
              <circle cx={cx} cy="64" r="0.95" fill={DIAMOND} />
            </g>
          ))}
        </g>
      );
    default:
      void gender;
      return null;
  }
}

/* ----------------------------------------------------------------------------
 * OUTFITS
 * ------------------------------------------------------------------------- */

export function renderExtraOutfit(
  gender: Gender,
  outfit: number,
  skinBase: string,
  goldGradId: string
): ReactNode {
  const gold = `url(#${goldGradId})`;

  if (gender === 'm') {
    switch (outfit) {
      case 15: // Geacă Puffer 24K
        return (
          <g>
            <path d={BODY_PATH} fill={gold} />
            <g fill="none" stroke={GOLD_DARK} strokeWidth="1.3" opacity="0.55">
              <path d="M17 104 Q60 96 103 104" />
              <path d="M15 115 Q60 107 105 115" />
            </g>
            <path d="M42 83 Q60 93 78 83 L80 91 Q60 101 40 91 Z" fill="#D9A520" stroke={GOLD_DARK} strokeWidth="0.8" />
            <line x1="60" y1="96" x2="60" y2="122" stroke={GOLD_DARK} strokeWidth="1.6" />
            <rect x="58.2" y="96" width="3.6" height="5" rx="1" fill="#181220" />
          </g>
        );
      case 16: // Cămașă Satin Albastru Regal + lanț
        return (
          <g>
            <path d={BODY_PATH} fill="#1E3A8A" />
            <path d="M26 106 Q32 99 39 101 M94 106 Q88 99 81 101" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="3" strokeLinecap="round" />
            <VNeck skinBase={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#2B4CB3" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#2B4CB3" />
            <GoldChain goldGradId={goldGradId} />
            <circle cx="60" cy="108" r="1.6" fill={GOLD} />
            <circle cx="60" cy="116" r="1.6" fill={GOLD} />
          </g>
        );
      case 17: // Costum Roz Miami — revere curate + tricou negru + lanț 24K
        return (
          <g>
            <path d={BODY_PATH} fill="#F472B6" />
            <path d="M49 82 L60 108 L71 82 Z" fill="#141018" />
            <path d="M44 82.5 L58.5 108 L48 105 L39 89 Z" fill="#DB2777" stroke="#9D174D" strokeWidth="0.6" />
            <path d="M76 82.5 L61.5 108 L72 105 L81 89 Z" fill="#DB2777" stroke="#9D174D" strokeWidth="0.6" />
            <path d="M76 101 L84 100 L83 104 L77 105 Z" fill="#FFFFFF" />
            <path d="M51 86 Q60 99 69 86" fill="none" stroke={gold} strokeWidth="2.1" strokeLinecap="round" />
          </g>
        );
      case 18: // Tricou REGE cu coroană
        return (
          <g>
            <path d={BODY_PATH} fill="#121018" />
            <path d="M48 84 Q60 94 72 84" fill="none" stroke={GOLD} strokeWidth="2.2" />
            <polygon points="53,103 54,96.5 57,99.5 60,95 63,99.5 66,96.5 67,103" fill={gold} />
            <text x="60" y="115" textAnchor="middle" fontSize="10.5" fontWeight="900" letterSpacing="1" fill={GOLD_LIGHT}>
              REGE
            </text>
          </g>
        );
      case 19: // Maiou Alb + Lanț cu Diamant — croială atletică curată
        return (
          <g>
            <path d={BODY_PATH} fill={skinBase} />
            <path
              d="M31 122 C33 108, 37 102, 41 94 L42 84 L48.5 83.5 Q60 99 71.5 83.5 L78 84 L79 94 C83 102, 87 108, 89 122 Z"
              fill="#F7F7F5"
              stroke="#E2DFD7"
              strokeWidth="1"
            />
            <path d="M48.5 83.5 Q60 99 71.5 83.5" fill="none" stroke="#D5D0C6" strokeWidth="1.2" />
            <path d="M45 84 Q60 107 75 84" fill="none" stroke={gold} strokeWidth="3.6" strokeLinecap="round" />
            <polygon points="60,99.5 65,105.5 60,113 55,105.5" fill={DIAMOND} stroke={GOLD} strokeWidth="1.3" />
            <path d="M57.5 104.5 L60 102 L62.5 104.5" fill="none" stroke="#FFFFFF" strokeWidth="0.9" />
          </g>
        );
      case 20: // Cămașă Zebra — cu guler descheiat + lanț
        return (
          <g>
            <path d={BODY_PATH} fill="#F4F4F2" />
            <ZebraStripes clipId={`${goldGradId}-zm`} clipPath={BODY_PATH} />
            <VNeck skinBase={skinBase} depth={99} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#18151D" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#18151D" />
            <GoldChain goldGradId={goldGradId} deep={101} width={3.1} />
          </g>
        );
      case 21: // Trening Roșu cu dungi albe
        return (
          <g>
            <path d={BODY_PATH} fill="#B91C1C" />
            <g stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round">
              <path d="M23 91 L45 83.5 M21 96 L44 88 M19.5 101 L42 93" />
              <path d="M97 91 L75 83.5 M99 96 L76 88 M100.5 101 L78 93" />
            </g>
            <line x1="60" y1="84" x2="60" y2="122" stroke="#FFFFFF" strokeWidth="1.8" />
            <rect x="46" y="81" width="28" height="7" rx="3" fill="#991B1B" stroke="#FFFFFF" strokeWidth="1" />
            <rect x="58.3" y="88" width="3.4" height="5" rx="1" fill={GOLD} />
          </g>
        );
      case 22: // Cămașă Monogram Maro (diamante + coroane aurii)
        return (
          <g>
            <path d={BODY_PATH} fill="#5C3A1E" />
            <g fill={GOLD} opacity="0.85">
              {[
                [26, 104], [40, 112], [80, 112], [94, 104], [34, 96], [86, 96], [48, 118], [72, 118],
              ].map(([x, y], i) =>
                i % 2 === 0 ? (
                  <polygon key={i} points={`${x},${y - 3} ${x + 2.4},${y} ${x},${y + 3} ${x - 2.4},${y}`} />
                ) : (
                  <circle key={i} cx={x} cy={y} r="1.9" fill="none" stroke={GOLD} strokeWidth="1" />
                )
              )}
            </g>
            <VNeck skinBase={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#7A5230" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#7A5230" />
            <GoldChain goldGradId={goldGradId} width={3} />
          </g>
        );
      case 23: // Costum Verde Smarald + cravată aurie
        return (
          <g>
            <path d={BODY_PATH} fill="#065F46" />
            <path d="M50 82 L60 108 L70 82 Z" fill="#F8F5EE" />
            <path d="M44 83 L58 108 L49 105 L40 89 Z" fill="#047857" stroke={GOLD} strokeWidth="0.9" />
            <path d="M76 83 L62 108 L71 105 L80 89 Z" fill="#047857" stroke={GOLD} strokeWidth="0.9" />
            <path d="M57.5 85 L62.5 85 L63.5 91 L60 106 L56.5 91 Z" fill={gold} stroke={GOLD_DARK} strokeWidth="0.6" />
            <path d="M57.5 85 L62.5 85 L61.5 88.5 L58.5 88.5 Z" fill={GOLD_DARK} />
          </g>
        );
      case 24: // Blană Albă Baron — guler bogat sculptat + medalion 24K
        return (
          <g>
            <path d={BODY_PATH} fill="#ECE7DE" />
            <path d="M50 82 L60 108 L70 82 Z" fill="#141016" />
            {/* Lush sculpted white fur shawl lapels */}
            <path
              d="M22 103 C22 86, 36 79, 49 83 C54 85, 57 90, 60 95 C63 90, 66 85, 71 83 C84 79, 98 86, 98 103 C90 108, 79 104, 71 98 L60 106 L49 98 C41 104, 30 108, 22 103 Z"
              fill="#FBF9F4"
              stroke="#D8D0C2"
              strokeWidth="1.2"
            />
            <path d="M31 94 Q38 87 47 89 M89 94 Q82 87 73 89" fill="none" stroke="#E5DFD4" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M48 86 Q60 105 72 86" fill="none" stroke={gold} strokeWidth="4.2" strokeLinecap="round" />
            <circle cx="60" cy="101.5" r="4" fill={gold} stroke={GOLD_PALE} strokeWidth="0.9" />
          </g>
        );
      case 25: // Cămașă Paiete Argintii — strălucire metalică
        return (
          <g>
            <path d={BODY_PATH} fill="#64748B" />
            <g>
              {[
                [24, 102], [32, 95], [40, 104], [29, 112], [44, 114], [52, 108], [88, 95], [96, 102],
                [80, 104], [91, 112], [76, 114], [68, 108], [36, 119], [84, 119], [60, 116], [49, 100], [71, 100],
              ].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.1 : 1.5} fill={i % 2 ? '#FFFFFF' : '#CBD5E1'} opacity={i % 3 === 0 ? 0.95 : 0.78} />
              ))}
            </g>
            <VNeck skinBase={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#475569" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#475569" />
            <path d="M46 84 Q60 102 74 84" fill="none" stroke="#F8FAFC" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 26: // Ie de Lăutar
        return (
          <g>
            <path d={BODY_PATH} fill="#FAF7F0" />
            <path d="M50 83 Q60 90 70 83" fill="none" stroke="#B91C1C" strokeWidth="2" />
            <g fill="#B91C1C">
              {[92, 99, 106, 113, 120].map((y) => (
                <polygon key={y} points={`60,${y - 3} 63,${y} 60,${y + 3} 57,${y}`} />
              ))}
            </g>
            <g fill="#111014">
              {[95.5, 102.5, 109.5, 116.5].map((y) => (
                <circle key={y} cx="60" cy={y} r="0.9" />
              ))}
            </g>
            <g stroke="#B91C1C" strokeWidth="1.6" fill="none" strokeLinecap="round">
              <path d="M22 98 L36 89 M24 103 L38 94" />
              <path d="M98 98 L84 89 M96 103 L82 94" />
            </g>
            <g fill="#111014">
              <circle cx="30" cy="96.5" r="1" />
              <circle cx="90" cy="96.5" r="1" />
            </g>
          </g>
        );
      case 27: // Cămașă cu Dolari — imprimeu decupat curat
        return (
          <g>
            <defs>
              <clipPath id={`${goldGradId}-dl`}>
                <path d={BODY_PATH} />
              </clipPath>
            </defs>
            <path d={BODY_PATH} fill="#14532D" />
            <g clipPath={`url(#${goldGradId}-dl)`} fill="#86EFAC" fontWeight="900" fontSize="8.5" textAnchor="middle" opacity="0.9">
              <text x="27" y="106">$</text>
              <text x="38" y="97">$</text>
              <text x="41" y="114">$</text>
              <text x="53" y="119">$</text>
              <text x="67" y="119">$</text>
              <text x="79" y="114">$</text>
              <text x="82" y="97">$</text>
              <text x="93" y="106">$</text>
            </g>
            <VNeck skinBase={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#166534" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#166534" />
            <GoldChain goldGradId={goldGradId} />
          </g>
        );
      case 28: // Geacă Varsity cu Coroană
        return (
          <g>
            <path d={BODY_PATH} fill="#4C1D95" />
            <path d="M14 122 C15 104, 22 94, 30 89 L34 122 Z" fill="#F5EBDD" />
            <path d="M106 122 C105 104, 98 94, 90 89 L86 122 Z" fill="#F5EBDD" />
            <path d="M44 82 Q60 96 76 82" fill="none" stroke={GOLD} strokeWidth="4" />
            <path d="M44 82 Q60 96 76 82" fill="none" stroke="#4C1D95" strokeWidth="1.2" />
            <polygon points="40,110 41,102.5 44.5,106 47,101 49.5,106 53,102.5 54,110" fill={gold} stroke={GOLD_DARK} strokeWidth="0.6" />
            <g fill="#F5EBDD">
              <circle cx="60" cy="100" r="1.4" />
              <circle cx="60" cy="108" r="1.4" />
              <circle cx="60" cy="116" r="1.4" />
            </g>
          </g>
        );
      case 29: // Mantie Regală — catifea roșie + hermină + medalion
        return (
          <g>
            <path d={BODY_PATH} fill="#9F1239" />
            <path d="M48 84 L60 110 L72 84 Z" fill={gold} />
            <ErmineCollar />
            <path d="M42 90 Q60 116 78 90" fill="none" stroke={gold} strokeWidth="2.6" strokeDasharray="3 1.4" />
            <circle cx="60" cy="110" r="6" fill={gold} stroke={GOLD_PALE} strokeWidth="1" />
            <polygon points="60,106.5 63,110 60,113.5 57,110" fill="#DC2626" stroke={GOLD_PALE} strokeWidth="0.6" />
          </g>
        );
      case 30: // Hanorac BO$$ — negru de lux cu print auriu 24K BO$$
        return (
          <g>
            <path d={BODY_PATH} fill="#110E18" />
            <path d="M43 82 Q60 94 77 82" fill="none" stroke="#261F36" strokeWidth="5" />
            <path d="M48 84 Q60 93.5 72 84" fill="none" stroke={gold} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="50" y1="88" x2="50" y2="96.5" stroke={GOLD_LIGHT} strokeWidth="1.2" strokeLinecap="round" />
            <line x1="70" y1="88" x2="70" y2="96.5" stroke={GOLD_LIGHT} strokeWidth="1.2" strokeLinecap="round" />
            <text
              x="60"
              y="112"
              textAnchor="middle"
              fontSize="14"
              fontWeight="900"
              letterSpacing="0.9"
              fill={gold}
              stroke={GOLD_DARK}
              strokeWidth="0.35"
            >
              BO$$
            </text>
            <path d="M39 115.5 L81 115.5" stroke={GOLD} strokeWidth="1.2" strokeOpacity="0.75" strokeLinecap="round" />
          </g>
        );
      case 31: // Geacă Vultur 24K — emblemă vultur regal auriu cu aripi desfăcute
        return (
          <g>
            <path d={BODY_PATH} fill="#100D15" />
            <path d="M22 93 L45 84 M98 93 L75 84" stroke={GOLD} strokeWidth="1.5" strokeOpacity="0.65" strokeLinecap="round" />
            <path d="M47 83 Q60 92 73 83" fill="none" stroke={GOLD} strokeWidth="2.2" />
            {/* Heroic golden imperial spread-wing eagle crest */}
            <g fill={gold} stroke={GOLD_DARK} strokeWidth="0.55" strokeLinejoin="round">
              {/* Left wing feathers */}
              <path d="M56.5 103.5 L31 95.5 L35 100.8 L30.5 102.2 L36.8 106.2 L33.5 108 L42 110.5 L54.5 108.5 Z" />
              {/* Right wing feathers */}
              <path d="M63.5 103.5 L89 95.5 L85 100.8 L89.5 102.2 L83.2 106.2 L86.5 108 L78 110.5 L65.5 108.5 Z" />
              {/* Eagle body & tail */}
              <path d="M56 101.5 L64 101.5 L63 113.5 L65.8 118 L60 116 L54.2 118 L57 113.5 Z" />
              {/* Eagle head looking right */}
              <path d="M57 101 C57 95.5, 62.8 95.5, 64 98.5 L67 99.6 L63.5 101.2 Z" />
            </g>
            <path d="M40 101 L52 105 M80 101 L68 105" stroke={GOLD_DARK} strokeWidth="0.65" strokeLinecap="round" opacity="0.65" />
            <circle cx="61.8" cy="98.3" r="0.75" fill="#100D15" />
          </g>
        );
      case 32: // Cămașă Trandafir — mătase neagră-vișinie cu trandafir mare brodat
        return (
          <g>
            <path d={BODY_PATH} fill="#170C14" />
            <path d="M20 122 C24 96, 38 86, 60 86 C82 86, 96 96, 100 122 Z" fill="#2A0B1B" opacity="0.55" />
            <VNeck skinBase={skinBase} depth={98} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#3B1024" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#3B1024" />
            <GoldChain goldGradId={goldGradId} deep={99} width={2.8} />
            {/* Embroidered golden-thorned crimson rose prominently across chest */}
            <path d="M64 119 Q70 112 73 105" fill="none" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M68.5 113 C63 111, 62 106.5, 67.5 108 Z" fill="#16A34A" />
            <path d="M71 114 C76.5 113.5, 77.5 109.5, 72.5 109.5 Z" fill="#15803D" />
            <RoseBloom cx={74} cy={104} scale={1.22} />
            {/* Matching rose accent on opposite lapel */}
            <path d="M42 111.5 C36.5 109.5, 36.5 106, 41.5 107.5 Z" fill="#16A34A" />
            <RoseBloom cx={43.5} cy={104.5} scale={0.85} />
          </g>
        );
      default:
        return null;
    }
  }

  switch (outfit) {
    case 10: // Rochie Paiete Argintii — strălucire metalică
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C22 96, 38 92, 60 95 C82 92, 98 96, 102 122 Z" fill="#64748B" />
          <g opacity="0.92">
            {[
              [34, 104], [48, 109], [64, 103], [80, 109], [42, 117], [70, 117], [57, 119], [28, 114], [89, 115], [56, 102], [75, 101],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i % 2 ? 1.5 : 2.1} fill={i % 3 === 0 ? '#FFFFFF' : '#E2E8F0'} />
            ))}
          </g>
          <path d="M47 85 Q60 94 73 85" fill="none" stroke={DIAMOND} strokeWidth="2" strokeDasharray="2 2" strokeLinecap="round" />
        </g>
      );
    case 11: // Corset Roz + Perle
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M19 122 C23 97, 39 94, 60 97 C81 94, 97 97, 101 122 Z" fill="#F472B6" stroke="#DB2777" strokeWidth="0.8" />
          <path d="M60 98 L60 122" stroke="#BE185D" strokeWidth="1.2" />
          <path d="M55.5 103 L64.5 107 M64.5 103 L55.5 107 M55.5 110 L64.5 114 M64.5 110 L55.5 114" stroke="#FFF1F7" strokeWidth="1.1" />
          <path d="M38 99 Q42 109 40 122 M82 99 Q78 109 80 122" fill="none" stroke="#DB2777" strokeWidth="1.2" />
          <path d="M47 85 Q60 95 73 85" fill="none" stroke="#FFF8EB" strokeWidth="3.2" strokeDasharray="0.1 4.2" strokeLinecap="round" />
          <circle cx="60" cy="93.5" r="2.4" fill="#FFF8EB" />
        </g>
      );
    case 12: // Rochie Albastru Regal (umeri goi, decolteu ridicat elegant)
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M16 122 C18 98, 33 93, 60 96 C87 93, 102 98, 104 122 Z" fill="#1D4ED8" />
          <path d="M17 104 Q32 95 60 99 Q88 95 103 104" fill="none" stroke="#60A5FA" strokeWidth="2.4" />
          <path d="M24 112 Q42 106 60 109 Q78 106 96 112" fill="none" stroke="#3B82F6" strokeOpacity="0.65" strokeWidth="1.6" />
          <rect x="50" y="80.5" width="20" height="4" rx="2" fill="#0F172A" stroke={GOLD} strokeWidth="0.7" />
          <polygon points="60,83 62.6,86.2 60,89.4 57.4,86.2" fill={DIAMOND} stroke={GOLD} strokeWidth="0.8" />
        </g>
      );
    case 13: // Sacou Alb Boss Lady
      return (
        <g>
          <path d={BODY_PATH} fill="#FAFAF7" />
          <path d="M50 82 L60 104 L70 82 Z" fill="#141016" />
          <path d="M45 83 L58 104 L49 103 L41 90 Z" fill="#E8E4DA" stroke={GOLD} strokeWidth="0.8" />
          <path d="M75 83 L62 104 L71 103 L79 90 Z" fill="#E8E4DA" stroke={GOLD} strokeWidth="0.8" />
          <GoldChain goldGradId={goldGradId} deep={98} width={2.4} />
          <circle cx="52" cy="112" r="2" fill={gold} />
          <circle cx="68" cy="112" r="2" fill={gold} />
        </g>
      );
    case 14: // Top Zebra + choker auriu
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C22 95, 38 92, 60 95 C82 92, 98 95, 102 122 Z" fill="#F4F4F2" />
          <ZebraStripes
            clipId={`${goldGradId}-zf`}
            clipPath="M18 122 C22 95, 38 92, 60 95 C82 92, 98 95, 102 122 Z"
          />
          <rect x="49" y="81.5" width="22" height="4.2" rx="2" fill={gold} />
        </g>
      );
    case 15: // Rochie Mov + Boa de Pene Roz — pene moi stratificate
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C22 96, 38 93, 60 96 C82 93, 98 96, 102 122 Z" fill="#6B21A8" />
          {/* Soft draped feather boa shawl */}
          <path
            d="M15 113 C15 95, 28 84, 44 87 C49 88, 52 93, 47 97 C38 101, 29 109, 23 118 Z"
            fill="#F472B6"
          />
          <path
            d="M105 113 C105 95, 92 84, 76 87 C71 88, 68 93, 73 97 C82 101, 91 109, 97 118 Z"
            fill="#F472B6"
          />
          <path
            d="M18 110 C19 95, 30 86, 44 89 C42 94, 34 101, 25 112 M102 110 C101 95, 90 86, 76 89 C78 94, 86 101, 95 112"
            fill="#F9A8D4"
          />
          <path
            d="M23 101 Q31 92 41 91 M21 108 Q30 99 38 97 M97 101 Q89 92 79 91 M99 108 Q90 99 82 97"
            fill="none"
            stroke="#FCE7F3"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.85"
          />
          <polygon points="60,91 63.2,95 60,99 56.8,95" fill={DIAMOND} stroke={GOLD} strokeWidth="0.85" />
        </g>
      );
    case 16: // Geacă de Piele + Lanțuri Aurii
      return (
        <g>
          <path d={BODY_PATH} fill="#141217" />
          <path d="M50 82 L60 104 L70 82 Z" fill="#F5F0E6" />
          <path d="M44 83 L56 104 L47 105 L38 91 Z" fill="#26222C" stroke="#4A4454" strokeWidth="1" />
          <path d="M76 83 L64 104 L73 105 L82 91 Z" fill="#26222C" stroke="#4A4454" strokeWidth="1" />
          <path d="M48 85 Q60 96 72 85" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.6" />
          <path d="M46 86 Q60 104 74 86" fill="none" stroke={gold} strokeWidth="2.6" />
          <path d="M84 100 L88 116" stroke="#9CA3AF" strokeWidth="1.2" />
        </g>
      );
    case 17: // Ie Glam + Salbă de Galbeni
      return (
        <g>
          <path d={BODY_PATH} fill="#FAF7F0" />
          <g stroke="#B91C1C" strokeWidth="1.6" fill="none" strokeLinecap="round">
            <path d="M22 100 L36 90 M24 105 L38 95" />
            <path d="M98 100 L84 90 M96 105 L82 95" />
          </g>
          <g fill="#111014">
            <circle cx="30" cy="97.5" r="1" />
            <circle cx="90" cy="97.5" r="1" />
          </g>
          <path d="M50 83 Q60 89 70 83" fill="none" stroke="#B91C1C" strokeWidth="1.8" />
          <GoldCoinNecklace goldGradId={goldGradId} />
        </g>
      );
    case 18: // Rochie Roz Neon Bandeau — decolteu bine proporționat
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C20 97, 35 93, 60 95.5 C85 93, 100 97, 102 122 Z" fill="#FF2D95" />
          <path d="M22 102 Q40 96 60 99 Q80 96 98 102" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" />
          <path d="M47 85 Q60 93.5 73 85" fill="none" stroke={gold} strokeWidth="1.8" />
          <path d="M45 86 Q60 98.5 75 86" fill="none" stroke={gold} strokeWidth="1.4" />
          <circle cx="60" cy="92.5" r="2.1" fill={gold} />
        </g>
      );
    case 19: // Mantie de Regină — catifea roșie + hermină + perle
      return (
        <g>
          <path d={BODY_PATH} fill="#9F1239" />
          <path d="M48 83 L60 104 L72 83 Z" fill={skinBase} />
          <ErmineCollar />
          <path d="M47 85 Q60 97 73 85" fill="none" stroke="#FFF8EB" strokeWidth="3" strokeDasharray="0.1 4" strokeLinecap="round" />
          <polygon points="60,93 63.5,97 60,101 56.5,97" fill="#DC2626" stroke={GOLD} strokeWidth="1" />
          <path d="M42 112 Q60 118 78 112" fill="none" stroke={gold} strokeWidth="2.2" />
        </g>
      );
    case 20: // Rochie Trandafir — catifea neagră-vișinie cu trandafir roșu pe decolteu + rubin
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path
            d="M17 122 C20 95, 36 91, 49 94 Q60 102 71 94 C84 91, 100 95, 103 122 Z"
            fill="#170C14"
            stroke="#9F1239"
            strokeWidth="1.1"
          />
          {/* Deep crimson satin sheen folds */}
          <path d="M24 106 Q40 99 60 104 Q80 99 96 106" fill="none" stroke="#881337" strokeWidth="2.5" opacity="0.7" />
          {/* 24K gold choker with ruby */}
          <path d="M47 85 Q60 93.5 73 85" fill="none" stroke={gold} strokeWidth="1.8" />
          <polygon points="60,89.5 62.6,92.8 60,96 57.4,92.8" fill="#E11D48" stroke={GOLD_LIGHT} strokeWidth="0.75" />
          {/* Sculpted velvet rose & emerald leaves at sweetheart neckline */}
          <path d="M51 102 C46 100, 46 96.5, 51.5 98.5 Z" fill="#16A34A" />
          <path d="M69 102 C74 100, 74 96.5, 68.5 98.5 Z" fill="#15803D" />
          <RoseBloom cx={60} cy={104.5} scale={1.15} />
        </g>
      );
    default:
      return null;
  }
}
