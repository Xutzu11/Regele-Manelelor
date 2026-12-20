import type { DailyResultPayload } from '@regele/shared';
import { formatStreakDays } from './dailyStreak.js';
import { formatAvgSeconds, formatRoDate, formatSeconds } from './formatters.js';
import {
  CARD_H,
  CARD_W,
  canvasToBlob,
  drawDivider,
  drawFallenCrown,
  drawFlameIcon,
  drawGoldVinylFallback,
  drawRoyalCrown,
  drawTrackedText,
  loadCoverArt,
  roundedRectPath,
  truncateText,
  wrapTextLines,
} from './shareCardCanvas.js';

export interface GeneratedShareCard {
  blob: Blob;
  objectUrl: string;
  filename: string;
  text: string;
}

const FONT_DISPLAY = '"Cinzel", Georgia, serif';
const FONT_SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

function formatRoDateUpper(dateKey: string): string {
  return formatRoDate(dateKey).toUpperCase();
}

export function buildDailyShareText(result: DailyResultPayload, streak: number): string {
  const { attempt, stats, dayNumber } = result;
  const lines = [`REGELE MANELELOR — Maneaua Zilei #${dayNumber}`];

  if (attempt.guessed && attempt.timeMs !== null) {
    const rankPart = attempt.rank ? ` (Locul #${attempt.rank} din ${stats.totalPlayers})` : '';
    lines.push(`Ghicită în ${formatSeconds(attempt.timeMs)}${rankPart}`);
    if (streak >= 2) {
      lines.push(`Serie activă: ${formatStreakDays(streak)} la rând`);
    }
  } else {
    lines.push(`Nu am ghicit-o azi (${stats.guessedCount}/${stats.totalPlayers} au reușit)`);
  }

  lines.push('https://regelemanelelor.ro');
  return lines.join('\n');
}

export interface ShareCardOptions {
  /** Default false (spoiler-free card safe for Stories/WhatsApp); true reveals song title, artist & cover */
  showSong?: boolean;
}

export async function generateDailyShareCard(
  result: DailyResultPayload,
  streak: number,
  options: ShareCardOptions = {}
): Promise<GeneratedShareCard> {
  const showSong = Boolean(options.showSong);

  // Explicitly load Cinzel Black/ExtraBold & Plus Jakarta Sans before painting canvas
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('900 48px "Cinzel"'),
          document.fonts.load('800 32px "Cinzel"'),
          document.fonts.load('700 28px "Plus Jakarta Sans"'),
          document.fonts.ready,
        ]),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    } catch {}
  }

  const coverImg = showSong ? await loadCoverArt(result.song.coverUrl) : null;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponibil');

  const { attempt, song, stats, dayNumber, dateKey } = result;
  const cx = CARD_W / 2;

  // 1. Deep Royal Velvet Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bgGrad.addColorStop(0, '#0B0617');
  bgGrad.addColorStop(0.48, '#160C2B');
  bgGrad.addColorStop(1, '#090512');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Ambient lighting auras
  const topAura = ctx.createRadialGradient(cx, 120, 20, cx, 120, 620);
  topAura.addColorStop(0, 'rgba(245, 197, 66, 0.22)');
  topAura.addColorStop(0.55, 'rgba(201, 138, 18, 0.06)');
  topAura.addColorStop(1, 'rgba(245, 197, 66, 0)');
  ctx.fillStyle = topAura;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const leftAura = ctx.createRadialGradient(140, 1020, 10, 140, 1020, 520);
  leftAura.addColorStop(0, 'rgba(110, 48, 210, 0.18)');
  leftAura.addColorStop(1, 'rgba(110, 48, 210, 0)');
  ctx.fillStyle = leftAura;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const rightAura = ctx.createRadialGradient(940, 1120, 10, 940, 1120, 480);
  rightAura.addColorStop(0, 'rgba(225, 29, 116, 0.12)');
  rightAura.addColorStop(1, 'rgba(225, 29, 116, 0)');
  ctx.fillStyle = rightAura;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Luxury double hairline border frame
  roundedRectPath(ctx, 36, 36, CARD_W - 72, CARD_H - 72, 44);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.34)';
  ctx.stroke();

  roundedRectPath(ctx, 50, 50, CARD_W - 100, CARD_H - 100, 34);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.12)';
  ctx.stroke();

  // 2. Top Brand Header
  drawRoyalCrown(ctx, cx, 114, 0.74);

  const brandGrad = ctx.createLinearGradient(cx - 260, 155, cx + 260, 195);
  brandGrad.addColorStop(0, '#FFF4C2');
  brandGrad.addColorStop(0.38, '#F5C542');
  brandGrad.addColorStop(0.7, '#D49B1A');
  brandGrad.addColorStop(1, '#FCE38A');

  ctx.font = `900 36px ${FONT_DISPLAY}`;
  ctx.fillStyle = brandGrad;
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'REGELE MANELELOR', cx, 184, 5.5);

  // Subtitle pill: MANEAUA ZILEI #N · DATE
  const pillLabel = `MANEAUA ZILEI #${dayNumber}  ·  ${formatRoDateUpper(dateKey)}`;
  ctx.font = `700 20px ${FONT_SANS}`;
  const pillTextW = ctx.measureText(pillLabel).width + pillLabel.length * 1.4;
  const pillW = Math.min(CARD_W - 160, pillTextW + 56);
  const pillH = 44;
  const pillY = 216;

  roundedRectPath(ctx, cx - pillW / 2, pillY, pillW, pillH, 22);
  ctx.fillStyle = 'rgba(245, 197, 66, 0.12)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.42)';
  ctx.stroke();

  ctx.fillStyle = '#FCE38A';
  drawTrackedText(ctx, pillLabel, cx, pillY + pillH / 2 + 1, 1.4);

  // 3. Centerpiece: Full Song Reveal OR Spoiler-Free 24K Gold Vinyl Disc
  const coverSize = 316;
  const coverX = cx - coverSize / 2;
  const coverY = 294;

  // Golden glow behind album cover / vinyl
  const coverGlow = ctx.createRadialGradient(
    cx,
    coverY + coverSize / 2,
    coverSize * 0.2,
    cx,
    coverY + coverSize / 2,
    coverSize * 0.78
  );
  coverGlow.addColorStop(0, 'rgba(245, 197, 66, 0.28)');
  coverGlow.addColorStop(1, 'rgba(245, 197, 66, 0)');
  ctx.fillStyle = coverGlow;
  ctx.fillRect(coverX - 90, coverY - 90, coverSize + 180, coverSize + 180);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  roundedRectPath(ctx, coverX, coverY, coverSize, coverSize, showSong ? 36 : coverSize / 2);
  ctx.fillStyle = '#120822';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundedRectPath(ctx, coverX, coverY, coverSize, coverSize, showSong ? 36 : coverSize / 2);
  ctx.clip();
  if (showSong && coverImg) {
    const scale = Math.max(coverSize / coverImg.naturalWidth, coverSize / coverImg.naturalHeight);
    const drawW = coverImg.naturalWidth * scale;
    const drawH = coverImg.naturalHeight * scale;
    ctx.drawImage(
      coverImg,
      coverX + (coverSize - drawW) / 2,
      coverY + (coverSize - drawH) / 2,
      drawW,
      drawH
    );
  } else {
    drawGoldVinylFallback(ctx, coverX, coverY, coverSize);
  }
  ctx.restore();

  // Metallic border around album cover / vinyl
  const coverBorderGrad = ctx.createLinearGradient(
    coverX,
    coverY,
    coverX + coverSize,
    coverY + coverSize
  );
  coverBorderGrad.addColorStop(0, 'rgba(255, 244, 194, 0.85)');
  coverBorderGrad.addColorStop(0.5, 'rgba(245, 197, 66, 0.55)');
  coverBorderGrad.addColorStop(1, 'rgba(201, 138, 18, 0.7)');
  roundedRectPath(ctx, coverX, coverY, coverSize, coverSize, showSong ? 36 : coverSize / 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = coverBorderGrad;
  ctx.stroke();

  const maxTextW = CARD_W - 180;
  let textCursorY = coverY + coverSize + 52;
  let artistY: number;

  if (showSong) {
    // Full Song Title (up to 2 crisp centered lines)
    const titleFontSize = song.title.length > 32 ? 38 : 44;
    ctx.font = `800 ${titleFontSize}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FBF7EE';
    const titleLines = wrapTextLines(ctx, song.title, maxTextW, 2);

    for (let i = 0; i < titleLines.length; i++) {
      ctx.fillText(titleLines[i], cx, textCursorY);
      if (i < titleLines.length - 1) textCursorY += titleFontSize + 10;
    }

    // Artist (+ Release Year)
    const artistLine = song.releaseYear
      ? `${song.artistDisplay}  ·  ${song.releaseYear}`
      : song.artistDisplay;
    ctx.font = `700 27px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(252, 227, 138, 0.9)';
    artistY = textCursorY + 46;
    ctx.fillText(truncateText(ctx, artistLine, maxTextW), cx, artistY);
  } else {
    // Spoiler-Free Mystery Showcase
    ctx.font = `800 38px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FBF7EE';
    drawTrackedText(ctx, `PIESA ZILEI #${dayNumber}`, cx, textCursorY, 3.2);

    const teaser = attempt.guessed
      ? 'POȚI SĂ O GHICEȘTI MAI REPEDE?'
      : 'TU O RECUNOȘTI DIN PRIMELE SECUNDE?';
    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(252, 227, 138, 0.85)';
    artistY = textCursorY + 46;
    drawTrackedText(ctx, teaser, cx, artistY, 1.8);
  }

  // Decorative Gold Divider
  const dividerY = artistY + 52;
  drawDivider(ctx, dividerY, 270);

  // 4. Hero Result Area (Centered dynamically between dividerY and statsY)
  const statsY = 1106;
  const heroCenterY = (dividerY + statsY) / 2;

  if (attempt.guessed && attempt.timeMs !== null) {
    // Eyebrow
    ctx.font = `700 20px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(230, 213, 169, 0.65)';
    drawTrackedText(ctx, 'GHICITĂ ÎN', cx, heroCenterY - 82, 4.5);

    // Giant 24K Gold Time
    const timeStr = formatSeconds(attempt.timeMs);
    const timeGrad = ctx.createLinearGradient(cx - 210, heroCenterY - 56, cx + 210, heroCenterY + 56);
    timeGrad.addColorStop(0, '#FFF6CE');
    timeGrad.addColorStop(0.35, '#F5C542');
    timeGrad.addColorStop(0.68, '#D49B1A');
    timeGrad.addColorStop(1, '#FCE38A');

    ctx.save();
    ctx.font = `900 116px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(245, 197, 66, 0.34)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = timeGrad;
    ctx.fillText(timeStr, cx, heroCenterY + 4);
    ctx.restore();

    // Player + Rank pill & optional Streak pill
    const playerLabel = attempt.rank
      ? `${attempt.playerName}  ·  Locul #${attempt.rank}`
      : attempt.playerName;
    const streakLabel = streak >= 1 ? `${formatStreakDays(streak)} la rând` : null;

    ctx.font = `700 23px ${FONT_SANS}`;
    const pText = truncateText(ctx, playerLabel, streakLabel ? 460 : 720);
    const pWidth = ctx.measureText(pText).width + 46;
    const sWidth = streakLabel ? ctx.measureText(streakLabel).width + 72 : 0;
    const pillsGap = streakLabel ? 16 : 0;
    const totalPillsW = pWidth + sWidth + pillsGap;
    const pillRowY = heroCenterY + 76;
    const badgeH = 48;

    let startX = cx - totalPillsW / 2;

    // Player + Rank pill
    roundedRectPath(ctx, startX, pillRowY, pWidth, badgeH, 24);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.34)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FBF7EE';
    ctx.fillText(pText, startX + pWidth / 2, pillRowY + badgeH / 2 + 1);
    startX += pWidth + pillsGap;

    // Streak pill
    if (streakLabel) {
      roundedRectPath(ctx, startX, pillRowY, sWidth, badgeH, 24);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
      ctx.stroke();

      drawFlameIcon(ctx, startX + 29, pillRowY + badgeH / 2 - 1, 24);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FCE38A';
      ctx.fillText(streakLabel, startX + 49, pillRowY + badgeH / 2 + 1);
    }
  } else {
    drawFallenCrown(ctx, cx, heroCenterY - 58, 1.25);

    ctx.font = `900 42px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#E6D5A9';
    drawTrackedText(ctx, 'NU AM GHICIT-O AZI', cx, heroCenterY + 22, 3.5);

    ctx.font = `700 23px ${FONT_SANS}`;
    const pText = truncateText(ctx, attempt.playerName, 640);
    const pWidth = ctx.measureText(pText).width + 48;
    const pillRowY = heroCenterY + 62;
    roundedRectPath(ctx, cx - pWidth / 2, pillRowY, pWidth, 46, 23);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E6D5A9';
    ctx.fillText(pText, cx, pillRowY + 24);
  }

  // 5. Global Daily Stats Strip (2 sleek dark-velvet glass cards)
  const statCardW = 432;
  const statCardH = 104;
  const statGap = 28;
  const statLeftX = cx - statGap / 2 - statCardW;
  const statRightX = cx + statGap / 2;

  const drawStatBox = (x: number, label: string, mainVal: string, subVal?: string, goldVal = false) => {
    roundedRectPath(ctx, x, statsY, statCardW, statCardH, 26);
    const cardBg = ctx.createLinearGradient(x, statsY, x + statCardW, statsY + statCardH);
    cardBg.addColorStop(0, 'rgba(30, 18, 52, 0.82)');
    cardBg.addColorStop(1, 'rgba(15, 9, 28, 0.88)');
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.24)';
    ctx.stroke();

    const boxCx = x + statCardW / 2;
    ctx.font = `700 18px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(230, 213, 169, 0.62)';
    drawTrackedText(ctx, label, boxCx, statsY + 32, 2.4);

    ctx.font = `800 36px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    if (subVal) {
      const mainW = ctx.measureText(mainVal).width;
      ctx.font = `700 24px ${FONT_SANS}`;
      const subW = ctx.measureText(subVal).width;
      const start = boxCx - (mainW + subW) / 2;

      ctx.textAlign = 'left';
      ctx.font = `800 36px ${FONT_SANS}`;
      ctx.fillStyle = goldVal ? '#FCE38A' : '#FBF7EE';
      ctx.fillText(mainVal, start, statsY + 72);

      ctx.font = `700 24px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(200, 185, 152, 0.65)';
      ctx.fillText(subVal, start + mainW, statsY + 75);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = goldVal ? '#FCE38A' : '#FBF7EE';
      ctx.fillText(mainVal, boxCx, statsY + 72);
    }
  };

  drawStatBox(statLeftX, 'AU GHICIT AZI', String(stats.guessedCount), `/${stats.totalPlayers}`);
  drawStatBox(statRightX, 'TIMP MEDIU', formatAvgSeconds(stats.avgTimeMs), undefined, true);

  // 6. Clean Luxury Footer
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(230, 213, 169, 0.68)';
  drawTrackedText(ctx, 'REGELEMANELELOR.RO', cx, 1266, 4.2);

  const blob = await canvasToBlob(canvas);
  const objectUrl = URL.createObjectURL(blob);

  return {
    blob,
    objectUrl,
    filename: `maneaua-zilei-${dayNumber}.png`,
    text: buildDailyShareText(result, streak),
  };
}
