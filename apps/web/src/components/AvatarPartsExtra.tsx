/**
 * Colecția „Baron” — extensia de avatar (a doua jumătate a garderobei).
 *
 *  • Păr bărbați   15..29  (15 stiluri noi)
 *  • Păr femei     10..19  (10 stiluri noi)
 *  • Accesorii     15..29  (15 accesorii noi, unisex)
 *  • Haine bărbați 15..29  (15 ținute noi)
 *  • Haine femei   10..19  (10 ținute noi)
 *
 * Același sistem de coordonate 120×120 ca în PlayerAvatar.tsx:
 *  - cap bărbat: x 39–81, y 26–77 · cap femeie: x 40–80, y 27–76
 *  - ochi (51,53) / (69,53) · sprâncene y≈47 · gură y≈66 · urechi (38,55) / (82,55)
 *  - corp/umeri încep de la y≈82 (bodyPath)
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
  // „Salbă de galbeni” — 9 monede de aur pe un șnur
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
      <path d="M52 64.2 Q60 66.2 68 63.8 Q66.5 71.5 60 71.8 Q53.5 71.5 52 64.2 Z" fill="#3B0D12" />
      <path d="M53.2 64.9 Q60 66.6 66.8 64.6 L66.3 67.6 Q60 69 53.7 67.8 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.5" />
      <path d="M56.4 65.6 L56.4 68.3 M60 66 L60 68.6 M63.6 65.6 L63.6 68.3" stroke={GOLD_DARK} strokeWidth="0.6" />
      <polygon points="61.8,65.8 62.9,66.8 61.8,67.9 60.7,66.8" fill={DIAMOND} />
      <path d="M54 65.3 Q57 66.2 59 66.1" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="0.6" />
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
        d="M20 104 C22 88, 38 82, 50 85 L60 96 L70 85 C82 82, 98 88, 100 104 C90 108, 78 102, 70 99 L60 104 L50 99 C42 102, 30 108, 20 104 Z"
        fill="#FAF8F2"
        stroke="#E5E0D4"
        strokeWidth="1"
      />
      {spots.map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 2} L${x + 1.3} ${y + 1.6} L${x} ${y + 3} L${x - 1.3} ${y + 1.6} Z`} fill="#111014" />
      ))}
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
      case 17: // Mullet Anii '90 — ceafa lungă
        return (
          <g>
            <path
              d="M40 58 C40 70, 38 80, 34 90 L86 90 C82 80, 80 70, 80 58 C76 66, 70 70, 60 70 C50 70, 44 66, 40 58 Z"
              fill="#3A2414"
            />
            <path d="M41 66 Q40 76 37 84 M79 66 Q80 76 83 84" fill="none" stroke="#5A3A22" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 24: // Durag Mătase — codițele din spate
        return (
          <g>
            <path d="M76 42 C92 50, 97 70, 91 92 L84 90 C88 72, 86 58, 74 48 Z" fill="#4C1D95" stroke={GOLD} strokeWidth="0.9" />
            <path d="M74 44 C86 56, 88 74, 82 94 L77 92 C81 76, 80 60, 72 50 Z" fill="#5B21B6" />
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
          <circle cx="60" cy="16" r="12.5" fill="#2A1712" />
          <path d="M51 12 Q60 6 69 12" fill="none" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 13: // Mov Lavandă
      return (
        <g>
          <path d="M31 44 C26 66, 27 88, 33 103 L87 103 C93 88, 94 66, 89 44 C85 22, 35 22, 31 44 Z" fill="#8B6FE8" />
          <path d="M28 76 C28 88, 30 97, 33 103 L87 103 C90 97, 92 88, 92 76 Z" fill="#C4B5FD" opacity="0.55" />
        </g>
      );
    case 14: // Cozi Împletite (box braids)
      return (
        <g>
          <path d="M30 44 C25 66, 26 90, 31 104 L89 104 C94 90, 95 66, 90 44 C86 22, 34 22, 30 44 Z" fill="#1A1114" />
          <g stroke="#3A2A30" strokeWidth="1.4" strokeDasharray="2.2 1.6" fill="none">
            <path d="M31 60 L30 102" />
            <path d="M35 58 L34.5 102" />
            <path d="M85 58 L85.5 102" />
            <path d="M89 60 L90 102" />
          </g>
        </g>
      );
    case 15: // Coadă cu Fundă Roz — coada înaltă care cade pe spate
      return (
        <path
          d="M60 20 C82 12, 98 30, 95 56 C93 74, 89 88, 83 100 C80 82, 82 62, 76 44 Z"
          fill="#151015"
        />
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
    case 18: // Batic Lux — spatele baticului
      return (
        <g>
          <path d="M33 44 C29 60, 33 78, 40 86 L80 86 C87 78, 91 60, 87 44 Z" fill="#991B1B" />
          <g fill={GOLD} opacity="0.85">
            <circle cx="36" cy="62" r="1.4" />
            <circle cx="38" cy="74" r="1.4" />
            <circle cx="84" cy="62" r="1.4" />
            <circle cx="82" cy="74" r="1.4" />
          </g>
        </g>
      );
    case 19: // Pălărie Divă — păr lung ondulat sub pălărie
      return (
        <path
          d="M30 46 C24 64, 28 78, 25 90 C24 98, 28 103, 33 104 L87 104 C92 103, 96 98, 95 90 C92 78, 96 64, 90 46 C86 26, 34 26, 30 46 Z"
          fill="#1C1418"
        />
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
      case 16: // Fade cu Linii
        return (
          <g>
            <path
              d="M38 46 C37 32, 46 24, 60 24 C74 24, 83 32, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
              fill="#161214"
            />
            <path d="M43 33 C46 26, 74 26, 77 33 C70 30, 50 30, 43 33 Z" fill="#0C090B" />
            <path d="M40.5 42.5 L47.5 37.5 M42 45 L48.5 40.5" stroke={skinShade} strokeWidth="1.3" strokeLinecap="round" />
            <path d="M79.5 42.5 L73 38" stroke={skinShade} strokeWidth="1.3" strokeLinecap="round" />
            <path d="M49 28 Q60 25 71 28" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 17: // Mullet Anii '90 + mustață
        return (
          <g>
            <path
              d="M37 47 C35 30, 46 22, 60 22 C74 22, 85 30, 83 47 C80 40, 76 37, 72 38 L68 33 L64 37 L59 32 L55 37 L50 33 L46 38 C42 37, 39 41, 37 47 Z"
              fill="#3A2414"
            />
            <path d="M46 27 Q60 22 74 27" fill="none" stroke="#C08552" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
            <path d="M50 63.5 Q55 59.8 60 61.8 Q65 59.8 70 63.5 Q65 63 60 63.2 Q55 63 50 63.5 Z" fill="#3A2414" />
          </g>
        );
      case 18: // Țepi cu Șuvițe (frosted tips, stil 2000s)
        return (
          <g>
            <path
              d="M38 46 C37 36, 41 30, 45 28 L42 19 L50 25 L51 15 L57 23 L61 13 L65 23 L70 15 L71 25 L78 20 L76 30 C80 33, 83 38, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
              fill="#2A1A10"
              strokeLinejoin="round"
            />
            <g fill="#F7DC7E">
              <polygon points="42,19 43.35,23.05 45.6,21.7" />
              <polygon points="51,15 50.55,19.5 53.7,18.6" />
              <polygon points="61,13 59.2,17.5 62.8,17.5" />
              <polygon points="70,15 67.75,18.6 70.45,19.5" />
              <polygon points="78,20 74.85,22.25 77.1,24.5" />
            </g>
          </g>
        );
      case 19: // Vișiniu Gel — pompadour vopsit
        return (
          <g>
            <path
              d="M37 46 C36 30, 44 18, 63 20 C79 21, 85 31, 83 46 C80 37, 73 33, 59 33 C47 33, 41 38, 37 46 Z"
              fill="#7A1430"
            />
            <path d="M46 26 Q62 21 75 28" fill="none" stroke="#F0789C" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M50 30 Q62 27 72 31" fill="none" stroke="#B3244D" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 20: // Șuviță Platinată — breton lateral cu șuviță albă
        return (
          <g>
            <path
              d="M37 47 C35 30, 46 22, 62 22 C76 22, 85 31, 83 46 C80 39, 74 36, 66 37 C58 38, 50 42, 44 44 C41 45, 39 46, 37 47 Z"
              fill="#141114"
            />
            <path d="M60 23 C68 24, 72 28, 72 33 C66 35, 60 38, 54 41 C56 34, 58 28, 60 23 Z" fill="#ECEAF4" />
            <path d="M62 26 C66 28, 67 30, 67 32" fill="none" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" />
          </g>
        );
      case 21: // Snapback Aur — cozoroc drept cu abțibild
        return (
          <g>
            <path d="M36 43 C36 21, 84 21, 84 43 Z" fill="#111018" />
            <path d="M60 23 L60 43 M47 26 Q45 34 45 43 M73 26 Q75 34 75 43" stroke="#26232F" strokeWidth="1" fill="none" />
            <circle cx="60" cy="27" r="1.8" fill={GOLD} />
            <text x="60" y="38.5" textAnchor="middle" fontSize="12" fontWeight="900" fill={GOLD}>$</text>
            <path d="M33 41 L87 41 L89 46.5 L31 46.5 Z" fill="#0B0A10" stroke={GOLD} strokeWidth="1" />
            <circle cx="79" cy="43.8" r="2.1" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth="0.5" />
          </g>
        );
      case 22: // Pălărie Panama — paie crem cu bandă neagră
        return (
          <g>
            <path d="M38 46 C38 42, 40 39, 42 38 L42 46 Z M82 46 C82 42, 80 39, 78 38 L78 46 Z" fill="#171315" />
            <path d="M42 36 L45 20 Q60 16 75 20 L78 36 Z" fill="#EFE3C4" />
            <path d="M50 20.5 Q60 24.5 70 20.5" fill="none" stroke="#D2BF92" strokeWidth="1.3" />
            <path d="M43 31 Q60 28 77 31 L78 36 Q60 33 42 36 Z" fill="#1A1420" />
            <circle cx="72" cy="32.2" r="1.6" fill={GOLD} />
            <ellipse cx="60" cy="37" rx="31" ry="5.5" fill="#E6D7AF" stroke="#C9B381" strokeWidth="1" />
          </g>
        );
      case 23: // Căciulă Astrahan — de boier
        return (
          <g>
            <path d="M38 46 C38 42, 40 40, 42 39 L42 46 Z M82 46 C82 42, 80 40, 78 39 L78 46 Z" fill="#171315" />
            <path d="M39 41 L40 15 Q60 9 80 15 L81 41 Q60 37 39 41 Z" fill="#2E2E36" />
            {[18, 24, 30, 36].map((y, row) =>
              [44, 50, 56, 62, 68, 74].map((x0) => {
                const x = x0 + (row % 2 ? 3 : 0);
                if (x > 77) return null;
                return (
                  <g key={`${x}-${y}`}>
                    <circle cx={x} cy={y} r="2.9" fill="#3E3E49" />
                    <path
                      d={`M${x - 1.6} ${y - 0.6} Q${x} ${y - 2.4} ${x + 1.6} ${y - 0.6}`}
                      fill="none"
                      stroke="#70707E"
                      strokeWidth="0.8"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })
            )}
            <path d="M39 41 Q60 37 81 41" fill="none" stroke="#1C1C22" strokeWidth="2" />
            <polygon points="60,33 63,36.5 60,40 57,36.5" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.7" />
          </g>
        );
      case 24: // Durag Mătase mov
        return (
          <g>
            <path d="M37 46 C36 24, 84 24, 83 46 Q60 38 37 46 Z" fill="#5B21B6" />
            <path d="M46 37 Q55 31 68 32" fill="none" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 26 L60 40" stroke="#7C3AED" strokeWidth="1.2" />
            <path d="M38 44.5 Q60 37.5 82 44.5" fill="none" stroke={GOLD} strokeWidth="1.5" />
          </g>
        );
      case 25: // Barbă de Boier — barbă plină + păr pe spate
        return (
          <g>
            <path
              d="M38 46 C37 30, 46 22, 61 22 C75 22, 84 30, 82 46 C79 37, 72 33, 60 33 C48 33, 41 37, 38 46 Z"
              fill="#2B1D18"
            />
            <path d="M46 27 Q60 23 74 27 M48 30 Q60 27 72 30" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.4" />
            <path
              d="M39 52 C38 70, 46 86, 60 88 C74 86, 82 70, 81 52 C80 60, 77 64, 72 70 C68 73, 63 74, 60 74 C57 74, 52 73, 48 70 C43 64, 40 60, 39 52 Z"
              fill="#2B1D18"
            />
            <path d="M49 64 Q55 59.5 60 62 Q65 59.5 71 64 Q65 66.5 60 64.6 Q55 66.5 49 64 Z" fill="#2B1D18" />
            <path d="M55 68.5 Q60 70.5 65 68.5" fill="none" stroke="#5E2F26" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M52 78 Q60 82 68 78" fill="none" stroke="#4A352C" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 26: // Perciuni Lăutar — cărare + perciuni + mustață creion
        return (
          <g>
            <path
              d="M38 47 C36 31, 46 23, 61 23 C75 23, 84 31, 82 46 C80 39, 74 35, 64 34 L50 34 C44 36, 40 41, 38 47 Z"
              fill="#141012"
            />
            <path d="M50 25.5 Q48.5 30 50 34" fill="none" stroke={skinShade} strokeWidth="1.1" />
            <path d="M53 27 Q64 24 76 30" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M40.3 43 L44 43 L43.2 55.5 Q41.8 58 40.6 54.5 Z" fill="#141012" />
            <path d="M79.7 43 L76 43 L76.8 55.5 Q78.2 58 79.4 54.5 Z" fill="#141012" />
            <path d="M52 62.6 Q60 60.4 68 62.6" fill="none" stroke="#141012" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        );
      case 27: // Chel + Tatuaj coroană + barbă nerasă
        return (
          <g>
            <ellipse cx="52" cy="33" rx="6" ry="2.6" fill="#FFFFFF" opacity="0.28" transform="rotate(-14 52 33)" />
            <polygon
              points="70,40 71,35 73.5,37.5 75,34 76.5,37.5 79,35 80,40"
              fill="none"
              stroke="#1E293B"
              strokeWidth="1.1"
              strokeLinejoin="round"
              opacity="0.75"
            />
            <path
              d="M41 58 C42 70, 50 77, 60 77 C70 77, 78 70, 79 58 C76 66, 70 70, 60 70 C50 70, 44 66, 41 58 Z"
              fill="#1A1212"
              opacity="0.2"
            />
          </g>
        );
      case 28: // Cornrows — împletituri lipite
        return (
          <g>
            <path
              d="M38 46 C37 31, 46 24, 60 24 C74 24, 83 31, 82 46 C79 40, 72 37, 60 37 C48 37, 41 40, 38 46 Z"
              fill="#120E10"
            />
            <g fill="none" stroke="#3A2E33" strokeWidth="1.5" strokeDasharray="2 1.3">
              <path d="M42 41 C43 34, 47 28, 52 25.5" />
              <path d="M50 37.5 C51 32, 54 27, 57 24.5" />
              <path d="M60 37 L60 24" />
              <path d="M70 37.5 C69 32, 66 27, 63 24.5" />
              <path d="M78 41 C77 34, 73 28, 68 25.5" />
            </g>
            <circle cx="40" cy="44" r="1.5" fill={GOLD} />
            <circle cx="80" cy="44" r="1.5" fill={GOLD} />
          </g>
        );
      case 29: // Albastru Electric — crop texturat vopsit
        return (
          <g>
            <path
              d="M38 46 C37 32, 46 24, 60 24 C74 24, 83 32, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
              fill="#0F172A"
            />
            <path d="M41 38 C42 25, 50 21, 60 21 C70 21, 78 25, 79 38 C74 33, 68 32, 60 32 C52 32, 46 33, 41 38 Z" fill="#2563EB" />
            <g fill="none" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round">
              <path d="M48 27 L51 31" />
              <path d="M55 24 L57 29" />
              <path d="M63 24 L63 29" />
              <path d="M70 26 L68 30" />
            </g>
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
    case 11: // Bob Platinat cu breton drept
      return (
        <g>
          <path
            d="M37 54 C36 30, 47 23, 60 23 C73 23, 84 30, 83 54 C82 48, 80 45, 78 45 L42 45 C40 45, 38 48, 37 54 Z"
            fill="#F1EDE4"
          />
          <g stroke="#CFC6B4" strokeWidth="0.9" fill="none">
            <path d="M48 36 L47 45 M55 35 L54.5 45 M62 35 L62 45 M69 35 L69.5 45" />
          </g>
          <path d="M42 30 Q58 24 74 29" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 12: // Coc Înalt + Diademă cu cristale
      return (
        <g>
          <path
            d="M38 48 C37 30, 48 24, 60 24 C72 24, 83 30, 82 48 C79 38, 70 32, 60 32 C50 32, 41 38, 38 48 Z"
            fill="#2A1712"
          />
          <path d="M44 31 Q60 22.5 76 31" fill="none" stroke="#E5E7EB" strokeWidth="1.8" />
          <polygon points="50,28.5 52,22 54.5,27" fill={DIAMOND} stroke={GOLD} strokeWidth="0.8" />
          <polygon points="65.5,27 68,22 70,28.5" fill={DIAMOND} stroke={GOLD} strokeWidth="0.8" />
          <polygon points="56.5,26.5 60,17.5 63.5,26.5" fill={DIAMOND} stroke={GOLD} strokeWidth="0.9" />
          <circle cx="60" cy="24" r="1.9" fill="#E11D74" />
        </g>
      );
    case 13: // Mov Lavandă
      return (
        <g>
          <path
            d="M37 48 C37 28, 48 23, 60 23 C72 23, 83 28, 83 48 C79 38, 70 33, 58 33 C48 33, 41 38, 37 48 Z"
            fill="#9D85F0"
          />
          <path d="M41 32 Q56 26 73 33" fill="none" stroke="#EDE9FE" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 14: // Cozi Împletite — cărare pe mijloc + 2 cozi în față cu inele aurii
      return (
        <g>
          <path
            d="M37 50 C36 30, 48 23, 60 23 C72 23, 84 30, 83 50 C80 40, 72 33, 61 32 L59 32 C48 33, 40 40, 37 50 Z"
            fill="#1A1114"
          />
          <path d="M60 23.5 L60 32" stroke="#3A2A30" strokeWidth="1" />
          <path d="M39 44 C37 56, 37 70, 39 84" fill="none" stroke="#1A1114" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M81 44 C83 56, 83 70, 81 84" fill="none" stroke="#1A1114" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M39 46 C37 58, 37 70, 39 82" fill="none" stroke="#3A2A30" strokeWidth="1.2" strokeDasharray="2 1.6" />
          <path d="M81 46 C83 58, 83 70, 81 82" fill="none" stroke="#3A2A30" strokeWidth="1.2" strokeDasharray="2 1.6" />
          <rect x="35.6" y="64" width="6" height="2.8" rx="1.2" fill={GOLD} />
          <rect x="35.8" y="76" width="6" height="2.8" rx="1.2" fill={GOLD_LIGHT} />
          <rect x="78.4" y="64" width="6" height="2.8" rx="1.2" fill={GOLD} />
          <rect x="78.2" y="76" width="6" height="2.8" rx="1.2" fill={GOLD_LIGHT} />
        </g>
      );
    case 15: // Coadă cu Fundă Roz
      return (
        <g>
          <path
            d="M38 48 C37 29, 48 24, 60 24 C72 24, 83 29, 82 48 C79 38, 70 32, 60 32 C50 32, 41 38, 38 48 Z"
            fill="#151015"
          />
          <path d="M44 32 Q58 26 74 31" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.8" strokeLinecap="round" />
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
    case 18: // Batic Lux — roșu cu model auriu, nod în față
      return (
        <g>
          <path
            d="M38 48 C38 38, 46 34, 60 34 C74 34, 82 38, 82 48 C79 40, 70 37, 60 37 C50 37, 41 40, 38 48 Z"
            fill="#1A1014"
          />
          <path d="M36 48 C33 28, 48 18, 60 18 C72 18, 87 28, 84 48 C80 40, 72 35, 60 35 C48 35, 40 40, 36 48 Z" fill="#B91C1C" />
          <g fill="none" stroke={GOLD} strokeWidth="0.9" opacity="0.9">
            <circle cx="46" cy="30" r="2.4" />
            <circle cx="74" cy="30" r="2.4" />
            <circle cx="41" cy="40" r="2" />
            <circle cx="79" cy="40" r="2" />
            <path d="M50 24 Q60 20 70 24" />
          </g>
          <path d="M54 23 Q48 12 57 13 Q60 17 60 23 Z" fill="#DC2626" stroke={GOLD} strokeWidth="0.9" />
          <path d="M66 23 Q72 12 63 13 Q60 17 60 23 Z" fill="#DC2626" stroke={GOLD} strokeWidth="0.9" />
          <circle cx="60" cy="22.5" r="2.8" fill="#991B1B" stroke={GOLD} strokeWidth="0.9" />
        </g>
      );
    case 19: // Pălărie Divă — boruri largi cu bandă aurie și floare
      return (
        <g>
          <path
            d="M37 50 C37 32, 48 27, 60 27 C72 27, 83 32, 83 50 C79 41, 70 37, 58 37 C48 37, 41 42, 37 50 Z"
            fill="#1C1418"
          />
          <g transform="rotate(-8 60 32)">
            <ellipse cx="60" cy="33" rx="33" ry="7.5" fill="#120D16" stroke={GOLD} strokeWidth="0.9" />
            <path d="M43 33 C43 10, 77 10, 77 33 Z" fill="#0F0B12" />
            <path d="M43 26.5 Q60 23.5 77 26.5 L77 32 Q60 29 43 32 Z" fill={GOLD} />
            <path d="M50 16 Q58 13 66 15" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="2" strokeLinecap="round" />
            <circle cx="71" cy="28.5" r="3.6" fill="#EC4899" />
            <circle cx="71" cy="28.5" r="1.5" fill="#FBCFE8" />
          </g>
        </g>
      );
    default:
      return null;
  }
}

/* ----------------------------------------------------------------------------
 * ACCESSORIES (unisex) 15..29
 * ------------------------------------------------------------------------- */

export function renderExtraAccessory(acc: number, gender: Gender): ReactNode {
  switch (acc) {
    case 15: // Ochelari Inimă
      return (
        <g>
          <path d="M49 61 C39 54, 42 45.5, 49 50.5 C56 45.5, 59 54, 49 61 Z" fill="#EF4444" fillOpacity="0.78" stroke={GOLD_LIGHT} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M71 61 C61 54, 64 45.5, 71 50.5 C78 45.5, 81 54, 71 61 Z" fill="#EF4444" fillOpacity="0.78" stroke={GOLD_LIGHT} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M56.5 51 Q60 49.5 63.5 51" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.6" />
          <path d="M44.5 51 Q46 49.5 47.5 50.5 M66.5 51 Q68 49.5 69.5 50.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      );
    case 16: // Ochelari Cartier (fără ramă, lentile maro, aur)
      return <CartierGlasses />;
    case 17: // Grillz Aur
      return <GoldGrillz />;
    case 18: // Ochelari Albi Oversize
      return (
        <g>
          <rect x="38" y="47" width="20" height="14" rx="4.5" fill="#0D0B12" stroke="#F8FAFC" strokeWidth="2.4" />
          <rect x="62" y="47" width="20" height="14" rx="4.5" fill="#0D0B12" stroke="#F8FAFC" strokeWidth="2.4" />
          <path d="M58 51.5 L62 51.5" stroke="#F8FAFC" strokeWidth="2.4" />
          <circle cx="39.6" cy="48.6" r="1.1" fill={GOLD} />
          <circle cx="80.4" cy="48.6" r="1.1" fill={GOLD} />
          <line x1="41.5" y1="50.5" x2="46" y2="55" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="65.5" y1="50.5" x2="70" y2="55" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    case 19: // Creole Mari de Aur
      return (
        <g>
          <circle cx="36" cy="66" r="7.5" fill="none" stroke={GOLD} strokeWidth="2.3" />
          <circle cx="84" cy="66" r="7.5" fill="none" stroke={GOLD} strokeWidth="2.3" />
          <path d="M31 62 Q32.5 59.5 35 59" fill="none" stroke={GOLD_PALE} strokeWidth="1" strokeLinecap="round" />
          <path d="M79 62 Q80.5 59.5 83 59" fill="none" stroke={GOLD_PALE} strokeWidth="1" strokeLinecap="round" />
        </g>
      );
    case 20: // Evantai de bani 100$
      return (
        <g>
          {[-42, -22, -2, 18].map((a, i) => (
            <g key={a} transform={`rotate(${a} 84 90)`}>
              <rect x="78.5" y="64" width="11" height="25" rx="1.5" fill={i % 2 ? '#15803D' : '#16A34A'} stroke="#BBF7D0" strokeWidth="0.9" />
              <rect x="80.5" y="67" width="7" height="19" rx="1" fill="none" stroke="#86EFAC" strokeWidth="0.6" />
              {i === 3 && (
                <text x="84" y="80" textAnchor="middle" fontSize="8" fontWeight="900" fill="#DCFCE7">$</text>
              )}
            </g>
          ))}
          <circle cx="84" cy="90" r="2.4" fill={GOLD} />
        </g>
      );
    case 21: // Ochelari Toxic (verde neon)
      return (
        <g>
          <path d="M38 48.5 L82 48.5 L80 58.5 Q70 61.5 60 56 Q50 61.5 40 58.5 Z" fill="#84CC16" fillOpacity="0.72" stroke="#ECFCCB" strokeWidth="1.6" />
          <line x1="43" y1="51.3" x2="55" y2="51.3" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="78" cy="51.5" r="1.4" fill="#ECFCCB" />
        </g>
      );
    case 22: // Tatuaje Față — lacrimă + stea + cruciuliță
      return (
        <g fill="#1E293B" opacity="0.88">
          <path d="M47 59.5 Q45.4 62.8 47 64.2 Q48.6 62.8 47 59.5 Z" />
          <polygon points="75,44.5 75.9,46.9 78.4,46.9 76.4,48.4 77.2,50.8 75,49.4 72.8,50.8 73.6,48.4 71.6,46.9 74.1,46.9" />
          <path d="M76 61 L76 66 M74 62.6 L78 62.6" stroke="#1E293B" strokeWidth="1" strokeLinecap="round" />
        </g>
      );
    case 23: // Microfon 24K
      return (
        <g>
          <path d="M66.5 71 L75 92" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
          <path d="M66.5 71 L75 92" stroke={GOLD_DARK} strokeWidth="1" strokeLinecap="round" opacity="0.6" />
          <rect x="66.2" y="76.5" width="6" height="2.4" rx="1" fill="#181220" transform="rotate(-22 69 77.7)" />
          <circle cx="64.5" cy="67.5" r="6" fill={GOLD} stroke={GOLD_PALE} strokeWidth="1" />
          <g stroke={GOLD_DARK} strokeWidth="0.6" opacity="0.8">
            <path d="M59.5 65.5 L69.5 65.5 M59 68 L70 68 M60 70.5 L69 70.5" />
            <path d="M62 62 L62 73 M64.5 61.5 L64.5 73.5 M67 62 L67 73" />
          </g>
          <circle cx="62.5" cy="65" r="1.1" fill="#FFFFFF" opacity="0.8" />
        </g>
      );
    case 24: // Ochelari Rubin (octogonali roșii)
      return (
        <g>
          <polygon points="45.7,46 52.3,46 57,50.7 57,57.3 52.3,62 45.7,62 41,57.3 41,50.7" fill="#DC2626" fillOpacity="0.72" stroke={GOLD} strokeWidth="1.7" strokeLinejoin="round" />
          <polygon points="67.7,46 74.3,46 79,50.7 79,57.3 74.3,62 67.7,62 63,57.3 63,50.7" fill="#DC2626" fillOpacity="0.72" stroke={GOLD} strokeWidth="1.7" strokeLinejoin="round" />
          <line x1="57" y1="51" x2="63" y2="51" stroke={GOLD} strokeWidth="1.9" />
          <path d="M44 50 L48 54 M66 50 L70 54" stroke="#FECACA" strokeOpacity="0.8" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      );
    case 25: // Lanț Nas–Ureche
      return (
        <g>
          <circle cx="62.8" cy="60.6" r="2.2" fill="none" stroke={GOLD_LIGHT} strokeWidth="1.5" />
          <path d="M64.6 61.8 Q74 69.5 82.5 58.5" fill="none" stroke={GOLD} strokeWidth="1.5" strokeDasharray="2 0.9" strokeLinecap="round" />
          <circle cx="83" cy="57.5" r="2" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.6" />
          <circle cx="36" cy="57" r="2" fill={GOLD} stroke={GOLD_PALE} strokeWidth="0.6" />
        </g>
      );
    case 26: // Telefon de Aur la ureche
      return (
        <g transform="rotate(12 86 54)">
          <rect x="80.5" y="41" width="10.5" height="24" rx="2.6" fill={GOLD} stroke={GOLD_PALE} strokeWidth="1" />
          <rect x="82.2" y="43" width="7" height="20" rx="1.6" fill="none" stroke={GOLD_DARK} strokeWidth="0.6" />
          <polygon points="85.75,49 88,52 85.75,55 83.5,52" fill={DIAMOND} stroke={GOLD_DARK} strokeWidth="0.5" />
          <circle cx="85.75" cy="45.2" r="0.9" fill="#181220" />
        </g>
      );
    case 27: // Ochelari Cat-Eye roz cu strasuri
      return (
        <g>
          <path d="M35.5 45.5 Q46 48 57 50 Q57 58 49 59.5 Q41 59 40 51.5 Z" fill="#1F0A1A" fillOpacity="0.88" stroke="#F472B6" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M84.5 45.5 Q74 48 63 50 Q63 58 71 59.5 Q79 59 80 51.5 Z" fill="#1F0A1A" fillOpacity="0.88" stroke="#F472B6" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M57 51.5 Q60 50 63 51.5" fill="none" stroke="#F472B6" strokeWidth="1.6" />
          <g fill="#FFFFFF">
            <circle cx="37.5" cy="46.5" r="1" />
            <circle cx="40.5" cy="47.4" r="0.8" />
            <circle cx="82.5" cy="46.5" r="1" />
            <circle cx="79.5" cy="47.4" r="0.8" />
          </g>
        </g>
      );
    case 28: // Mască Venețiană aurie cu pană
      return (
        <g>
          <path d="M82 48 C88 40, 90 32, 94 22 C95 32, 92 42, 85 50 Z" fill="#9333EA" stroke="#C084FC" strokeWidth="0.8" />
          <path
            d="M36 50 C40 44, 52 44, 58 49 Q60 51 62 49 C68 44, 80 44, 84 50 C83 57, 75 61, 68 59 Q62 57 60 55 Q58 57 52 59 C45 61, 37 57, 36 50 Z"
            fill={GOLD}
            stroke={GOLD_DARK}
            strokeWidth="0.9"
          />
          <ellipse cx="51" cy="53" rx="5.5" ry="3.6" fill="#140A1E" />
          <ellipse cx="69" cy="53" rx="5.5" ry="3.6" fill="#140A1E" />
          <circle cx="51" cy="53" r="2.3" fill="#2A1A2E" />
          <circle cx="69" cy="53" r="2.3" fill="#2A1A2E" />
          <circle cx="52" cy="52.2" r="0.8" fill="#FFFFFF" />
          <circle cx="70" cy="52.2" r="0.8" fill="#FFFFFF" />
          <path d="M39 51 Q42 48 45 48.5 M81 51 Q78 48 75 48.5" fill="none" stroke={GOLD_DARK} strokeWidth="0.8" />
          <polygon points="60,47 61.8,49.3 60,51.6 58.2,49.3" fill="#E11D74" stroke={GOLD_PALE} strokeWidth="0.6" />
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
            <path d="M26 106 Q32 99 39 101 M94 106 Q88 99 81 101" fill="none" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="3" strokeLinecap="round" />
            <VNeck skinBase={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#2B4CB3" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#2B4CB3" />
            <GoldChain goldGradId={goldGradId} />
            <circle cx="60" cy="108" r="1.6" fill={GOLD} />
            <circle cx="60" cy="116" r="1.6" fill={GOLD} />
          </g>
        );
      case 17: // Costum Roz Miami
        return (
          <g>
            <path d={BODY_PATH} fill="#F472B6" />
            <path d="M50 82 L60 106 L70 82 Z" fill="#141016" />
            <path d="M44 83 L58 106 L49 103 L40 89 Z" fill="#DB2777" />
            <path d="M76 83 L62 106 L71 103 L80 89 Z" fill="#DB2777" />
            <path d="M76 100 L84 99 L83 103 L77 104 Z" fill="#FFFFFF" />
            <path d="M48 84 Q60 98 72 84" fill="none" stroke={GOLD} strokeWidth="1.6" />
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
      case 19: // Maiou Alb + Lanț cu Diamant
        return (
          <g>
            <path d={BODY_PATH} fill={skinBase} />
            <path d="M34 122 L40 92 Q44 86 48 84 Q60 99 72 84 Q76 86 80 92 L86 122 Z" fill="#F7F7F5" />
            <path d="M40 92 Q44 86 48 84 M80 92 Q76 86 72 84" fill="none" stroke="#DADAD5" strokeWidth="1" />
            <path d="M45 84 Q60 108 75 84" fill="none" stroke={gold} strokeWidth="3.8" strokeLinecap="round" />
            <polygon points="60,100 65,105.5 60,113 55,105.5" fill={DIAMOND} stroke={GOLD} strokeWidth="1.3" />
            <path d="M57.5 104.5 L60 102 L62.5 104.5" fill="none" stroke="#FFFFFF" strokeWidth="0.8" />
          </g>
        );
      case 20: // Cămașă Zebra
        return (
          <g>
            <path d={BODY_PATH} fill="#F4F4F2" />
            <ZebraStripes clipId={`${goldGradId}-zm`} clipPath={BODY_PATH} />
            <VNeck skinBase={skinBase} depth={98} />
            <GoldChain goldGradId={goldGradId} deep={100} width={3} />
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
      case 24: // Blană Albă + Lanț Gros
        return (
          <g>
            <path d={BODY_PATH} fill="#ECE7DE" />
            <path d="M50 82 L60 106 L70 82 Z" fill="#141016" />
            <g fill="#FBF9F4" stroke="#DCD5C8" strokeWidth="0.8">
              {quadPoints([22, 104], [34, 80], [52, 84], 6).map(([x, y], i) => (
                <circle key={`l${i}`} cx={x} cy={y} r="6" />
              ))}
              {quadPoints([98, 104], [86, 80], [68, 84], 6).map(([x, y], i) => (
                <circle key={`r${i}`} cx={x} cy={y} r="6" />
              ))}
            </g>
            <path d="M48 86 Q60 106 72 86" fill="none" stroke={gold} strokeWidth="4.6" strokeLinecap="round" />
            <circle cx="60" cy="101" r="3.4" fill={gold} stroke={GOLD_PALE} strokeWidth="0.8" />
          </g>
        );
      case 25: // Cămașă Paiete Argintii
        return (
          <g>
            <path d={BODY_PATH} fill="#AEB8C6" />
            <g>
              {[
                [24, 102], [32, 96], [40, 104], [30, 112], [44, 114], [52, 108], [88, 96], [96, 102],
                [80, 104], [90, 112], [76, 114], [68, 108], [36, 120], [84, 120], [60, 118],
              ].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2 : 1.5} fill={i % 2 ? '#FFFFFF' : '#E2E8F0'} opacity="0.9" />
              ))}
            </g>
            <VNeck skinBase={skinBase} />
            <path d="M46 84 Q60 102 74 84" fill="none" stroke="#E5E7EB" strokeWidth="3" strokeLinecap="round" />
            <path d="M46 84 Q60 102 74 84" fill="none" stroke="#94A3B8" strokeWidth="1" strokeDasharray="1.5 1.5" />
          </g>
        );
      case 26: // Ie de Lăutar — cămașă tradițională cu broderie roșie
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
      case 27: // Cămașă cu Dolari
        return (
          <g>
            <path d={BODY_PATH} fill="#15803D" />
            <g fill="#BBF7D0" fontWeight="900" fontSize="8" textAnchor="middle" opacity="0.85">
              <text x="28" y="106">$</text>
              <text x="40" y="117">$</text>
              <text x="36" y="97">$</text>
              <text x="92" y="106">$</text>
              <text x="80" y="117">$</text>
              <text x="84" y="97">$</text>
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
      default:
        return null;
    }
  }

  switch (outfit) {
    case 10: // Rochie Paiete Argintii
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C22 96, 38 92, 60 95 C82 92, 98 96, 102 122 Z" fill="#B8C2D0" />
          <g fill="#FFFFFF" opacity="0.9">
            {[
              [36, 104], [50, 110], [66, 103], [82, 110], [44, 117], [72, 117], [58, 120], [30, 113], [90, 116],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i % 2 ? 1.5 : 2} />
            ))}
          </g>
          <path d="M47 85 Q60 94 73 85" fill="none" stroke={DIAMOND} strokeWidth="2" strokeDasharray="2 2" strokeLinecap="round" />
        </g>
      );
    case 11: // Corset Roz + Perle
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M20 122 C24 100, 40 96, 60 99 C80 96, 96 100, 100 122 Z" fill="#F472B6" />
          <path d="M60 100 L60 122" stroke="#BE185D" strokeWidth="1.2" />
          <path d="M56 104 L64 108 M64 104 L56 108 M56 111 L64 115 M64 111 L56 115" stroke="#FFF1F7" strokeWidth="1" />
          <path d="M38 101 Q42 110 40 122 M82 101 Q78 110 80 122" fill="none" stroke="#DB2777" strokeWidth="1.2" />
          <path d="M47 85 Q60 96 73 85" fill="none" stroke="#FFF8EB" strokeWidth="3.2" strokeDasharray="0.1 4.2" strokeLinecap="round" />
          <circle cx="60" cy="94" r="2.4" fill="#FFF8EB" />
        </g>
      );
    case 12: // Rochie Albastru Regal (umeri goi) + choker
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M16 122 C18 104, 30 98, 60 101 C90 98, 102 104, 104 122 Z" fill="#1D4ED8" />
          <path d="M17 108 Q30 100 60 103 Q90 100 103 108" fill="none" stroke="#60A5FA" strokeWidth="2.2" />
          <rect x="50" y="80.5" width="20" height="4" rx="2" fill="#0F172A" stroke={GOLD} strokeWidth="0.7" />
          <polygon points="60,83 62.5,86 60,89 57.5,86" fill={DIAMOND} stroke={GOLD} strokeWidth="0.8" />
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
          <path d="M18 122 C22 96, 38 93, 60 96 C82 93, 98 96, 102 122 Z" fill="#F4F4F2" />
          <ZebraStripes
            clipId={`${goldGradId}-zf`}
            clipPath="M18 122 C22 96, 38 93, 60 96 C82 93, 98 96, 102 122 Z"
          />
          <rect x="49" y="81.5" width="22" height="4.2" rx="2" fill={gold} />
        </g>
      );
    case 15: // Rochie Mov + Boa de Pene Roz
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C22 98, 38 95, 60 98 C82 95, 98 98, 102 122 Z" fill="#6B21A8" />
          <g fill="#F9A8D4">
            {quadPoints([18, 112], [30, 86], [48, 90], 7).map(([x, y], i) => (
              <circle key={`l${i}`} cx={x} cy={y} r={5.2 - (i % 2) * 0.8} />
            ))}
            {quadPoints([102, 112], [90, 86], [72, 90], 7).map(([x, y], i) => (
              <circle key={`r${i}`} cx={x} cy={y} r={5.2 - (i % 2) * 0.8} />
            ))}
          </g>
          <g fill="#FBCFE8" opacity="0.8">
            {quadPoints([20, 110], [31, 87], [47, 89], 5).map(([x, y], i) => (
              <circle key={`hl${i}`} cx={x - 1} cy={y - 1.5} r="1.6" />
            ))}
            {quadPoints([100, 110], [89, 87], [73, 89], 5).map(([x, y], i) => (
              <circle key={`hr${i}`} cx={x + 1} cy={y - 1.5} r="1.6" />
            ))}
          </g>
          <polygon points="60,92 63,95.5 60,99 57,95.5" fill={DIAMOND} stroke={GOLD} strokeWidth="0.8" />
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
    case 18: // Rochie Roz Neon Bandeau + colier auriu
      return (
        <g>
          <path d={BODY_PATH} fill={skinBase} />
          <path d="M18 122 C20 104, 34 100, 60 102 C86 100, 100 104, 102 122 Z" fill="#FF2D95" />
          <path d="M22 108 Q40 102 60 105 Q80 102 98 108" fill="none" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="2" />
          <path d="M47 85 Q60 95 73 85" fill="none" stroke={gold} strokeWidth="1.8" />
          <path d="M45 86 Q60 101 75 86" fill="none" stroke={gold} strokeWidth="1.4" />
          <circle cx="60" cy="93.5" r="2.2" fill={gold} />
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
    default:
      return null;
  }
}
