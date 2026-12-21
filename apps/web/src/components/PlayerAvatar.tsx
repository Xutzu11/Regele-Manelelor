import { useId, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  AVATAR_SKIN_TONES,
  parseAvatar,
  type AvatarConfig,
} from '@regele/shared';
import {
  renderExtraAccessory,
  renderExtraBackHair,
  renderExtraFrontHair,
  renderExtraOutfit,
} from './AvatarPartsExtra.js';

interface PlayerAvatarProps {
  avatar: string | AvatarConfig;
  size?: number;
  crown?: boolean;
  crownAnimate?: boolean;
  crownDelay?: number;
  className?: string;
  ringClassName?: string;
}

function renderBackHair(gender: 'm' | 'f', hair: number) {
  if (gender === 'm') {
    if (hair === 7) {
      // Păr lung băiat
      return (
        <path
          d="M34 48 C30 66, 31 82, 37 92 L83 92 C89 82, 90 66, 86 48 C84 28, 36 28, 34 48 Z"
          fill="#1B1312"
        />
      );
    }
    if (hair === 10) {
      // Bandană 24K — nod și capete în spate
      return (
        <g>
          <path d="M77 39 C89 43, 94 54, 91 68 L85 65 C87 55, 84 47, 75 44 Z" fill="#120F18" stroke="#F5C542" strokeWidth="0.9" />
          <path d="M77 41 C85 48, 86 58, 82 70 L78 68 C81 58, 80 50, 74 45 Z" fill="#1B1624" />
        </g>
      );
    }
    if (hair === 14) {
      // Coc Modern (Man-bun în spate sus)
      return (
        <g>
          <circle cx="60" cy="18" r="10" fill="#181316" />
          <path d="M52 24 Q60 27 68 24" fill="none" stroke="#F5C542" strokeWidth="2" />
        </g>
      );
    }
    return renderExtraBackHair('m', hair);
  }

  // Female back hair styles
  switch (hair) {
    case 0: // Lung Negru
      return (
        <path
          d="M31 44 C26 66, 27 88, 33 102 L87 102 C93 88, 94 66, 89 44 C85 22, 35 22, 31 44 Z"
          fill="#151015"
        />
      );
    case 1: // Bucle Aurii (castaniu-auriu ondulat)
      return (
        <path
          d="M30 46 C22 58, 25 72, 23 84 C22 94, 30 102, 37 102 L83 102 C90 102, 98 94, 97 84 C95 72, 98 58, 90 46 C86 22, 34 22, 30 46 Z"
          fill="#5C3818"
        />
      );
    case 2: // Blond Platinat
      return (
        <path
          d="M31 44 C25 66, 26 90, 32 103 L88 103 C94 90, 95 66, 89 44 C85 21, 35 21, 31 44 Z"
          fill="#EBD28C"
        />
      );
    case 3: // Coadă Înaltă
      return (
        <g>
          <path
            d="M52 24 C48 12, 72 10, 82 22 C96 36, 98 62, 90 80 C84 74, 83 56, 76 40 Z"
            fill="#1D1318"
          />
          <path
            d="M74 22 C88 34, 91 54, 87 72"
            fill="none"
            stroke="#543D4B"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.7"
          />
          <ellipse cx="60" cy="21" rx="9" ry="5" fill="#F5C542" />
        </g>
      );
    case 4: // Bob Glam
      return (
        <g>
          <path
            d="M32 45 C29 60, 30 74, 38 79 L82 79 C90 74, 91 60, 88 45 C85 24, 35 24, 32 45 Z"
            fill="#1A121C"
          />
          <path
            d="M34 54 C32 64, 34 71, 38 75 M86 54 C88 64, 86 71, 82 75"
            fill="none"
            stroke="#4D3854"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      );
    case 5: // Roșcat Foc
      return (
        <path
          d="M30 45 C23 64, 24 88, 33 102 L87 102 C96 88, 97 64, 90 45 C86 22, 34 22, 30 45 Z"
          fill="#9E2A1C"
        />
      );
    case 6: // Coc Regal
      return (
        <g>
          <circle cx="60" cy="18" r="14" fill="#1C1418" />
          <path
            d="M48 24 Q60 29 72 24"
            fill="none"
            stroke="#F5C542"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
    case 7: // Roz Ombre
      return (
        <g>
          <path
            d="M30 45 C24 64, 25 86, 33 103 L87 103 C95 86, 96 64, 90 45 C86 22, 34 22, 30 45 Z"
            fill="#351830"
          />
          <path
            d="M27 62 C25 78, 28 93, 33 103 L87 103 C92 93, 95 78, 93 62 C82 68, 70 69, 60 68 C50 69, 38 68, 27 62 Z"
            fill="#9D2B6B"
            opacity="0.7"
          />
          <path
            d="M27 77 C27 89, 29 97, 33 103 L87 103 C91 97, 93 89, 93 77 C80 82, 70 83, 60 82 C50 83, 40 82, 27 77 Z"
            fill="#EC4899"
            opacity="0.82"
          />
          <path
            d="M31 89 Q35 96 38 101 M89 89 Q85 96 82 101"
            fill="none"
            stroke="#F9A8D4"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.65"
          />
        </g>
      );
    case 8: // Două Cozi Glam cu inele aurii
      return (
        <g>
          <path d="M36 44 C24 52, 20 76, 26 98 C32 98, 36 86, 38 66 Z" fill="#23161C" stroke="#3D2833" strokeWidth="1" />
          <path d="M84 44 C96 52, 100 76, 94 98 C88 98, 84 86, 82 66 Z" fill="#23161C" stroke="#3D2833" strokeWidth="1" />
          <path d="M31 54 C27 66, 26 78, 28 92 M89 54 C93 66, 94 78, 92 92" fill="none" stroke="#5E4250" strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
          <rect x="24" y="64" width="11" height="3.2" rx="1.5" fill="#F5C542" stroke="#A86E0B" strokeWidth="0.5" />
          <rect x="24.5" y="79" width="9.5" height="3.2" rx="1.5" fill="#FCE38A" stroke="#A86E0B" strokeWidth="0.5" />
          <rect x="85" y="64" width="11" height="3.2" rx="1.5" fill="#F5C542" stroke="#A86E0B" strokeWidth="0.5" />
          <rect x="86" y="79" width="9.5" height="3.2" rx="1.5" fill="#FCE38A" stroke="#A86E0B" strokeWidth="0.5" />
        </g>
      );
    case 9: // Beretă Divă + bucle lungi
      return (
        <path
          d="M30 46 C24 66, 25 88, 33 101 L87 101 C95 88, 96 66, 90 46 C86 24, 34 24, 30 46 Z"
          fill="#2B1810"
        />
      );
    default:
      return renderExtraBackHair('f', hair);
  }
}

function renderFrontHair(gender: 'm' | 'f', hair: number, skinShade: string) {
  if (gender === 'm') {
    switch (hair) {
      case 0: // Fade Clasic
        return (
          <path
            d="M38 46 C37 32, 46 24, 60 24 C74 24, 83 32, 82 46 C79 38, 72 35, 60 35 C48 35, 41 38, 38 46 Z"
            fill="#171315"
          />
        );
      case 1: // Gel Slick / Pompadour
        return (
          <g>
            <path
              d="M37 46 C36 30, 44 18, 63 20 C79 21, 85 31, 83 46 C80 37, 73 33, 59 33 C47 33, 41 38, 37 46 Z"
              fill="#151215"
            />
            <path
              d="M47 26 Q62 22 74 28"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.22"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        );
      case 2: // Tuns Zero cu luciu!
        return (
          <g>
            <ellipse cx="52" cy="33" rx="6" ry="2.6" fill="#FFFFFF" opacity="0.28" transform="rotate(-14 52 33)" />
            <circle cx="47" cy="31" r="1.4" fill="#FFFFFF" opacity="0.4" />
          </g>
        );
      case 3: // Șapcă Lux (stil Gucci dungi roșu-verde-auriu)
        return (
          <g>
            {/* Subtle fade temples beneath cap */}
            <path d="M38 46 C38 42, 39 40, 41 39 L41 46 Z M82 46 C82 42, 81 40, 79 39 L79 46 Z" fill="#171315" />
            {/* Full two-segment dome — covers skull completely */}
            <path d="M36 41 C36 22, 46 18, 60 18 C74 18, 84 22, 84 41 Z" fill="#1F1915" />
            <path d="M37 35.5 Q60 30.5 83 35.5 L83.5 39.5 Q60 34.5 36.5 39.5 Z" fill="#15803D" />
            <path d="M37 37 Q60 32 83 37 L83.3 38.5 Q60 33.5 36.7 38.5 Z" fill="#DC2626" />
            <path d="M32 41 Q60 35.5 88 41 Q60 45.5 32 41 Z" fill="#14100E" stroke="#F5C542" strokeWidth="1" />
            <circle cx="60" cy="27.5" r="3" fill="#F5C542" />
            <circle cx="60" cy="18.2" r="1.5" fill="#F5C542" />
          </g>
        );
      case 4: // Creț Modern
        return (
          <g fill="#191416">
            <circle cx="43" cy="34" r="6.5" />
            <circle cx="51" cy="28" r="7.5" />
            <circle cx="61" cy="26" r="8" />
            <circle cx="70" cy="29" r="7" />
            <circle cx="77" cy="35" r="6" />
            <circle cx="46" cy="38" r="4.5" />
            <circle cx="74" cy="38" r="4.5" />
          </g>
        );
      case 5: // Blond VIP
        return (
          <g>
            <path
              d="M38 46 C36 30, 46 21, 61 21 C76 21, 84 31, 82 46 C79 38, 72 34, 60 34 C48 34, 41 38, 38 46 Z"
              fill="#E7C86E"
            />
            <path
              d="M46 27 Q60 23 73 28"
              fill="none"
              stroke="#FFF8D6"
              strokeOpacity="0.55"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        );
      case 6: // Fade + Barbă de Rege
        return (
          <g>
            <path
              d="M38 45 C38 31, 46 23, 60 23 C74 23, 82 31, 82 45 C79 37, 72 34, 60 34 C48 34, 41 37, 38 45 Z"
              fill="#171212"
            />
            {/* Contoured royal beard */}
            <path
              d="M39 58 C39 73, 48 80, 60 80 C72 80, 81 73, 81 58 C78 65, 72 69, 66 68 C63 67, 57 67, 54 68 C48 69, 42 65, 39 58 Z"
              fill="#1A1414"
              opacity="0.92"
            />
            <path
              d="M52 64 Q60 61.5 68 64"
              fill="none"
              stroke="#1A1414"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        );
      case 7: // Păr Lung + Barbă fină
        return (
          <g>
            <path
              d="M36 47 C36 28, 48 22, 60 22 C72 22, 84 28, 84 47 C78 36, 68 32, 60 32 C52 32, 42 36, 36 47 Z"
              fill="#1B1312"
            />
            <path
              d="M44 68 C48 76, 72 76, 76 68"
              fill="none"
              stroke={skinShade}
              strokeWidth="2"
              opacity="0.4"
            />
          </g>
        );
      case 8: // Buzz Cut + Mustață Boss (stil Guță)
        return (
          <g>
            <path
              d="M38.5 44 C38 29, 47 24, 60 24 C73 24, 82 29, 81.5 44 C78 37, 71 34, 60 34 C49 34, 42 37, 38.5 44 Z"
              fill="#231B1A"
              opacity="0.9"
            />
            <path
              d="M49 63.5 Q55 59.5 60 62 Q65 59.5 71 63.5 Q65 65.5 60 63.8 Q55 65.5 49 63.5 Z"
              fill="#171212"
            />
          </g>
        );
      case 9: // Pălărie Fedora Mafia / Nașu' cu bandă aurie
        return (
          <g>
            <path d="M38 46 C38 42, 40 39, 42 38 L42 46 Z M82 46 C82 42, 80 39, 78 38 L78 46 Z" fill="#16131C" />
            <path d="M39 39 L44 19 Q60 15 76 19 L81 39 Z" fill="#16131C" />
            <path d="M40.5 34 Q60 31 79.5 34 L81 38.5 Q60 35.5 39 38.5 Z" fill="#F5C542" />
            <ellipse cx="60" cy="39" rx="31" ry="5.5" fill="#100D16" stroke="#F5C542" strokeWidth="1" />
          </g>
        );
      case 10: // Bandană Neagră + Auriu 24K
        return (
          <g>
            <path
              d="M37 45 C36 26, 46 22, 60 22 C74 22, 84 26, 83 45 Q60 37 37 45 Z"
              fill="#120F18"
              stroke="#F5C542"
              strokeWidth="1.2"
            />
            <path d="M39 38 Q60 32.5 81 38" fill="none" stroke="#FCE38A" strokeWidth="1.8" strokeDasharray="3 2.5" />
            <path d="M44 28 Q60 24.5 76 28" fill="none" stroke="#F5C542" strokeWidth="0.9" opacity="0.55" />
            <polygon points="60,26.5 63,30 60,33.5 57,30" fill="#F5C542" stroke="#FFF4C2" strokeWidth="0.6" />
          </g>
        );
      case 11: // Creastă Gel / Mohawk
        return (
          <g>
            <path
              d="M50 35 L52 17 L57 22 L60 14 L63 22 L68 17 L70 35 Q60 31 50 35 Z"
              fill="#151118"
            />
            <path
              d="M55 23 L60 17 L65 23"
              fill="none"
              stroke="#F5C542"
              strokeOpacity="0.65"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        );
      case 12: // Căciulă Beanie Lux
        return (
          <g>
            <path d="M38 46 C38 42, 40 40, 42 39 L42 46 Z M82 46 C82 42, 80 40, 78 39 L78 46 Z" fill="#1C1410" />
            <path d="M36.5 40 C36 21, 46 16, 60 16 C74 16, 84 21, 83.5 40 Z" fill="#3B2314" />
            <g fill="none" stroke="#573620" strokeWidth="1.1" opacity="0.7">
              <path d="M47 19 Q45 27 45 35" />
              <path d="M54 17 Q53 26 53 34" />
              <path d="M66 17 Q67 26 67 34" />
              <path d="M73 19 Q75 27 75 35" />
            </g>
            <path
              d="M35.5 36.5 Q60 32.5 84.5 36.5 L83.8 43 Q60 39 36.2 43 Z"
              fill="#26150B"
              stroke="#F5C542"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <rect x="55" y="35.5" width="10" height="5.5" rx="1.5" fill="#F5C542" />
            <circle cx="60" cy="38.2" r="1.2" fill="#26150B" />
          </g>
        );
      case 13: // Grizonat Argintiu + Cioc (Nașu')
        return (
          <g>
            <path
              d="M38 45 C37 29, 47 22.5, 60 22.5 C73 22.5, 83 29, 82 45 C79 37, 72 34, 60 34 C48 34, 41 37, 38 45 Z"
              fill="#94A3B8"
            />
            <path d="M44 28.5 Q60 24.5 76 28.5" fill="none" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
            {/* Contoured silver goatee framing the smile cleanly */}
            <path
              d="M51 63.5 Q55.5 60.5 60 62.5 Q64.5 60.5 69 63.5 Q65 65 60 64 Q55 65 51 63.5 Z"
              fill="#64748B"
            />
            <path
              d="M51.5 64 C50.5 72.5, 54.5 78.5, 60 79.5 C65.5 78.5, 69.5 72.5, 68.5 64 C67 69, 64 71.8, 60 71.8 C56 71.8, 53 69, 51.5 64 Z"
              fill="#64748B"
              opacity="0.94"
            />
            <path d="M55 74.5 Q60 76.5 65 74.5" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
          </g>
        );
      case 14: // Coc Modern (Man-bun fade)
        return (
          <path
            d="M38 45 C38 30, 47 23, 60 23 C73 23, 82 30, 82 45 C79 37, 71 33, 60 33 C49 33, 41 37, 38 45 Z"
            fill="#181316"
          />
        );
      default:
        return renderExtraFrontHair('m', hair, skinShade);
    }
  }

  // Female styles 10+ (Colecția Baron) render their own bangs / framing
  if (hair >= 10) {
    return renderExtraFrontHair('f', hair, skinShade);
  }

  // Female front hair bangs / framing
  const colorMap: Record<number, string> = {
    0: '#151015',
    1: '#7A4C22',
    2: '#F2DE9F',
    3: '#1D1318',
    4: '#1A121C',
    5: '#B83322',
    6: '#1C1418',
    7: '#351932',
    8: '#1D1216',
    9: '#2B1810',
  };
  const col = colorMap[hair] ?? '#151015';

  return (
    <g>
      <path
        d="M37 48 C37 28, 48 23, 60 23 C72 23, 83 28, 83 48 C79 38, 70 33, 58 33 C48 33, 41 38, 37 48 Z"
        fill={col}
      />
      <path
        d="M41 32 Q56 26 73 33"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={hair === 2 ? '0.45' : '0.16'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {hair === 9 && (
        /* Beretă Glam Divă cu bandă 24K + perlă */
        <g>
          <path
            d="M34 40 C31 23, 47 16, 67 17.5 C84 19, 89 29, 82 39 Q59 33 34 40 Z"
            fill="#9D174D"
            stroke="#F5C542"
            strokeWidth="1.1"
          />
          <path d="M36 39 Q59 33.5 81 38.5" fill="none" stroke="#500724" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M44 24 Q60 19.5 76 23.5" fill="none" stroke="#F472B6" strokeOpacity="0.4" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M60 17.5 L61.5 14" stroke="#701A3C" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="72" cy="28" r="2.7" fill="#FFF7CC" stroke="#F5C542" strokeWidth="0.8" />
        </g>
      )}
    </g>
  );
}

function renderAccessory(acc: number, gender: 'm' | 'f') {
  const earY = 56;
  const diamondStuds = (
    <g>
      <polygon points={`36,${earY - 3} 39,${earY} 36,${earY + 3} 33,${earY}`} fill="#E0F7FF" stroke="#F5C542" strokeWidth="1" />
      <polygon points={`84,${earY - 3} 87,${earY} 84,${earY + 3} 81,${earY}`} fill="#E0F7FF" stroke="#F5C542" strokeWidth="1" />
      <circle cx="36" cy={earY - 1} r="1" fill="#FFFFFF" />
      <circle cx="84" cy={earY - 1} r="1" fill="#FFFFFF" />
    </g>
  );

  const aviators24K = (
    <g>
      <line x1="41" y1="50" x2="79" y2="50" stroke="#F5C542" strokeWidth="1.8" />
      <path d="M40 50 Q49 48 57 52 Q56 61 48 61 Q41 61 40 50 Z" fill="#120E18" stroke="#F5C542" strokeWidth="1.8" />
      <path d="M80 50 Q71 48 63 52 Q64 61 72 61 Q79 61 80 50 Z" fill="#120E18" stroke="#F5C542" strokeWidth="1.8" />
      <line x1="43" y1="53" x2="48" y2="58" stroke="#FCE38A" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="66" y1="53" x2="71" y2="58" stroke="#FCE38A" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );

  switch (acc) {
    case 0:
      return null;
    case 1: // Aviator 24K
      return aviators24K;
    case 2: // Ochelari Lux (pătrați negri cu aur)
      return (
        <g>
          <rect x="40" y="48.5" width="17" height="11" rx="2.5" fill="#0B090F" stroke="#F5C542" strokeWidth="1.6" />
          <rect x="63" y="48.5" width="17" height="11" rx="2.5" fill="#0B090F" stroke="#F5C542" strokeWidth="1.6" />
          <line x1="57" y1="52" x2="63" y2="52" stroke="#F5C542" strokeWidth="2.2" />
          <rect x="41.5" y="50" width="3" height="2" fill="#FCE38A" />
          <rect x="75.5" y="50" width="3" height="2" fill="#FCE38A" />
        </g>
      );
    case 3: // Ochelari VIP shield
      return (
        <g>
          <path
            d="M39 49 L81 49 L79 59 Q69 61 60 56 Q51 61 41 59 Z"
            fill="#140C24"
            stroke="#FCE38A"
            strokeWidth="1.7"
          />
          <line x1="43" y1="51.5" x2="54" y2="51.5" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="77" cy="52" r="1.6" fill="#E0F7FF" />
        </g>
      );
    case 4: // Diamante la urechi (+ creole fine la fete)
      return gender === 'f' ? (
        <g>
          <circle cx="36" cy={earY + 3} r="4.5" fill="none" stroke="#F5C542" strokeWidth="1.8" />
          <circle cx="84" cy={earY + 3} r="4.5" fill="none" stroke="#F5C542" strokeWidth="1.8" />
          {diamondStuds}
        </g>
      ) : (
        diamondStuds
      );
    case 5: // Piercing Aur (nas + sprânceană + ureche)
      return (
        <g>
          <circle cx="63.5" cy="59.5" r="1.8" fill="none" stroke="#FCE38A" strokeWidth="1.3" />
          <circle cx="73" cy="45.5" r="1.4" fill="#FCE38A" />
          <circle cx="75.5" cy="48" r="1.2" fill="#FCE38A" />
          <circle cx="36" cy={earY + 2} r="3.2" fill="none" stroke="#F5C542" strokeWidth="1.6" />
        </g>
      );
    case 6: // Ochelari Club (roz-mov VIP)
      return (
        <g>
          <circle cx="49" cy="54" r="8" fill="#E11D74" fillOpacity="0.58" stroke="#FCE38A" strokeWidth="1.7" />
          <circle cx="71" cy="54" r="8" fill="#E11D74" fillOpacity="0.58" stroke="#FCE38A" strokeWidth="1.7" />
          <line x1="57" y1="53" x2="63" y2="53" stroke="#FCE38A" strokeWidth="1.8" />
          <path d="M45 50 Q48 48 51 50" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M67 50 Q70 48 73 50" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    case 7: // Combo Boss (Aviator 24K + Diamante + sclipire)
      return (
        <g>
          {aviators24K}
          {diamondStuds}
        </g>
      );
    case 8: // Trabuc Cubanez cu jar și fumișor
      return (
        <g>
          <path d="M64 67 L84 72 L83 76 L63 70.5 Z" fill="#6B3B1E" stroke="#3B1E0D" strokeWidth="0.9" />
          <rect x="70" y="68.5" width="3.5" height="4.2" fill="#F5C542" transform="rotate(14 70 68.5)" />
          <circle cx="84.2" cy="74" r="2.2" fill="#F97316" />
          <circle cx="84.8" cy="74" r="1.1" fill="#FEF08A" />
          <path d="M86 70 Q90 64 87 58 Q92 53 89 48" fill="none" stroke="#E2E8F0" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 9: // Ochelari cu simbol $ 24K
      return (
        <g>
          <circle cx="49" cy="54" r="8.2" fill="#0B090F" stroke="#F5C542" strokeWidth="1.8" />
          <circle cx="71" cy="54" r="8.2" fill="#0B090F" stroke="#F5C542" strokeWidth="1.8" />
          <line x1="57.2" y1="53" x2="62.8" y2="53" stroke="#F5C542" strokeWidth="2" />
          <text x="49" y="57.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FCE38A">$</text>
          <text x="71" y="57.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FCE38A">$</text>
        </g>
      );
    case 10: // Bancnotă 500€ Flex în colțul gurii
      return (
        <g transform="rotate(14 67 68)">
          <rect x="66" y="65.5" width="23" height="11.5" rx="2" fill="#6D28D9" stroke="#F5C542" strokeWidth="1.2" />
          <text x="77.5" y="73.8" textAnchor="middle" fontSize="7.3" fontWeight="900" fill="#FCE38A">500€</text>
        </g>
      );
    case 11: // Ochelari Oglindă Aurii 24K
      return (
        <g>
          <line x1="41" y1="50" x2="79" y2="50" stroke="#FFF4C2" strokeWidth="1.8" />
          <path d="M40 50 Q49 48 57 52 Q56 61 48 61 Q41 61 40 50 Z" fill="#F5C542" stroke="#FFF4C2" strokeWidth="1.5" />
          <path d="M80 50 Q71 48 63 52 Q64 61 72 61 Q79 61 80 50 Z" fill="#F5C542" stroke="#FFF4C2" strokeWidth="1.5" />
          <line x1="43" y1="52.5" x2="52" y2="59" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
          <line x1="66" y1="52.5" x2="75" y2="59" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 12: // Monoclu 24K cu lănțișor de Boier
      return (
        <g>
          <circle cx="70" cy="53.5" r="7.5" fill="#E0F2FE" fillOpacity="0.22" stroke="#F5C542" strokeWidth="2" />
          <path d="M77.5 55 Q82 68 78 82" fill="none" stroke="#FCE38A" strokeWidth="1.3" strokeDasharray="2 1.8" />
          <line x1="66" y1="50" x2="71" y2="52" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      );
    case 13: // Căști Over-Ear 24K Gold (DJ / Lăutar modern)
      return (
        <g>
          <path
            d="M36 50 C36 27, 47 22.5, 60 22.5 C73 22.5, 84 27, 84 50"
            fill="none"
            stroke="#F5C542"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M47 24.5 Q60 22 73 24.5"
            fill="none"
            stroke="#181224"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="32" y="45.5" width="8.2" height="18.5" rx="4" fill="#181224" stroke="#FCE38A" strokeWidth="1.7" />
          <rect x="79.8" y="45.5" width="8.2" height="18.5" rx="4" fill="#181224" stroke="#FCE38A" strokeWidth="1.7" />
          <circle cx="36.1" cy="54.8" r="2" fill="#F5C542" />
          <circle cx="83.9" cy="54.8" r="2" fill="#F5C542" />
        </g>
      );
    case 14: // Tatuaj mic Diamant + Ochelari Albastri Club
      return (
        <g>
          <rect x="40" y="49" width="17" height="10" rx="4" fill="#0EA5E9" fillOpacity="0.55" stroke="#FCE38A" strokeWidth="1.5" />
          <rect x="63" y="49" width="17" height="10" rx="4" fill="#0EA5E9" fillOpacity="0.55" stroke="#FCE38A" strokeWidth="1.5" />
          <line x1="57" y1="53" x2="63" y2="53" stroke="#FCE38A" strokeWidth="1.8" />
          {/* Tiny cheek diamond tattoo */}
          <polygon points="73,61.5 75.5,64 73,66.5 70.5,64" fill="#181124" stroke="#FCE38A" strokeWidth="0.7" />
        </g>
      );
    default:
      return renderExtraAccessory(acc, gender);
  }
}

function renderOutfit(gender: 'm' | 'f', outfit: number, skinBase: string, goldGradId: string) {
  const bodyPath = 'M 14 122 C 16 90, 34 82, 60 82 C 86 82, 104 90, 106 122 Z';

  if (gender === 'm') {
    switch (outfit) {
      case 0: // Cămașă neagră descheiată + Lanț gros 24K
        return (
          <g>
            <path d={bodyPath} fill="#14111A" />
            <path d="M51 82 L60 102 L69 82 Z" fill={skinBase} />
            <path d="M48 82 L53 96 L44 92 Z" fill="#231D2D" />
            <path d="M72 82 L67 96 L76 92 Z" fill="#231D2D" />
            <path
              d="M46 84 Q60 105 74 84"
              fill="none"
              stroke={`url(#${goldGradId})`}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>
        );
      case 1: // Sacou negru cu revere aurii + papion
        return (
          <g>
            <path d={bodyPath} fill="#120E19" />
            <path d="M50 82 L60 106 L70 82 Z" fill="#F8F5EE" />
            <path d="M44 83 L58 106 L49 103 L40 89 Z" fill={`url(#${goldGradId})`} />
            <path d="M76 83 L62 106 L71 103 L80 89 Z" fill={`url(#${goldGradId})`} />
            <polygon points="53,86 60,90 53,94" fill="#181220" stroke="#F5C542" strokeWidth="0.9" />
            <polygon points="67,86 60,90 67,94" fill="#181220" stroke="#F5C542" strokeWidth="0.9" />
            <circle cx="60" cy="90" r="2.2" fill="#F5C542" />
          </g>
        );
      case 2: // Cămașă Baroc Versace (negru + auriu)
        return (
          <g>
            <path d={bodyPath} fill="#120E12" />
            <path d="M24 98 Q36 90 46 102 T68 102 T96 98" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.8" />
            <path d="M22 110 Q40 103 60 112 T98 110" fill="none" stroke="#F5C542" strokeWidth="2.2" opacity="0.85" />
            <circle cx="38" cy="100" r="4" fill="none" stroke="#FCE38A" strokeWidth="1.5" />
            <circle cx="82" cy="100" r="4" fill="none" stroke="#FCE38A" strokeWidth="1.5" />
            <path d="M52 82 L60 95 L68 82 Z" fill={skinBase} />
            <path d="M49 84 Q60 98 71 84" fill="none" stroke="#FCE38A" strokeWidth="2.5" />
          </g>
        );
      case 3: // Blană de Boss + Lanț cu Dolar $
        return (
          <g>
            <path d={bodyPath} fill="#2C1B10" />
            {/* Fluffy fur collar */}
            <path
              d="M28 96 C26 84, 38 78, 49 84 C55 88, 65 88, 71 84 C82 78, 94 84, 92 96 C88 102, 78 100, 72 95 L60 100 L48 95 C42 100, 32 102, 28 96 Z"
              fill="#7A502E"
              stroke="#B58555"
              strokeWidth="1.4"
            />
            <path d="M47 86 Q60 103 73 86" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.8" />
            <circle cx="60" cy="106" r="7.5" fill={`url(#${goldGradId})`} stroke="#FFF4C2" strokeWidth="1" />
            <text x="60" y="110" textAnchor="middle" fontSize="11" fontWeight="900" fill="#1A0E02">
              $
            </text>
          </g>
        );
      case 4: // Cămașă Albă + 3 Lanțuri 24K
        return (
          <g>
            <path d={bodyPath} fill="#F5F0E6" />
            <path d="M51 82 L60 101 L69 82 Z" fill={skinBase} />
            <path d="M48 84 Q60 96 72 84" fill="none" stroke="#FCE38A" strokeWidth="2" />
            <path d="M45 85 Q60 104 75 85" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="3.2" />
            <path d="M42 87 Q60 113 78 87" fill="none" stroke="#D49B1A" strokeWidth="3.8" />
          </g>
        );
      case 5: // Trening de firmă negru cu dungi aurii
        return (
          <g>
            <path d={bodyPath} fill="#14141C" />
            <path d="M23 92 L45 84 M20 99 L43 90" stroke="#F5C542" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M97 92 L75 84 M100 99 L77 90" stroke="#F5C542" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="60" y1="84" x2="60" y2="122" stroke="#FCE38A" strokeWidth="2.2" />
            <rect x="46" y="81" width="28" height="7" rx="3" fill="#1E1E2B" stroke="#F5C542" strokeWidth="1" />
          </g>
        );
      case 6: // Geacă de piele + Cruce cu diamante
        return (
          <g>
            <path d={bodyPath} fill="#1A161E" />
            <path d="M48 82 L60 104 L72 82 Z" fill="#0B090F" />
            <path d="M43 84 L55 104 L46 105 L38 92 Z" fill="#2A2431" stroke="#524861" strokeWidth="1" />
            <path d="M77 84 L65 104 L74 105 L82 92 Z" fill="#2A2431" stroke="#524861" strokeWidth="1" />
            <path d="M49 84 Q60 98 71 84" fill="none" stroke="#F5C542" strokeWidth="1.8" />
            {/* Gold cross with diamond center */}
            <rect x="58.4" y="96" width="3.2" height="14" rx="1" fill={`url(#${goldGradId})`} />
            <rect x="54.5" y="100" width="11" height="3.2" rx="1" fill={`url(#${goldGradId})`} />
            <circle cx="60" cy="101.6" r="1.4" fill="#E0F7FF" />
          </g>
        );
      case 7: // Sacou Catifea Vișinie + Medalion
        return (
          <g>
            <path d={bodyPath} fill="#6B102E" />
            <path d="M51 82 L60 104 L69 82 Z" fill="#140B1A" />
            <path d="M46 83 L58 104 L50 104 L42 89 Z" fill="#4A0A20" stroke="#F5C542" strokeWidth="1.1" />
            <path d="M74 83 L62 104 L70 104 L78 89 Z" fill="#4A0A20" stroke="#F5C542" strokeWidth="1.1" />
            <circle cx="60" cy="102" r="5.5" fill={`url(#${goldGradId})`} stroke="#FFF4C2" strokeWidth="1" />
          </g>
        );
      case 8: // Tricou Negru 500€
        return (
          <g>
            <path d={bodyPath} fill="#14111B" />
            <path d="M49 84 Q60 94 71 84" fill="none" stroke="#F5C542" strokeWidth="2.4" />
            <rect x="42" y="96" width="36" height="18" rx="3" fill="#6D28D9" stroke="#F5C542" strokeWidth="1.5" />
            <text x="60" y="109" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FCE38A">
              500€
            </text>
          </g>
        );
      case 9: // Cămașă Leopard + Lănțișor
        return (
          <g>
            <path d={bodyPath} fill="#D99B38" />
            <g fill="#261608" opacity="0.82">
              <ellipse cx="34" cy="98" rx="5" ry="3.5" />
              <ellipse cx="46" cy="108" rx="4.5" ry="3" />
              <ellipse cx="75" cy="107" rx="5" ry="3.5" />
              <ellipse cx="86" cy="98" rx="4.5" ry="3" />
              <ellipse cx="32" cy="113" rx="4" ry="3" />
              <ellipse cx="88" cy="113" rx="4.5" ry="3" />
              <ellipse cx="60" cy="113" rx="5" ry="3" />
            </g>
            <path d="M51 82 L60 98 L69 82 Z" fill={skinBase} />
            <path d="M48 84 Q60 100 72 84" fill="none" stroke="#FFF4C2" strokeWidth="2.4" />
          </g>
        );
      case 10: // Costum Alb de Naș + Trandafir Roșu
        return (
          <g>
            <path d={bodyPath} fill="#F8F5EE" />
            <path d="M50 82 L60 106 L70 82 Z" fill="#181220" />
            <path d="M45 83 L58 106 L49 104 L41 90 Z" fill="#E7DFD1" stroke="#F5C542" strokeWidth="1" />
            <path d="M75 83 L62 106 L71 104 L79 90 Z" fill="#E7DFD1" stroke="#F5C542" strokeWidth="1" />
            {/* Red rose on lapel */}
            <circle cx="74" cy="96" r="4" fill="#E11D48" />
            <circle cx="74" cy="96" r="1.8" fill="#FDA4AF" />
            <path d="M74 100 L72 105" stroke="#16A34A" strokeWidth="1.5" />
          </g>
        );
      case 11: // Hanorac Negru + Lanț cu Coroană 24K
        return (
          <g>
            <path d={bodyPath} fill="#181422" />
            <path d="M44 82 Q60 94 76 82" fill="none" stroke="#2D263D" strokeWidth="5" />
            <line x1="53" y1="88" x2="53" y2="104" stroke="#E2E8F0" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="67" y1="88" x2="67" y2="104" stroke="#E2E8F0" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M48 84 Q60 102 72 84" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
            <polygon points="54,107 55,100 58,103 60,99 62,103 65,100 66,107" fill={`url(#${goldGradId})`} />
          </g>
        );
      case 12: // Cămașă de Mătase Aurie 24K
        return (
          <g>
            <path d={bodyPath} fill={`url(#${goldGradId})`} />
            <path d="M51 82 L60 100 L69 82 Z" fill={skinBase} />
            <path d="M48 82 L53 96 L43 92 Z" fill="#D49B1A" />
            <path d="M72 82 L67 96 L77 92 Z" fill="#D49B1A" />
            <circle cx="60" cy="106" r="2.2" fill="#E0F7FF" stroke="#181220" strokeWidth="0.8" />
            <circle cx="60" cy="114" r="2.2" fill="#E0F7FF" stroke="#181220" strokeWidth="0.8" />
          </g>
        );
      case 13: // Vestă Lăutar + Papion Roșu + Lanț de Ceas
        return (
          <g>
            <path d={bodyPath} fill="#F8F5EE" />
            <path d="M35 84 L48 84 L60 106 L72 84 L85 84 L88 122 L32 122 Z" fill="#1E152A" stroke="#F5C542" strokeWidth="1" />
            <polygon points="53,86 60,90 53,94" fill="#DC2626" />
            <polygon points="67,86 60,90 67,94" fill="#DC2626" />
            <circle cx="60" cy="90" r="2" fill="#FCE38A" />
            <path d="M60 108 Q72 117 82 111" fill="none" stroke="#F5C542" strokeWidth="1.8" />
          </g>
        );
      case 14: // Cămașă Tropicală Dubai + Lanț Gros
        return (
          <g>
            <path d={bodyPath} fill="#0F4C5C" />
            <path d="M28 106 Q36 96 44 102 M32 112 Q38 104 46 108" fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M92 106 Q84 96 76 102 M88 112 Q82 104 74 108" fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="38" cy="112" r="2.8" fill="#F43F5E" />
            <circle cx="82" cy="112" r="2.8" fill="#FBBF24" />
            <path d="M51 82 L60 99 L69 82 Z" fill={skinBase} />
            <path d="M47 84 Q60 103 73 84" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="3.5" />
          </g>
        );
      default:
        return (
          renderExtraOutfit('m', outfit, skinBase, goldGradId) ?? <path d={bodyPath} fill="#181224" />
        );
    }
  }

  // Female manelized luxury outfits (0..9 here, 10..19 in AvatarPartsExtra)
  switch (outfit) {
    case 0: // Rochie Neagră + Colier cu Diamante
      return (
        <g>
          <path d={bodyPath} fill={skinBase} />
          <path d="M18 122 C22 98, 38 94, 60 98 C82 94, 98 98, 102 122 Z" fill="#120E1A" stroke="#F5C542" strokeWidth="1" />
          <path d="M46 85 Q60 95 74 85" fill="none" stroke="#E0F7FF" strokeWidth="2" strokeDasharray="2 2.2" strokeLinecap="round" />
          <polygon points="60,90 63.5,94.5 60,99 56.5,94.5" fill="#E0F7FF" stroke="#F5C542" strokeWidth="0.9" />
        </g>
      );
    case 1: // Blană albă/roz de divă + colier auriu
      return (
        <g>
          <path d={bodyPath} fill="#1C1026" />
          <path
            d="M16 112 C14 90, 32 82, 46 89 C52 93, 68 93, 74 89 C88 82, 106 90, 104 112 C96 116, 86 112, 78 106 L60 112 L42 106 C34 112, 24 116, 16 112 Z"
            fill="#F9EDF2"
            stroke="#E7C8D8"
            strokeWidth="1.5"
          />
          <path d="M47 85 Q60 96 73 85" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.6" />
          <circle cx="60" cy="95" r="3" fill="#F5C542" />
        </g>
      );
    case 2: // Top Paiete 24K
      return (
        <g>
          <path d={bodyPath} fill={skinBase} />
          <path d="M18 122 C22 96, 38 92, 60 95 C82 92, 98 96, 102 122 Z" fill={`url(#${goldGradId})`} />
          <g fill="#FFFDF0" opacity="0.8">
            <circle cx="38" cy="105" r="1.8" />
            <circle cx="52" cy="110" r="2" />
            <circle cx="66" cy="104" r="1.8" />
            <circle cx="80" cy="111" r="2" />
            <circle cx="45" cy="116" r="1.5" />
            <circle cx="72" cy="116" r="1.6" />
          </g>
          <path d="M48 85 Q60 93 72 85" fill="none" stroke="#FCE38A" strokeWidth="2.2" />
        </g>
      );
    case 3: // Rochie Roșie de Gală + Inimă de Aur
      return (
        <g>
          <path d={bodyPath} fill={skinBase} />
          <path d="M17 122 C20 94, 38 90, 49 92 L60 108 L71 92 C82 90, 100 94, 103 122 Z" fill="#C81038" />
          <path d="M48 85 Q60 98 72 85" fill="none" stroke="#FCE38A" strokeWidth="1.8" />
          <path
            d="M60 100 C57 96, 54 98, 56 101 L60 105 L64 101 C66 98, 63 96, 60 100 Z"
            fill={`url(#${goldGradId})`}
          />
        </g>
      );
    case 4: // Bluză Baroc Versace
      return (
        <g>
          <path d={bodyPath} fill="#140F16" />
          <path d="M24 98 Q40 90 60 100 T96 98" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.6" />
          <circle cx="40" cy="108" r="4" fill="none" stroke="#FCE38A" strokeWidth="1.5" />
          <circle cx="80" cy="108" r="4" fill="none" stroke="#FCE38A" strokeWidth="1.5" />
          <circle cx="60" cy="108" r="4.5" fill="none" stroke="#F5C542" strokeWidth="1.6" />
          <path d="M47 85 Q60 94 73 85" fill="none" stroke="#FCE38A" strokeWidth="2.4" />
        </g>
      );
    case 5: // Top Leopard Glam + Choker Auriu
      return (
        <g>
          <path d={bodyPath} fill={skinBase} />
          <path d="M18 122 C22 96, 38 93, 60 96 C82 93, 98 96, 102 122 Z" fill="#D99B38" />
          <g fill="#261608" opacity="0.82">
            <ellipse cx="36" cy="106" rx="4.5" ry="3" />
            <ellipse cx="52" cy="112" rx="5" ry="3" />
            <ellipse cx="70" cy="106" rx="4.5" ry="3" />
            <ellipse cx="84" cy="113" rx="4.5" ry="3" />
          </g>
          <rect x="49" y="81.5" width="22" height="4.2" rx="2" fill={`url(#${goldGradId})`} />
        </g>
      );
    case 6: // Sacou Fucsia VIP + Perle
      return (
        <g>
          <path d={bodyPath} fill="#DB2777" />
          <path d="M50 82 L60 105 L70 82 Z" fill="#1B0F24" />
          <path d="M45 83 L58 105 L49 104 L41 90 Z" fill="#F472B6" />
          <path d="M75 83 L62 105 L71 104 L79 90 Z" fill="#F472B6" />
          <path d="M48 85 Q60 96 72 85" fill="none" stroke="#FFF8EB" strokeWidth="3.2" strokeDasharray="0.1 4.4" strokeLinecap="round" />
        </g>
      );
    case 7: // Rochie Smarald + Pandantiv Diamant
      return (
        <g>
          <path d={bodyPath} fill={skinBase} />
          <path d="M18 122 C21 95, 38 91, 60 96 C82 91, 99 95, 102 122 Z" fill="#047857" stroke="#34D399" strokeWidth="1" />
          <path d="M48 85 Q60 97 72 85" fill="none" stroke="#FCE38A" strokeWidth="1.6" />
          <polygon points="60,93 64,99 60,104 56,99" fill="#E0F7FF" stroke="#F5C542" strokeWidth="1" />
        </g>
      );
    case 8: // Trening Catifea Mov + Aur
      return (
        <g>
          <path d={bodyPath} fill="#581C87" />
          <path d="M23 92 L45 84 M20 99 L43 90" stroke="#FCE38A" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M97 92 L75 84 M100 99 L77 90" stroke="#FCE38A" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="60" y1="84" x2="60" y2="122" stroke="#F5C542" strokeWidth="2" />
          <circle cx="60" cy="95" r="2.6" fill="none" stroke="#FCE38A" strokeWidth="1.5" />
        </g>
      );
    case 9: // Lux 500€ Alb + Aur
      return (
        <g>
          <path d={bodyPath} fill="#F7F3EC" />
          <path d="M48 84 Q60 94 72 84" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
          <rect x="42" y="96" width="36" height="18" rx="3" fill="#7C3AED" stroke="#F5C542" strokeWidth="1.5" />
          <text x="60" y="109" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FCE38A">
            500€
          </text>
        </g>
      );
    default:
      return renderExtraOutfit('f', outfit, skinBase, goldGradId) ?? <path d={bodyPath} fill="#181224" />;
  }
}

export function PlayerAvatar({
  avatar,
  size = 44,
  crown = false,
  crownAnimate = false,
  crownDelay = 0,
  className = '',
  ringClassName = 'border-[#F5C542]/55',
}: PlayerAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `av-clip-${uid}`;
  const bgId = `av-bg-${uid}`;
  const goldId = `av-gold-${uid}`;

  const cfg = useMemo(
    () => (typeof avatar === 'string' ? parseAvatar(avatar) : avatar),
    [avatar]
  );
  const skin = AVATAR_SKIN_TONES[cfg.skin] ?? AVATAR_SKIN_TONES[1];
  const crownWidth = Math.round(size * 0.72);
  const crownOffsetTop = -Math.round(size * 0.34);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
    >
      {/* Optional 24K Royal Crown seated directly on top of the avatar's head */}
      {crown && (
        <motion.div
          initial={crownAnimate ? { y: -38, scale: 0.4, opacity: 0, rotate: -14 } : false}
          animate={{ y: 0, scale: 1, opacity: 1, rotate: -4 }}
          transition={
            crownAnimate
              ? { delay: crownDelay, type: 'spring', stiffness: 220, damping: 14 }
              : { duration: 0.2 }
          }
          style={{ width: crownWidth, top: crownOffsetTop }}
          className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_4px_12px_rgba(245,197,66,0.65)]"
        >
          <svg viewBox="0 0 120 56" className="w-full h-auto" aria-hidden="true">
            <defs>
              <linearGradient id={`cr-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF9D6" />
                <stop offset="40%" stopColor="#FCE38A" />
                <stop offset="72%" stopColor="#F5C542" />
                <stop offset="100%" stopColor="#A86E0B" />
              </linearGradient>
            </defs>
            <path
              d="M16 40 L10 16 Q24 28 32 26 Q38 18 42 12 Q50 26 54 24 Q58 14 60 8 Q62 14 66 24 Q70 26 78 12 Q82 18 88 26 Q96 28 110 16 L104 40 Q60 47 16 40 Z"
              fill={`url(#cr-${uid})`}
              stroke="#FFF4C2"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M17 42 Q60 49 103 42 L100 50 Q60 56 20 50 Z"
              fill={`url(#cr-${uid})`}
              stroke="#8E5B08"
              strokeWidth="1"
            />
            <polygon points="60,44 63.5,48 60,52 56.5,48" fill="#E11D74" stroke="#FFF4C2" strokeWidth="0.9" />
            <circle cx="10" cy="14" r="3.2" fill="#FFF8D6" />
            <circle cx="42" cy="10" r="3.6" fill="#FFF8D6" />
            <circle cx="60" cy="6.5" r="4.5" fill="#FFFFFF" />
            <circle cx="78" cy="10" r="3.6" fill="#FFF8D6" />
            <circle cx="110" cy="14" r="3.2" fill="#FFF8D6" />
          </svg>
        </motion.div>
      )}

      {/* Circular Portrait Frame */}
      <div
        className={`h-full w-full overflow-hidden rounded-full border bg-[#120920] shadow-md ${ringClassName}`}
      >
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
          <defs>
            <clipPath id={clipId}>
              <circle cx="60" cy="60" r="60" />
            </clipPath>
            <radialGradient id={bgId} cx="50%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#351C5B" />
              <stop offset="65%" stopColor="#170C2B" />
              <stop offset="100%" stopColor="#0A0514" />
            </radialGradient>
            <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF7CC" />
              <stop offset="35%" stopColor="#FCE38A" />
              <stop offset="70%" stopColor="#F5C542" />
              <stop offset="100%" stopColor="#AD730E" />
            </linearGradient>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            {/* Royal Velvet Background */}
            <rect x="0" y="0" width="120" height="120" fill={`url(#${bgId})`} />

            {/* Back Hair Layer */}
            {renderBackHair(cfg.gender, cfg.hair)}

            {/* Outfit / Shoulders Layer */}
            {renderOutfit(cfg.gender, cfg.outfit, skin.base, goldId)}

            {/* Neck */}
            <rect x="51" y="70" width="18" height="17" rx="6" fill={skin.shade} />

            {/* Ears */}
            <ellipse cx="38" cy="55" rx="4.5" ry="6.2" fill={skin.shade} />
            <ellipse cx="82" cy="55" rx="4.5" ry="6.2" fill={skin.shade} />

            {/* Head */}
            {cfg.gender === 'm' ? (
              <path
                d="M39 48 C39 30, 48 26, 60 26 C72 26, 81 30, 81 48 C81 66, 72 77, 60 77 C48 77, 39 66, 39 48 Z"
                fill={skin.base}
              />
            ) : (
              <path
                d="M40 48 C40 31, 49 27, 60 27 C71 27, 80 31, 80 48 C80 65, 70 76, 60 76 C50 76, 40 65, 40 48 Z"
                fill={skin.base}
              />
            )}

            {/* Fixed Expressive Face (Male vs Female) */}
            {cfg.gender === 'm' ? (
              <g>
                {/* Confident brows */}
                <path d="M46 47 Q51 45 55 47" fill="none" stroke="#1E1514" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M65 47 Q69 45 74 47" fill="none" stroke="#1E1514" strokeWidth="2.4" strokeLinecap="round" />
                {/* Eyes */}
                <circle cx="51" cy="53" r="2.7" fill="#181214" />
                <circle cx="69" cy="53" r="2.7" fill="#181214" />
                <circle cx="52" cy="52" r="0.9" fill="#FFFFFF" />
                <circle cx="70" cy="52" r="0.9" fill="#FFFFFF" />
                {/* Subtle nose */}
                <path d="M60 54 L59 60 L62 60" fill="none" stroke={skin.shade} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                {/* Confident smirk */}
                <path d="M53 66 Q60 70 67.5 65.5" fill="none" stroke="#5E2F26" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                {/* Soft blush */}
                <ellipse cx="47" cy="60" rx="4.5" ry="2.4" fill={skin.blush} opacity="0.34" />
                <ellipse cx="73" cy="60" rx="4.5" ry="2.4" fill={skin.blush} opacity="0.34" />
                {/* Glam arched brows */}
                <path d="M46 47.5 Q51 44.5 56 47" fill="none" stroke="#24161A" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M64 47 Q69 44.5 74 47.5" fill="none" stroke="#24161A" strokeWidth="1.8" strokeLinecap="round" />
                {/* Eyes + lashes */}
                <circle cx="51" cy="53" r="2.7" fill="#181118" />
                <circle cx="69" cy="53" r="2.7" fill="#181118" />
                <circle cx="52" cy="52" r="1" fill="#FFFFFF" />
                <circle cx="70" cy="52" r="1" fill="#FFFFFF" />
                <path d="M47 51.5 L45 49.5 M73 51.5 L75 49.5" stroke="#181118" strokeWidth="1.5" strokeLinecap="round" />
                {/* Delicate nose */}
                <path d="M60 55 L59.5 59.5 L61.5 59.5" fill="none" stroke={skin.shade} strokeWidth="1.4" strokeLinecap="round" />
                {/* Glossy glam lips */}
                <path d="M54 65.5 Q57 63.5 60 65 Q63 63.5 66 65.5 Q60 70.5 54 65.5 Z" fill="#D93B6A" />
                <path d="M57 66.8 Q60 68 63 66.8" fill="none" stroke="#FBCFE8" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
              </g>
            )}

            {/* Front Hair / Cap / Beard */}
            {renderFrontHair(cfg.gender, cfg.hair, skin.shade)}

            {/* Manelized Face Accessories */}
            {renderAccessory(cfg.accessory, cfg.gender)}
          </g>
        </svg>
      </div>
    </div>
  );
}
