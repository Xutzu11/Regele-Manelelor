export const CARD_W = 1080;
export const CARD_H = 1350;

export function roundedRectPath(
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

export function drawTrackedText(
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

export function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

export function wrapTextLines(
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

export async function loadCoverArt(coverUrl: string | null): Promise<HTMLImageElement | null> {
  if (!coverUrl) return null;
  const first = await loadImageWithCors(coverUrl);
  if (first) return first;
  const sep = coverUrl.includes('?') ? '&' : '?';
  return loadImageWithCors(`${coverUrl}${sep}rmc=1`);
}

export function drawRoyalCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 0.72) {
  ctx.save();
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

  ctx.save();
  ctx.globalAlpha = 0.74;
  ctx.fillStyle = goldDark;
  ctx.fill(
    new Path2D(
      'M44 78 L48 44 Q74 62 100 36 Q130 60 160 36 Q186 62 212 44 L216 78 Q130 88 44 78 Z'
    )
  );
  ctx.restore();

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

  const bandPath = new Path2D('M35 84 Q130 96 225 84 L220 100 Q130 111 40 100 Z');
  ctx.fillStyle = goldBand;
  ctx.fill(bandPath);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 244, 194, 0.52)';
  ctx.stroke(bandPath);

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

  ctx.fillStyle = '#FFFDF0';
  ctx.fill(new Path2D('M130 1 L132 9.8 L141 12 L132 14.2 L130 23 L128 14.2 L119 12 L128 9.8 Z'));
  ctx.restore();
}

export function drawFallenCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1.1) {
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

export function drawFlameIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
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

export function drawGoldVinylFallback(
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

export function drawDivider(ctx: CanvasRenderingContext2D, y: number, halfWidth = 280) {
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

  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(252, 227, 138, 0.8)';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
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
