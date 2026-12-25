import type { DialogueEmotion, StoryCharacter, TimeOfDay } from '../types/story';
import { getEmotionFxConfig, type ResolvedWeather } from '../utils/cinema';

/**
 * Draws atmospheric 2D depth particles (petals, fireflies, slanted rain, or morning dust motes).
 */
export function drawWeatherParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  weather: ResolvedWeather,
  time: number
): void {
  if (weather === 'clear') return;

  ctx.save();
  if (weather === 'fireflies') {
    const count = 24;
    for (let i = 0; i < count; i++) {
      const seed = i * 37.3;
      const baseX = ((seed * 19.7) % 100) / 100;
      const baseY = 0.14 + (((seed * 13.1) % 68) / 100);
      const x = (baseX * width + Math.sin(time * 0.7 + i * 1.4) * 34 + width) % width;
      const y = baseY * height + Math.cos(time * 0.9 + i * 2.1) * 20;
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.6 + i * 1.9));
      const r = 2 + (i % 3) * 1.2;

      const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
      grad.addColorStop(0, `rgba(255, 241, 148, ${0.85 * pulse})`);
      grad.addColorStop(0.35, `rgba(245, 200, 72, ${0.38 * pulse})`);
      grad.addColorStop(1, 'rgba(245, 200, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'petals') {
    const count = 20;
    const colors = ['#ffd6e0', '#ffe9a8', '#d7f3be', '#ffd0c4'];
    for (let i = 0; i < count; i++) {
      const speed = 28 + (i % 5) * 11;
      const driftX = (i * 89 + time * (16 + (i % 4) * 7) + Math.sin(time * 1.2 + i) * 24) % (width + 60);
      const y = ((i * 73 + time * speed) % (height + 40)) - 20;
      const x = driftX - 30;
      const rot = time * 1.6 + i * 1.3;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(205, 226, 250, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    const count = 64;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const speed = 560 + (i % 5) * 75;
      const x = ((i * 61.7 - time * 95) % (width + 120) + width + 120) % (width + 120) - 60;
      const y = ((i * 97.3 + time * speed) % (height + 90)) - 45;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();

    // Soft cool overcast wash
    ctx.fillStyle = 'rgba(22, 34, 56, 0.14)';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/**
 * Draws subtle cinema color grading & radial vignette to unify 2D characters and 3D stage.
 */
export function drawCinemaColorGrade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeOfDay: TimeOfDay
): void {
  ctx.save();

  // Gentle mood tint
  if (timeOfDay === 'sunset') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, 'rgba(255, 148, 84, 0.11)');
    grad.addColorStop(1, 'rgba(130, 56, 98, 0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (timeOfDay === 'night') {
    ctx.fillStyle = 'rgba(14, 24, 54, 0.16)';
    ctx.fillRect(0, 0, width, height);
  } else if (timeOfDay === 'morning') {
    ctx.fillStyle = 'rgba(255, 232, 184, 0.06)';
    ctx.fillRect(0, 0, width, height);
  }

  // Soft edge vignette framing the stage
  const outerR = Math.hypot(width, height) * 0.58;
  const vignette = ctx.createRadialGradient(
    width / 2,
    height * 0.48,
    Math.min(width, height) * 0.28,
    width / 2,
    height * 0.5,
    outerR
  );
  vignette.addColorStop(0, 'rgba(8, 12, 20, 0)');
  vignette.addColorStop(1, 'rgba(8, 12, 20, 0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

/**
 * Draws subtle comic dust puffs beneath characters who are walking, jumping, or entering frame.
 */
export function drawFootDustPuffs(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  groundY: number,
  scale: number,
  time: number,
  seed: number
): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = ((time * 2.2 + seed + i * 0.33) % 1);
    const px = screenX + (i - 1) * scale * 0.16 - phase * scale * 0.12;
    const py = groundY - phase * scale * 0.12;
    const r = Math.max(3, scale * (0.04 + phase * 0.045));
    ctx.fillStyle = `rgba(244, 239, 224, ${(1 - phase) * 0.52})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws comic emotion cue marks near the speaker's head (!, ?, sparkles, hearts, sweat drop).
 */
export function drawEmotionComicFx(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  headTopY: number,
  scale: number,
  emotion: DialogueEmotion,
  turnLocalTime: number
): void {
  const cfg = getEmotionFxConfig(emotion);
  if (cfg.kind === 'none' || turnLocalTime > 1.8) return;

  const pop = Math.min(1, turnLocalTime / 0.16);
  const fade = turnLocalTime > 1.25 ? Math.max(0, 1 - (turnLocalTime - 1.25) / 0.55) : 1;
  const sideX = anchorX + Math.max(24, scale * 0.34);
  const baseY = headTopY - Math.sin(pop * Math.PI * 0.55) * 14;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(sideX, baseY);
  const s = 0.65 + 0.35 * Math.sin(pop * Math.PI * 0.65);
  ctx.scale(s, s);

  if (cfg.kind === 'burst') {
    // Bold exclamation "!" with comic lines
    ctx.font = '800 28px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1d1b22';
    ctx.strokeText('!', 0, 0);
    ctx.fillStyle = '#fde047';
    ctx.fillText('!', 0, 0);

    ctx.strokeStyle = cfg.color;
    ctx.lineWidth = 2.5;
    for (const ang of [-0.6, 0, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(Math.sin(ang) * 16, -Math.cos(ang) * 16);
      ctx.lineTo(Math.sin(ang) * 25, -Math.cos(ang) * 25);
      ctx.stroke();
    }
  } else if (cfg.kind === 'question') {
    ctx.font = '800 26px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1d1b22';
    ctx.strokeText('?', 0, Math.sin(turnLocalTime * 7) * 2);
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('?', 0, Math.sin(turnLocalTime * 7) * 2);
  } else if (cfg.kind === 'sparkle') {
    for (let i = 0; i < 3; i++) {
      const a = turnLocalTime * 2.5 + i * 2.1;
      const sx = Math.cos(a) * 12;
      const sy = Math.sin(a * 1.4) * 8 - i * 4;
      const sr = i === 0 ? 7 : 4.5;
      ctx.fillStyle = i === 1 ? '#fff7d6' : cfg.color;
      ctx.strokeStyle = '#1d1b22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.35, sy - sr * 0.35);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.35, sy - sr * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (cfg.kind === 'heart') {
    const floatY = -turnLocalTime * 14;
    ctx.translate(0, floatY);
    ctx.fillStyle = cfg.color;
    ctx.strokeStyle = '#1d1b22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-11, 0, -11, -11, 0, -4);
    ctx.bezierCurveTo(11, -11, 11, 0, 0, 7);
    ctx.fill();
    ctx.stroke();
  } else if (cfg.kind === 'sweat') {
    const dropY = turnLocalTime * 10;
    ctx.translate(0, dropY);
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#1d1b22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(8, 2, 0, 9);
    ctx.quadraticCurveTo(-8, 2, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws crisp cinematic bottom subtitles (movie-theater style) cleanly above the dock.
 */
export function drawCinemaSubtitleBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  speakerName: string,
  text: string,
  isExport: boolean
): void {
  if (!text.trim()) return;
  const isCompact = width < 640;
  const bottomOffset = isExport ? Math.round(height * 0.1) : isCompact ? 236 : 178;
  const fontSize = isCompact ? 13 : Math.max(15, Math.min(21, Math.round(height * 0.026)));
  const maxTextW = Math.min(width - 40, isCompact ? width * 0.88 : 720);

  ctx.save();
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW - 28 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineH = fontSize * 1.32;
  const widest = Math.max(
    ctx.measureText(speakerName).width,
    ...lines.map((l) => ctx.measureText(l).width)
  );
  const boxW = Math.min(maxTextW, widest + 34);
  const boxH = lines.length * lineH + fontSize * 0.95 + 14;
  const bx = (width - boxW) / 2;
  const by = height - bottomOffset - boxH;

  // Dark translucent cinema scrim pill/plate
  ctx.fillStyle = 'rgba(8, 12, 20, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 ${Math.max(11, Math.round(fontSize * 0.72))}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(speakerName, width / 2, by + 8 + fontSize * 0.72);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  let ty = by + 12 + fontSize * 0.95 + fontSize * 0.75;
  for (const l of lines) {
    ctx.fillText(l, width / 2, ty);
    ty += lineH;
  }

  ctx.restore();
}

/**
 * Draws the animated Movie Opening Title Card over the sweeping 3D establishing shot.
 */
export function drawMovieIntroTitleCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  subtitle: string,
  progress: number
): void {
  const fadeIn = Math.min(1, progress / 0.22);
  const fadeOut = progress > 0.78 ? Math.max(0, 1 - (progress - 0.78) / 0.22) : 1;
  const alpha = fadeIn * fadeOut;
  const scale = 0.95 + 0.05 * Math.min(1, progress / 0.6);

  ctx.save();
  // Atmospheric top/bottom cinema veil
  const scrim = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.12,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.6
  );
  scrim.addColorStop(0, `rgba(9, 13, 22, ${0.42 * alpha})`);
  scrim.addColorStop(1, `rgba(9, 13, 22, ${0.76 * alpha})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  const isCompact = width < 640;
  ctx.globalAlpha = alpha;
  ctx.translate(width / 2, height * (isCompact ? 0.34 : 0.3));
  ctx.scale(scale, scale);

  const titleSize = isCompact
    ? Math.max(24, Math.min(34, width * 0.072))
    : Math.max(36, Math.min(54, width * 0.042));

  // Wrap title cleanly
  ctx.font = `700 ${titleSize}px "Bricolage Grotesque", sans-serif`;
  const maxW = Math.min(width * 0.86, 920);
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  // Subtle decorative golden line
  ctx.fillStyle = '#f59e0b';
  const barW = Math.min(96, width * 0.22);
  ctx.fillRect(-barW / 2, -(lines.length * titleSize * 0.62) - 22, barW, 3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fffdf7';
  const lh = titleSize * 1.16;
  const startY = -((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    ctx.fillText(l, 0, startY + i * lh);
  });

  if (subtitle) {
    ctx.shadowBlur = 8;
    ctx.font = `500 ${isCompact ? 13 : 16}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.fillText(subtitle, 0, startY + lines.length * lh + 10);
  }

  ctx.restore();
}

/**
 * Draws a sleek animated inter-chapter divider card ("BAB 2 · JUDUL BAB") between chapters.
 */
export function drawChapterTitleCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chapterIndex: number,
  totalChapters: number,
  chapterTitle: string,
  progress: number
): void {
  const fadeIn = Math.min(1, progress / 0.22);
  const fadeOut = progress > 0.78 ? Math.max(0, 1 - (progress - 0.78) / 0.22) : 1;
  const alpha = fadeIn * fadeOut;
  const rise = (1 - Math.min(1, progress / 0.35)) * 18;

  ctx.save();
  // Rich cinema dark gradient veil
  const scrim = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.08,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.62
  );
  scrim.addColorStop(0, `rgba(11, 16, 26, ${0.72 * alpha})`);
  scrim.addColorStop(1, `rgba(6, 9, 15, ${0.9 * alpha})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  const isCompact = width < 640;
  ctx.globalAlpha = alpha;
  ctx.translate(width / 2, height * (isCompact ? 0.44 : 0.45) + rise);

  // Chapter label ("BAB 2 DARI 4")
  const kickerSize = isCompact ? 12 : 14;
  ctx.font = `700 ${kickerSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  const kicker = totalChapters > 1 ? `BAB ${chapterIndex}  ·  DARI ${totalChapters}` : `BAB ${chapterIndex}`;
  ctx.fillText(kicker, 0, -48);

  // Animated golden flourish divider
  const lineW = Math.min(120, width * 0.26) * Math.min(1, progress / 0.45);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.fillRect(-lineW / 2, -26, lineW, 2.5);

  // Chapter title headline (wrapped cleanly)
  const titleSize = isCompact
    ? Math.max(22, Math.min(32, width * 0.068))
    : Math.max(32, Math.min(48, width * 0.038));
  ctx.font = `700 ${titleSize}px "Bricolage Grotesque", sans-serif`;
  const maxW = Math.min(width * 0.82, 760);
  const words = (chapterTitle || `Bab ${chapterIndex}`).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  ctx.fillStyle = '#fffdf7';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 14;
  const lh = titleSize * 1.18;
  lines.forEach((l, i) => {
    ctx.fillText(l, 0, 12 + i * lh);
  });

  ctx.restore();
}

/**
 * Draws the cinematic Ending Credits card ("Tamat" + moral + cast names).
 */
export function drawMovieOutroCredits(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  moral: string,
  characters: StoryCharacter[],
  progress: number
): void {
  const fadeIn = Math.min(1, progress / 0.2);
  const scrollOffset = Math.max(0, (progress - 0.1) * 28);

  ctx.save();
  ctx.fillStyle = `rgba(8, 12, 20, ${0.8 * fadeIn})`;
  ctx.fillRect(0, 0, width, height);

  ctx.globalAlpha = fadeIn;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isCompact = width < 640;
  const cx = width / 2;
  const cy = height * 0.44 - scrollOffset * 0.4;

  // "Tamat" headline
  const headingSize = isCompact ? 34 : 52;
  ctx.font = `700 ${headingSize}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('Tamat', cx, cy - 52);

  // Moral message
  if (moral.trim()) {
    const mSize = isCompact ? 14 : 18;
    ctx.font = `500 ${mSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#f1f5f9';
    const maxW = Math.min(width * 0.82, 580);
    const words = `“${moral.trim()}”`.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => {
      ctx.fillText(l, cx, cy + i * (mSize * 1.4));
    });
  }

  // Cast roll
  const castY = cy + (isCompact ? 68 : 78);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
  ctx.font = `600 ${isCompact ? 11 : 12}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('Pemeran', cx, castY);

  const castLine = characters.map((c) => c.name).join('  ·  ');
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `500 ${isCompact ? 12 : 14}px "Plus Jakarta Sans", sans-serif`;
  const maxCastW = Math.min(width * 0.86, 620);
  const castWords = castLine.split(/\s{2}·\s{2}/);
  const castLines: string[] = [];
  let cl = '';
  for (const name of castWords) {
    const test = cl ? `${cl} · ${name}` : name;
    if (ctx.measureText(test).width > maxCastW && cl) {
      castLines.push(cl);
      cl = name;
    } else {
      cl = test;
    }
  }
  if (cl) castLines.push(cl);
  castLines.forEach((l, i) => {
    ctx.fillText(l, cx, castY + 24 + i * 20);
  });

  ctx.restore();
}
