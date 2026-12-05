import { ChandoCommand } from '../types/chando';
import { calculateLevelProgress } from './gamification';

export interface ShareCardOptions {
  command: ChandoCommand;
  ownerDisplayName: string;
  profileExp: number;
}

function loadDrawableImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load proof image for share card.'));
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generates a sleek 1080x1920 (9:16 IG Story / TikTok ready) vertical PNG Share Card
 * on HTML5 Canvas displaying:
 * - Visitor's command text at the top
 * - Owner's photo proof centered in an editorial frame
 * - Footer: "Command me on Chando • @username"
 */
export async function generateShareCardDataUrl(options: ShareCardOptions): Promise<string> {
  const { command, ownerDisplayName, profileExp } = options;
  const W = 1080;
  const H = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // 1. Pure black high-contrast canvas with subtle editorial radial vignette
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const subtleGlow = ctx.createRadialGradient(W * 0.5, H * 0.14, 40, W * 0.5, H * 0.14, 720);
  subtleGlow.addColorStop(0, 'rgba(212, 255, 42, 0.08)');
  subtleGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = subtleGlow;
  ctx.fillRect(0, 0, W, H);

  // Outer fine frame border
  ctx.strokeStyle = '#2F3336';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 44);
  ctx.stroke();

  // 2. Top Brand Row
  ctx.fillStyle = '#D4FF2A';
  ctx.font = '800 44px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('Chando', 96, 102);

  const progress = calculateLevelProgress(profileExp);
  ctx.fillStyle = '#71767B';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  const rankMeta = `Lv.${progress.level} ${progress.rank.name}`;
  const rankWidth = ctx.measureText(rankMeta).width;
  ctx.fillText(rankMeta, W - 96 - rankWidth, 114);

  // Hairline rule under header
  ctx.strokeStyle = '#2F3336';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, 184);
  ctx.lineTo(W - 96, 184);
  ctx.stroke();

  // 3. Visitor Command Block (Top)
  ctx.fillStyle = '#71767B';
  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`@${command.commanderUsername} commanded`, 96, 232);

  ctx.fillStyle = '#E7E9EA';
  ctx.font = '700 54px "Bricolage Grotesque", system-ui, sans-serif';
  const lines = wrapTextLines(ctx, `“${command.text}”`, W - 192, 4);
  let textY = 294;
  for (const line of lines) {
    ctx.fillText(line, 96, textY);
    textY += 70;
  }

  // 4. Center Proof Photo Frame
  const frameX = 96;
  const frameY = Math.max(570, textY + 46);
  const frameW = W - 192;
  const frameH = 920;

  ctx.save();
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 32);
  ctx.fillStyle = '#0D0F12';
  ctx.fill();
  ctx.clip();

  try {
    const img = await loadDrawableImage(command.proofImageUrl);
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const frameRatio = frameW / frameH;

    let drawW = frameW;
    let drawH = frameH;
    let offsetX = frameX;
    let offsetY = frameY;

    if (imgRatio > frameRatio) {
      drawH = frameH;
      drawW = frameH * imgRatio;
      offsetX = frameX - (drawW - frameW) / 2;
    } else {
      drawW = frameW;
      drawH = frameW / imgRatio;
      offsetY = frameY - (drawH - frameH) / 2;
    }

    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  } catch {
    ctx.fillStyle = '#16181C';
    ctx.fillRect(frameX, frameY, frameW, frameH);
    ctx.fillStyle = '#71767B';
    ctx.font = '600 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Proof Uploaded', frameX + 60, frameY + frameH / 2);
  }

  // Subtle bottom gradient scrim on photo for proof meta
  const scrim = ctx.createLinearGradient(0, frameY + frameH - 180, 0, frameY + frameH);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(0,0,0,0.78)');
  ctx.fillStyle = scrim;
  ctx.fillRect(frameX, frameY + frameH - 180, frameW, 180);

  ctx.fillStyle = '#E7E9EA';
  ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Proof by ${ownerDisplayName}`, frameX + 36, frameY + frameH - 72);

  ctx.fillStyle = '#D4FF2A';
  ctx.font = '600 30px "JetBrains Mono", monospace';
  const likesLabel = `${command.likesCount} likes`;
  const likesWidth = ctx.measureText(likesLabel).width;
  ctx.fillText(likesLabel, frameX + frameW - 36 - likesWidth, frameY + frameH - 70);
  ctx.restore();

  // Crisp stroke around proof frame
  ctx.strokeStyle = '#2F3336';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 32);
  ctx.stroke();

  // 5. Viral Footer Banner
  const footerY = 1690;
  ctx.strokeStyle = '#2F3336';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, footerY - 36);
  ctx.lineTo(W - 96, footerY - 36);
  ctx.stroke();

  ctx.fillStyle = '#71767B';
  ctx.font = '500 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const subCta = 'No text updates. Proof only.';
  ctx.fillText(subCta, (W - ctx.measureText(subCta).width) / 2, footerY);

  const footerText = `Command me on Chando • @${command.ownerUsername}`;
  ctx.fillStyle = '#D4FF2A';
  ctx.font = '700 42px "Bricolage Grotesque", system-ui, sans-serif';
  const footerW = ctx.measureText(footerText).width;
  ctx.fillText(footerText, (W - footerW) / 2, footerY + 52);

  return canvas.toDataURL('image/png', 1.0);
}
