import type { DailyResultPayload } from '@regele/shared';
import { formatStreakDays } from './dailyStreak.js';

export interface GeneratedShareCard {
  blob: Blob;
  objectUrl: string;
  filename: string;
  text: string;
}

const CARD_W = 1080;
const CARD_H = 1350;

const FONT_DISPLAY = '"Cinzel", Georgia, serif';
const FONT_SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatAvgSeconds(ms: number | null): string {
  if (ms === null) return '—';
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatRoDateUpper(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey.toUpperCase();
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('ro-RO', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(dt)
    .toUpperCase();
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

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  trackingPx: number
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + trackingPx * Math.max(0, chars.length - 1);

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  let cursorX = centerX - totalWidth / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      lines.push(truncateText(ctx, word, maxWidth));
      if (lines.length === maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateText(ctx, rest, maxWidth));
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(truncateText(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

function loadImageWithCors(src: string, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img.naturalWidth > 0 ? img : null);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = src;
  });
}

async function loadCoverArt(coverUrl: string | null): Promise<HTMLImageElement | null> {
  if (!coverUrl) return null;
  const first = await loadImageWithCors(coverUrl);
  if (first) return first;
  // Retry once with cache-busting query param in case browser cached image without CORS
  const sep = coverUrl.includes('?') ? '&' : '?';
  return loadImageWithCors(`${coverUrl}${sep}rmc=1`);
}

function drawRoyalCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 0.72) {
  ctx.save();
  // Exact 5-spire 24K Gold Royal Crown geometry from GoldCrownLogo (viewBox 0 0 260 118)
  ctx.translate(cx - 130 * scale, cy - 58 * scale);
  ctx.scale(scale, scale);

  const goldMain = ctx.createLinearGradient(20, 0, 240, 118);
  goldMain.addColorStop(0, '#FFF9D9');
  goldMain.addColorStop(0.22, '#FCE38A');
  goldMain.addColorStop(0.5, '#F5C542');
  goldMain.addColorStop(0.78, '#CC8E16');
  goldMain.addColorStop(1, '#8E5B08');

  const goldDark = ctx.createLinearGradient(0, 36, 0, 88);
  goldDark.addColorStop(0, '#C98A12');
  goldDark.addColorStop(1, '#5C3804');

  const goldBand = ctx.createLinearGradient(35, 0, 225, 0);
  goldBand.addColorStop(0, '#9A640B');
  goldBand.addColorStop(0.2, '#F5C542');
  goldBand.addColorStop(0.5, '#FFF4C2');
  goldBand.addColorStop(0.8, '#E6AE24');
  goldBand.addColorStop(1, '#8C5907');

  // Back depth layer
  ctx.save();
  ctx.globalAlpha = 0.74;
  ctx.fillStyle = goldDark;
  ctx.fill(
    new Path2D(
      'M44 78 L48 44 Q74 62 100 36 Q130 60 160 36 Q186 62 212 44 L216 78 Q130 88 44 78 Z'
    )
  );
  ctx.restore();

  // Main 5-spire crown body
  ctx.save();
  ctx.shadowColor = 'rgba(245, 197, 66, 0.38)';
  ctx.shadowBlur = 22;
  const bodyPath = new Path2D(
    'M34 80 L22 36 Q42 58 58 56 Q68 42 74 26 Q92 54 106 52 Q120 32 130 16 Q140 32 154 52 Q168 54 186 26 Q192 42 202 56 Q218 58 238 36 L226 80 Q130 92 34 80 Z'
  );
  ctx.fillStyle = goldMain;
  ctx.fill(bodyPath);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255, 244, 194, 0.62)';
  ctx.lineJoin = 'round';
  ctx.stroke(bodyPath);
  ctx.restore();

  // Engraved filigree ridges
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 249, 217, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.stroke(new Path2D('M43 75 Q130 85 217 75'));
  ctx.strokeStyle = 'rgba(255, 248, 214, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke(new Path2D('M130 24 L130 76'));
  ctx.strokeStyle = 'rgba(255, 248, 214, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke(new Path2D('M76 34 L82 76 M184 34 L178 76'));

  // Lower sculpted royal diadem band
  const bandPath = new Path2D('M35 84 Q130 96 225 84 L220 100 Q130 111 40 100 Z');
  ctx.fillStyle = goldBand;
  ctx.fill(bandPath);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 244, 194, 0.52)';
  ctx.stroke(bandPath);

  // Center crimson ruby diamond + side gems
  const rubyPath = new Path2D('M130 89 L137.5 96.5 L130 104.5 L122.5 96.5 Z');
  ctx.fillStyle = '#E11D74';
  ctx.fill(rubyPath);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#FFF4C2';
  ctx.stroke(rubyPath);

  ctx.fillStyle = '#FFF7CC';
  ctx.strokeStyle = '#8E5B08';
  ctx.lineWidth = 1;
  for (const gx of [88, 172]) {
    const gem = new Path2D(`M${gx} 89 L${gx + 5} 94.5 L${gx} 100 L${gx - 5} 94.5 Z`);
    ctx.fill(gem);
    ctx.stroke(gem);
  }

  // 5 spire pearls + grand central finial
  const pearls: [number, number, number][] = [
    [22, 33, 4.8],
    [74, 23, 5.8],
    [186, 23, 5.8],
    [238, 33, 4.8],
    [130, 13, 7.4],
  ];
  for (const [px, py, pr] of pearls) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = goldMain;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#FFF9D9';
    ctx.stroke();
  }

  // Starlight glint on central pearl
  ctx.fillStyle = '#FFFDF0';
  ctx.fill(new Path2D('M130 1 L132 9.8 L141 12 L132 14.2 L130 23 L128 14.2 L119 12 L128 9.8 Z'));

  ctx.restore();
}

function drawFallenCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1.1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.11);
  ctx.scale(scale, scale);

  const leftGrad = ctx.createLinearGradient(-46, -26, 10, 24);
  leftGrad.addColorStop(0, 'rgba(239, 224, 184, 0.92)');
  leftGrad.addColorStop(0.5, 'rgba(182, 147, 74, 0.78)');
  leftGrad.addColorStop(1, 'rgba(94, 70, 31, 0.9)');

  const rightGrad = ctx.createLinearGradient(0, -24, 48, 24);
  rightGrad.addColorStop(0, 'rgba(214, 192, 138, 0.82)');
  rightGrad.addColorStop(0.55, 'rgba(148, 116, 54, 0.72)');
  rightGrad.addColorStop(1, 'rgba(75, 55, 23, 0.88)');

  // Left half
  ctx.beginPath();
  ctx.moveTo(-40, 14);
  ctx.lineTo(-46, -12);
  ctx.lineTo(-22, 0);
  ctx.lineTo(-10, -18);
  ctx.lineTo(-2, -4);
  ctx.lineTo(2, -22);
  ctx.lineTo(6, -9);
  ctx.lineTo(-1, -1);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 16);
  ctx.closePath();
  ctx.fillStyle = leftGrad;
  ctx.fill();

  roundedRectPath(ctx, -38, 19, 39, 7, 3);
  ctx.fillStyle = leftGrad;
  ctx.fill();

  // Right cracked piece
  ctx.save();
  ctx.translate(5, 2);
  ctx.rotate(0.08);
  ctx.beginPath();
  ctx.moveTo(5, -10);
  ctx.lineTo(12, -4);
  ctx.lineTo(20, -18);
  ctx.lineTo(30, 0);
  ctx.lineTo(50, -12);
  ctx.lineTo(44, 14);
  ctx.lineTo(4, 16);
  ctx.lineTo(10, 7);
  ctx.lineTo(3, -1);
  ctx.closePath();
  ctx.fillStyle = rightGrad;
  ctx.fill();

  roundedRectPath(ctx, 4, 19, 38, 7, 3);
  ctx.fillStyle = rightGrad;
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawFlameIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.scale(s, s);

  const flameGrad = ctx.createLinearGradient(0, -12, 0, 12);
  flameGrad.addColorStop(0, '#FFF2B2');
  flameGrad.addColorStop(0.55, '#F5C542');
  flameGrad.addColorStop(1, '#EA580C');

  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.bezierCurveTo(6, -5, 10, 0, 8.5, 6);
  ctx.bezierCurveTo(7.3, 10.2, 3.6, 12, 0, 12);
  ctx.bezierCurveTo(-4.2, 12, -8, 9.5, -8.5, 5);
  ctx.bezierCurveTo(-9, 1.2, -6.2, -1.6, -4.5, -3.5);
  ctx.bezierCurveTo(-4.2, -0.8, -2.5, 0.2, -2, -2.8);
  ctx.bezierCurveTo(-1.4, -6.2, -1.6, -8.8, 0, -11);
  ctx.closePath();
  ctx.fillStyle = flameGrad;
  ctx.fill();

  // Inner bright core
  ctx.beginPath();
  ctx.moveTo(0.2, -1.2);
  ctx.bezierCurveTo(3, 1.5, 4.2, 4.5, 3, 7.6);
  ctx.bezierCurveTo(2.2, 9.4, -2.2, 9.4, -3, 7.2);
  ctx.bezierCurveTo(-3.8, 4.8, -1.8, 1.6, 0.2, -1.2);
  ctx.closePath();
  ctx.fillStyle = '#FFF9DB';
  ctx.fill();

  ctx.restore();
}

function drawGoldVinylFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  const cx = x + size / 2;
  const cy = y + size / 2;

  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.65);
  bg.addColorStop(0, '#2A1846');
  bg.addColorStop(1, '#10081F');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, size, size);

  // Vinyl disc
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.fillStyle = '#0D0718';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.72)';
  ctx.stroke();

  for (const ratio of [0.31, 0.25, 0.19]) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * ratio, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.24)';
    ctx.stroke();
  }

  // Gold center label
  const labelGrad = ctx.createLinearGradient(cx - 40, cy - 40, cx + 40, cy + 40);
  labelGrad.addColorStop(0, '#FFF4C2');
  labelGrad.addColorStop(0.5, '#F5C542');
  labelGrad.addColorStop(1, '#B47812');
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.125, 0, Math.PI * 2);
  ctx.fillStyle = labelGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.025, 0, Math.PI * 2);
  ctx.fillStyle = '#12081F';
  ctx.fill();
}

function drawDivider(ctx: CanvasRenderingContext2D, y: number, halfWidth = 280) {
  const cx = CARD_W / 2;
  const leftGrad = ctx.createLinearGradient(cx - halfWidth, y, cx - 18, y);
  leftGrad.addColorStop(0, 'rgba(245, 197, 66, 0)');
  leftGrad.addColorStop(1, 'rgba(245, 197, 66, 0.5)');

  const rightGrad = ctx.createLinearGradient(cx + 18, y, cx + halfWidth, y);
  rightGrad.addColorStop(0, 'rgba(245, 197, 66, 0.5)');
  rightGrad.addColorStop(1, 'rgba(245, 197, 66, 0)');

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, y);
  ctx.lineTo(cx - 18, y);
  ctx.strokeStyle = leftGrad;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + 18, y);
  ctx.lineTo(cx + halfWidth, y);
  ctx.strokeStyle = rightGrad;
  ctx.stroke();

  // Center diamond
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(252, 227, 138, 0.8)';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.split(',')[1] || '';
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: 'image/png' }));
      } catch (err) {
        reject(err);
      }
    }, 'image/png');
  });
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

  // Ensure Google Fonts (Cinzel + Plus Jakarta Sans) are loaded before painting canvas
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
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
