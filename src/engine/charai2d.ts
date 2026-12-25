import type {
  CharacterAction,
  CharacterArchetype,
  CharacterMood,
  SceneProp,
  StoryCharacter,
} from '../types/story';
import { CHARAI_BY_ARCHETYPE } from '../data/charaiCatalog';

export interface CharAIDrawParams {
  character: StoryCharacter;
  screenX: number;
  groundY: number;
  scale: number; // base px per world meter (~110-190px)
  facing: 1 | -1; // 1 = faces right, -1 = faces left
  time: number;
  action: CharacterAction;
  mood: CharacterMood;
  isSpeaking: boolean;
  audioEnergy: number; // 0..1
  seedOffset: number;
  heldProp?: SceneProp;
  headTiltOffset?: number;
}

const INK = '#1d1b22';

function shadeHex(hex: string, factor: number): string {
  const clean = (hex || '#888888').replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  lw: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function drawCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fill: string,
  lw: number
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = thickness + lw * 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = fill;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  radiusX: number,
  liftRatio: number
): void {
  const sc = Math.max(0.45, 1 - liftRatio * 0.45);
  ctx.save();
  ctx.translate(x, groundY + 2);
  ctx.scale(sc, sc * 0.24);
  const grad = ctx.createRadialGradient(0, 0, radiusX * 0.1, 0, 0, radiusX);
  grad.addColorStop(0, 'rgba(12, 16, 26, 0.52)');
  grad.addColorStop(0.62, 'rgba(12, 16, 26, 0.22)');
  grad.addColorStop(1, 'rgba(12, 16, 26, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radiusX, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHeldProp2D(
  ctx: CanvasRenderingContext2D,
  prop: SceneProp,
  x: number,
  y: number,
  u: number,
  lw: number,
  time: number
): void {
  if (!prop || prop === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;

  switch (prop) {
    case 'lantern': {
      // Handle swinging softly downward from hand
      ctx.rotate(Math.sin(time * 3.1) * 0.08);
      ctx.beginPath();
      ctx.arc(0, u * 0.05, u * 0.06, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(-u * 0.1, u * 0.07, u * 0.2, u * 0.05, 3);
      ctx.fill();
      ctx.stroke();
      // Glow halo
      const glow = ctx.createRadialGradient(0, u * 0.22, u * 0.02, 0, u * 0.22, u * 0.28);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, u * 0.22, u * 0.28, 0, Math.PI * 2);
      ctx.fill();
      // Glass body
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-u * 0.085, u * 0.12, u * 0.17, u * 0.2, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(-u * 0.105, u * 0.31, u * 0.21, u * 0.05, 3);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'book': {
      ctx.rotate(-0.22);
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(-u * 0.05, -u * 0.22, u * 0.28, u * 0.24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-u * 0.02, -u * 0.03, u * 0.23, u * 0.04);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(1.2, lw * 0.75);
      ctx.beginPath();
      ctx.moveTo(u * 0.04, -u * 0.14);
      ctx.lineTo(u * 0.16, -u * 0.14);
      ctx.stroke();
      break;
    }
    case 'flower': {
      ctx.rotate(0.18 + Math.sin(time * 2.5) * 0.05);
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = Math.max(2.2, u * 0.04);
      ctx.beginPath();
      ctx.moveTo(0, u * 0.04);
      ctx.quadraticCurveTo(u * 0.02, -u * 0.14, u * 0.06, -u * 0.28);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      // Leaf
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(u * 0.09, -u * 0.12, u * 0.08, u * 0.04, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Petals
      ctx.fillStyle = '#fb7185';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time * 0.35;
        ctx.beginPath();
        ctx.arc(u * 0.06 + Math.cos(a) * u * 0.09, -u * 0.3 + Math.sin(a) * u * 0.09, u * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(u * 0.06, -u * 0.3, u * 0.058, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'star': {
      ctx.translate(u * 0.05, -u * 0.16 + Math.sin(time * 3.6) * u * 0.03);
      ctx.rotate(Math.sin(time * 2.0) * 0.15);
      const glow = ctx.createRadialGradient(0, 0, u * 0.02, 0, 0, u * 0.28);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, u * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? u * 0.16 : u * 0.072;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'basket': {
      ctx.beginPath();
      ctx.arc(0, u * 0.08, u * 0.14, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(-u * 0.18, u * 0.09);
      ctx.lineTo(u * 0.18, u * 0.09);
      ctx.lineTo(u * 0.13, u * 0.29);
      ctx.lineTo(-u * 0.13, u * 0.29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Little apples peaking out
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-u * 0.06, u * 0.08, u * 0.06, 0, Math.PI * 2);
      ctx.arc(u * 0.06, u * 0.08, u * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.rotate(-0.14);
      ctx.translate(u * 0.04, -u * 0.1);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-u * 0.18, u * 0.08);
      ctx.lineTo(-u * 0.2, -u * 0.1);
      ctx.lineTo(-u * 0.08, -u * 0.01);
      ctx.lineTo(0, -u * 0.16);
      ctx.lineTo(u * 0.08, -u * 0.01);
      ctx.lineTo(u * 0.2, -u * 0.1);
      ctx.lineTo(u * 0.18, u * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0.01 * u, u * 0.036, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'key': {
      ctx.rotate(-0.55);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -u * 0.02, u * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, -u * 0.02, u * 0.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(u * 0.07, -u * 0.045, u * 0.26, u * 0.05, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(u * 0.22, 0, u * 0.04, u * 0.07);
      ctx.strokeRect(u * 0.22, 0, u * 0.04, u * 0.07);
      ctx.fillRect(u * 0.28, 0, u * 0.04, u * 0.09);
      ctx.strokeRect(u * 0.28, 0, u * 0.04, u * 0.09);
      break;
    }
    case 'sword': {
      ctx.rotate(-0.48);
      // Blade
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-u * 0.04, -u * 0.08);
      ctx.lineTo(0, -u * 0.56);
      ctx.lineTo(u * 0.05, -u * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Guard
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-u * 0.13, -u * 0.1, u * 0.26, u * 0.055, 3);
      ctx.fill();
      ctx.stroke();
      // Hilt
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.roundRect(-u * 0.035, -u * 0.045, u * 0.07, u * 0.16, 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'map': {
      ctx.rotate(0.16);
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-u * 0.06, -u * 0.26, u * 0.28, u * 0.28, 4);
      ctx.fill();
      ctx.stroke();
      // Red dashed route + X mark
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.4, lw * 0.8);
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(-u * 0.01, -u * 0.06);
      ctx.quadraticCurveTo(u * 0.08, -u * 0.15, u * 0.15, -u * 0.2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(u * 0.12, -u * 0.23);
      ctx.lineTo(u * 0.18, -u * 0.17);
      ctx.moveTo(u * 0.18, -u * 0.23);
      ctx.lineTo(u * 0.12, -u * 0.17);
      ctx.stroke();
      break;
    }
    case 'cake': {
      ctx.translate(u * 0.06, -u * 0.04);
      // Plate
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, u * 0.06, u * 0.22, u * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sponge + frosting
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.roundRect(-u * 0.16, -u * 0.1, u * 0.32, u * 0.16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.roundRect(-u * 0.165, -u * 0.115, u * 0.33, u * 0.06, 4);
      ctx.fill();
      ctx.stroke();
      // Candle + flame
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(-u * 0.025, -u * 0.24, u * 0.05, u * 0.13);
      ctx.strokeRect(-u * 0.025, -u * 0.24, u * 0.05, u * 0.13);
      ctx.fillStyle = '#facc15';
      const flicker = Math.sin(time * 14) * u * 0.012;
      ctx.beginPath();
      ctx.ellipse(flicker, -u * 0.29, u * 0.032, u * 0.052, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'apple': {
      ctx.translate(u * 0.04, -u * 0.06);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-u * 0.04, 0, u * 0.09, 0, Math.PI * 2);
      ctx.arc(u * 0.04, 0, u * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.arc(-u * 0.07, -u * 0.03, u * 0.026, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = Math.max(2, u * 0.03);
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.07);
      ctx.lineTo(u * 0.02, -u * 0.15);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(u * 0.07, -u * 0.12, u * 0.055, u * 0.028, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

interface PoseKinematics {
  offsetX: number;
  offsetY: number;
  torsoTilt: number;
  headTilt: number;
  squashX: number;
  squashY: number;
  frontLegSwing: number;
  backLegSwing: number;
  frontKneeBend: number;
  backKneeBend: number;
  frontArmAngle: number;
  backArmAngle: number;
  frontElbowBend: number;
  backElbowBend: number;
  blink: number;
  mouthOpen: number;
  scarfWave: number;
  tailWag: number;
}

function evaluatePose(p: CharAIDrawParams): PoseKinematics {
  const t = p.time;
  const phase = t + p.seedOffset;

  const breath = Math.sin(phase * 2.4) * 0.018;
  let offsetX = 0;
  let offsetY = 0;
  let torsoTilt = 0.02;
  let headTilt = Math.sin(phase * 1.1) * 0.035;
  let squashX = 1 - breath * 0.5;
  let squashY = 1 + breath;
  let frontLegSwing = 0.05;
  let backLegSwing = -0.05;
  let frontKneeBend = 0.06;
  let backKneeBend = 0.08;
  let frontArmAngle = 0.14;
  let backArmAngle = -0.14;
  let frontElbowBend = -0.2;
  let backElbowBend = -0.12;

  switch (p.action) {
    case 'walk': {
      const cyc = t * 6.0;
      const s = Math.sin(cyc);
      offsetX = Math.sin(t * 0.9) * 0.14;
      offsetY = Math.abs(Math.cos(cyc)) * 0.055;
      torsoTilt = 0.09;
      frontLegSwing = s * 0.54;
      backLegSwing = -s * 0.54;
      frontKneeBend = Math.max(0.06, -Math.cos(cyc) * 0.48 + 0.24);
      backKneeBend = Math.max(0.06, Math.cos(cyc) * 0.48 + 0.24);
      frontArmAngle = -s * 0.52;
      backArmAngle = s * 0.52;
      frontElbowBend = -0.42;
      backElbowBend = -0.42;
      headTilt = s * 0.05;
      break;
    }
    case 'wave': {
      torsoTilt = -0.02;
      frontArmAngle = 2.08 + Math.sin(t * 8.5) * 0.24;
      frontElbowBend = -0.58 - Math.cos(t * 8.5) * 0.26;
      backArmAngle = 0.14 + Math.sin(t * 2.2) * 0.05;
      backElbowBend = -0.18;
      offsetY = Math.abs(Math.sin(t * 3.0)) * 0.028;
      headTilt = 0.06 + Math.sin(t * 4.4) * 0.035;
      break;
    }
    case 'jump': {
      const cycle = (t * 1.45) % 1;
      const arc = Math.sin(cycle * Math.PI);
      offsetY = Math.pow(arc, 0.85) * 0.4;
      if (cycle < 0.14 || cycle > 0.86) {
        squashX = 1.1;
        squashY = 0.88;
      } else {
        squashX = 0.94;
        squashY = 1.08;
      }
      frontArmAngle = 2.25 * arc + 0.14;
      backArmAngle = 1.85 * arc - 0.12;
      frontElbowBend = -0.35 * arc;
      backElbowBend = -0.25 * arc;
      frontLegSwing = 0.34 * arc;
      backLegSwing = -0.42 * arc;
      frontKneeBend = 0.6 * arc;
      backKneeBend = 0.42 * arc;
      headTilt = -0.08 * arc;
      break;
    }
    case 'talk': {
      const g = Math.sin(t * 5.2);
      frontArmAngle = 0.88 + g * 0.28;
      frontElbowBend = -0.78 - Math.cos(t * 4.2) * 0.24;
      backArmAngle = 0.38 - g * 0.18;
      backElbowBend = -0.55;
      headTilt = Math.sin(t * 3.2) * 0.075;
      torsoTilt = 0.045 + Math.sin(t * 2.6) * 0.025;
      break;
    }
    case 'dance': {
      const beat = Math.sin(t * 6.8);
      offsetY = Math.abs(beat) * 0.11;
      torsoTilt = beat * 0.1;
      frontArmAngle = 1.65 + beat * 0.58;
      backArmAngle = 0.82 - beat * 0.58;
      frontElbowBend = -0.55;
      backElbowBend = -0.48;
      frontLegSwing = beat * 0.26;
      backLegSwing = -beat * 0.26;
      headTilt = -beat * 0.1;
      break;
    }
    case 'nod': {
      headTilt = 0.12 + Math.sin(t * 4.6) * 0.16;
      frontArmAngle = 0.32;
      frontElbowBend = -0.68;
      backArmAngle = -0.08;
      break;
    }
    case 'idle':
    default: {
      torsoTilt = 0.015 + Math.sin(phase * 1.35) * 0.02;
      frontArmAngle = 0.1 + Math.sin(phase * 1.8) * 0.04;
      backArmAngle = -0.08 + Math.sin(phase * 1.65 + 0.8) * 0.04;
      frontElbowBend = -0.22;
      backElbowBend = -0.14;
      break;
    }
  }

  const blinkPhase = (phase * 0.29) % 1;
  const blink = blinkPhase > 0.93 ? Math.sin(((blinkPhase - 0.93) / 0.07) * Math.PI) : 0;

  const syllable =
    p.isSpeaking || p.action === 'talk'
      ? Math.max(0.14, Math.abs(Math.sin(t * 15.0) * Math.cos(t * 6.0)))
      : 0;
  const mouthOpen =
    p.audioEnergy > 0.04
      ? Math.min(1, p.audioEnergy * 2.5)
      : p.isSpeaking
        ? syllable * 0.82
        : p.mood === 'surprised'
          ? 0.62
          : 0;

  return {
    offsetX,
    offsetY,
    torsoTilt,
    headTilt: headTilt + (p.headTiltOffset ?? 0),
    squashX,
    squashY,
    frontLegSwing,
    backLegSwing,
    frontKneeBend,
    backKneeBend,
    frontArmAngle,
    backArmAngle,
    frontElbowBend,
    backElbowBend,
    blink,
    mouthOpen,
    scarfWave: Math.sin(phase * 4.0) * 0.18 + (p.action === 'walk' ? 0.28 : 0),
    tailWag: Math.sin(phase * (p.mood === 'excited' || p.mood === 'happy' ? 8.0 : 3.2)),
  };
}

function drawSideFace(
  ctx: CanvasRenderingContext2D,
  eyeX: number,
  eyeY: number,
  mouthX: number,
  mouthY: number,
  unit: number,
  mood: CharacterMood,
  blink: number,
  mouthOpen: number,
  skinColor: string,
  eyeColor = '#181822'
): void {
  const eyeR = unit * 0.064;

  // Rosy cheek blush
  if (mood !== 'sad') {
    ctx.fillStyle =
      mood === 'excited' || mood === 'happy'
        ? 'rgba(240, 114, 120, 0.45)'
        : 'rgba(240, 114, 120, 0.25)';
    ctx.beginPath();
    ctx.ellipse(eyeX - unit * 0.08, eyeY + unit * 0.082, unit * 0.062, unit * 0.032, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, unit * 0.017);
  ctx.beginPath();
  ctx.ellipse(eyeX, eyeY, eyeR * 0.92, eyeR * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.ellipse(eyeX + eyeR * 0.24, eyeY + eyeR * 0.04, eyeR * 0.56, eyeR * 0.76, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.42, eyeY - eyeR * 0.22, eyeR * 0.24, 0, Math.PI * 2);
  ctx.fill();

  if (blink > 0.05) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, eyeR * 1.08, eyeR * 1.25, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = skinColor;
    ctx.fillRect(eyeX - eyeR * 1.2, eyeY - eyeR * 1.3, eyeR * 2.4, eyeR * 2.6 * blink);
    ctx.restore();
    if (blink > 0.7) {
      ctx.beginPath();
      ctx.moveTo(eyeX - eyeR * 0.9, eyeY + eyeR * 0.14);
      ctx.quadraticCurveTo(eyeX, eyeY + eyeR * 0.34, eyeX + eyeR * 0.88, eyeY + eyeR * 0.12);
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, unit * 0.022);
      ctx.stroke();
    }
  }

  const browY =
    eyeY -
    unit *
      (mood === 'surprised'
        ? 0.155
        : mood === 'curious'
          ? 0.14
          : mood === 'sad'
            ? 0.1
            : 0.122);
  const browAngle =
    mood === 'sad'
      ? -0.34
      : mood === 'proud' || mood === 'excited'
        ? 0.17
        : mood === 'curious'
          ? -0.2
          : 0.05;
  ctx.save();
  ctx.translate(eyeX, browY);
  ctx.rotate(browAngle);
  ctx.beginPath();
  ctx.moveTo(-unit * 0.072, 0);
  ctx.quadraticCurveTo(0, -unit * 0.025, unit * 0.075, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, unit * 0.025);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = Math.max(1.4, unit * 0.02);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  if (mouthOpen > 0.08) {
    const mw = unit * (0.062 + mouthOpen * 0.03);
    const mh = unit * (0.025 + mouthOpen * 0.068);
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY, mw, mh, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7e2a34';
    ctx.fill();
    ctx.stroke();
    if (mouthOpen > 0.35) {
      ctx.fillStyle = '#e56f7a';
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + mh * 0.38, mw * 0.56, mh * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    if (mood === 'sad') {
      ctx.moveTo(mouthX - unit * 0.052, mouthY + unit * 0.015);
      ctx.quadraticCurveTo(mouthX, mouthY - unit * 0.028, mouthX + unit * 0.042, mouthY + unit * 0.02);
    } else if (mood === 'surprised') {
      ctx.ellipse(mouthX, mouthY, unit * 0.035, unit * 0.04, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#7e2a34';
      ctx.fill();
    } else {
      ctx.moveTo(mouthX - unit * 0.062, mouthY - unit * 0.004);
      ctx.quadraticCurveTo(mouthX + unit * 0.01, mouthY + unit * 0.04, mouthX + unit * 0.056, mouthY - unit * 0.012);
    }
    ctx.stroke();
  }
}

/**
 * Pure 2D CharAI articulated side-view human character renderer (all 20 skins).
 * Honors iconic proportions from riponcm/CharAI:
 * - Kids (tess, kai, ren, explorer, knight, scientist): ~3 heads tall
 * - Stout (baker): broad torso & apron
 * - Tall athletic (athlete, titan): 7.6 heads sleek athletic build
 * - Dignified adults (duchess, captain, wizard, doctor, teacher, farmer, artist, pilot, gardener, musician, mannequin)
 */
function drawHumanCharAI(ctx: CanvasRenderingContext2D, p: CharAIDrawParams, k: PoseKinematics): void {
  const arch = p.character.archetype;
  const entry = CHARAI_BY_ARCHETYPE[arch];
  const u = p.scale * 0.88;
  const lw = Math.max(1.7, u * 0.023);

  const skin = p.character.skinTone || entry?.defaultSkin || '#f0c8a4';
  const skinShade = shadeHex(skin, 0.86);
  const hair = p.character.hairColor || entry?.defaultHair || '#3b2b24';
  const tunic = p.character.primaryColor || entry?.defaultPrimary || '#ecc048';
  const tunicDark = shadeHex(tunic, 0.8);
  const accent = p.character.accentColor || entry?.defaultAccent || '#c9433d';

  const isAthletic = arch === 'athlete' || arch === 'titan';
  const isStout = arch === 'baker';
  const isKid = arch === 'tess' || arch === 'kai' || arch === 'ren' || arch === 'explorer' || arch === 'knight' || arch === 'scientist';
  const isLongDress = arch === 'duchess' || arch === 'wizard';

  const torsoWidthFactor = isStout ? 1.32 : isAthletic ? 0.94 : 1.0;
  const legLenFactor = isAthletic ? 1.24 : isKid ? 0.96 : 1.1;
  const headR = u * (isAthletic ? 0.24 : isKid ? 0.34 : 0.285);

  const hipX = 0;
  const hipY = -u * (0.64 * legLenFactor);
  const shoulderY = hipY - u * (isAthletic ? 0.62 : isKid ? 0.5 : 0.56);

  const pantsColor =
    arch === 'tess'
      ? '#3b4a62'
      : arch === 'baker'
        ? '#454854'
        : arch === 'titan'
          ? '#1e2028'
          : arch === 'athlete'
            ? '#293040'
            : arch === 'knight'
              ? '#7d8a99'
              : arch === 'doctor' || arch === 'scientist'
                ? '#364454'
                : arch === 'mannequin'
                  ? '#b8ab96'
                  : '#3d3530';

  const shoeColor =
    arch === 'tess'
      ? accent
      : arch === 'titan' || arch === 'athlete'
        ? '#f2f3f7'
        : arch === 'knight'
          ? '#65707d'
          : arch === 'mannequin'
            ? '#9a8c76'
            : '#4a3228';

  const drawLeg = (swing: number, kneeBend: number, isBack: boolean) => {
    const thighLen = u * 0.32 * legLenFactor;
    const shinLen = u * 0.3 * legLenFactor;
    const kx = hipX + Math.sin(swing) * thighLen;
    const ky = hipY + Math.cos(swing) * thighLen;
    const shinAngle = swing - kneeBend;
    const fx = kx + Math.sin(shinAngle) * shinLen;
    const fy = ky + Math.cos(shinAngle) * shinLen;

    const legFill = isAthletic ? (isBack ? skinShade : skin) : isBack ? shadeHex(pantsColor, 0.78) : pantsColor;
    const thighFill = isAthletic ? (isBack ? shadeHex(pantsColor, 0.78) : pantsColor) : legFill;
    drawCapsuleLimb(ctx, hipX, hipY, kx, ky, u * 0.135 * (isStout ? 1.15 : 1), thighFill, lw);
    drawCapsuleLimb(ctx, kx, ky, fx, fy, u * 0.118 * (isStout ? 1.1 : 1), arch === 'titan' ? '#f4f4f6' : legFill, lw);

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(shinAngle * 0.2);
    strokeRoundRect(
      ctx,
      -u * 0.08,
      -u * 0.02,
      u * 0.23,
      u * 0.11,
      u * 0.052,
      isBack ? shadeHex(shoeColor, 0.8) : shoeColor,
      lw
    );
    if (arch === 'tess' || arch === 'ren' || arch === 'athlete') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-u * 0.065, u * 0.065, u * 0.2, u * 0.024);
    }
    ctx.restore();
  };

  const drawArm = (angle: number, elbowBend: number, isBack: boolean) => {
    const upperLen = u * (isAthletic ? 0.31 : 0.25);
    const foreLen = u * (isAthletic ? 0.28 : 0.23);
    const sx = 0;
    const sy = shoulderY + u * 0.07;
    const ex = sx + Math.sin(angle) * upperLen;
    const ey = sy + Math.cos(angle) * upperLen;
    const fAngle = angle - elbowBend;
    const hx = ex + Math.sin(fAngle) * foreLen;
    const hy = ey + Math.cos(fAngle) * foreLen;

    const sleeveColor = isAthletic ? (isBack ? skinShade : skin) : isBack ? tunicDark : tunic;
    drawCapsuleLimb(ctx, sx, sy, ex, ey, u * (isAthletic ? 0.108 : 0.112), sleeveColor, lw);
    drawCapsuleLimb(ctx, ex, ey, hx, hy, u * 0.095, isBack ? skinShade : skin, lw);
    ctx.fillStyle = isBack ? skinShade : skin;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(hx, hy, u * 0.064, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Captain walking stick on front hand
    if (!isBack && arch === 'captain') {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(-0.18);
      drawCapsuleLimb(ctx, 0, 0, u * 0.06, u * 0.72, u * 0.042, '#5c3c26', lw);
      ctx.restore();
    }
    // Wizard glowing star wand/staff on front hand
    if (!isBack && arch === 'wizard') {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(0.22);
      drawCapsuleLimb(ctx, 0, -u * 0.38, 0, u * 0.68, u * 0.038, '#664329', lw);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -u * 0.42, u * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Scene prop held in front hand when assigned to this character
    if (!isBack && p.heldProp && p.heldProp !== 'none') {
      drawHeldProp2D(ctx, p.heldProp, hx, hy, u, lw, p.time);
    }
  };

  ctx.save();
  ctx.scale(k.squashX, k.squashY);

  // Legs (hidden slightly behind long dress hem if duchess/wizard)
  drawLeg(k.backLegSwing, k.backKneeBend, true);
  if (!isLongDress) drawLeg(k.frontLegSwing, k.frontKneeBend, false);

  // Torso group
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(k.torsoTilt);
  ctx.translate(-hipX, -hipY);

  // Back accessories
  if (arch === 'kai') {
    ctx.save();
    ctx.translate(-u * 0.14, shoulderY + u * 0.06);
    ctx.rotate(-0.62);
    strokeRoundRect(ctx, -u * 0.044, -u * 0.56, u * 0.088, u * 0.72, u * 0.03, '#b8844c', lw);
    strokeRoundRect(ctx, -u * 0.115, u * 0.08, u * 0.23, u * 0.058, u * 0.025, '#6e472b', lw);
    strokeRoundRect(ctx, -u * 0.038, u * 0.14, u * 0.076, u * 0.18, u * 0.025, '#8c5d38', lw);
    ctx.restore();
  } else if (arch === 'explorer') {
    strokeRoundRect(ctx, -u * 0.34, shoulderY + u * 0.06, u * 0.22, u * 0.38, u * 0.06, accent, lw);
  } else if (arch === 'knight') {
    ctx.save();
    ctx.translate(-u * 0.16, shoulderY + u * 0.08);
    ctx.rotate(0.24 + k.scarfWave * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-u * 0.24, u * 0.76);
    ctx.lineTo(u * 0.04, u * 0.68);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (arch === 'musician') {
    ctx.save();
    ctx.translate(-u * 0.18, shoulderY + u * 0.14);
    ctx.rotate(-0.48);
    strokeRoundRect(ctx, -u * 0.032, -u * 0.44, u * 0.064, u * 0.45, u * 0.025, '#6e4328', lw);
    ctx.fillStyle = '#c98842';
    ctx.beginPath();
    ctx.ellipse(0, u * 0.12, u * 0.14, u * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Flowing scarf tail for tess, kai, ren, pilot, artist
  if (arch === 'tess' || arch === 'kai' || arch === 'ren' || arch === 'pilot' || arch === 'artist') {
    ctx.save();
    ctx.translate(-u * 0.14, shoulderY + u * 0.03);
    ctx.rotate(0.45 + k.scarfWave);
    strokeRoundRect(ctx, -u * 0.072, -u * 0.03, u * 0.125, u * 0.42, u * 0.052, accent, lw);
    ctx.restore();
  }

  drawArm(k.backArmAngle, k.backElbowBend, true);

  // Torso / Coat / Dress silhouette
  const tw = u * 0.22 * torsoWidthFactor;
  if (isLongDress) {
    ctx.beginPath();
    ctx.moveTo(-tw * 0.85, shoulderY + u * 0.02);
    ctx.lineTo(tw * 0.88, shoulderY + u * 0.04);
    ctx.lineTo(tw * 1.48, -u * 0.1);
    ctx.quadraticCurveTo(0, -u * 0.04, -tw * 1.42, -u * 0.1);
    ctx.closePath();
    ctx.fillStyle = tunic;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();

    if (arch === 'wizard') {
      // Gold stars on robe
      ctx.fillStyle = accent;
      for (const [sx, sy] of [[0.06, -0.45], [-0.08, -0.28], [0.14, -0.22]]) {
        ctx.beginPath();
        ctx.arc(sx * u, sy * u, u * 0.034, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-tw * 0.9, shoulderY + u * 0.02);
    ctx.quadraticCurveTo(0, shoulderY - u * 0.04, tw * 0.96, shoulderY + u * 0.04);
    ctx.quadraticCurveTo(tw * 1.08, hipY - u * 0.1, tw * 1.18, hipY + u * 0.09);
    ctx.quadraticCurveTo(0, hipY + u * 0.14, -tw * 1.1, hipY + u * 0.08);
    ctx.quadraticCurveTo(-tw * 1.04, hipY - u * 0.12, -tw * 0.9, shoulderY + u * 0.02);
    ctx.closePath();
    ctx.fillStyle = tunic;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Apron / Buttons / Jersey #7 / Stethoscope
  if (arch === 'baker' || arch === 'gardener' || arch === 'artist') {
    strokeRoundRect(ctx, -u * 0.11, shoulderY + u * 0.16, u * 0.34, u * 0.46, u * 0.04, accent, lw);
  } else if (arch === 'captain') {
    ctx.fillStyle = accent;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(u * 0.12, shoulderY + u * (0.16 + i * 0.12), u * 0.032, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arch === 'titan') {
    ctx.fillStyle = accent;
    ctx.font = `700 ${Math.round(u * 0.28)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('7', u * 0.06, shoulderY + u * 0.42);
  } else if (arch === 'doctor') {
    ctx.beginPath();
    ctx.arc(u * 0.05, shoulderY + u * 0.18, u * 0.12, Math.PI * 0.1, Math.PI * 0.9);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2.2, u * 0.032);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  } else if (arch === 'farmer') {
    strokeRoundRect(ctx, -tw * 0.9, shoulderY + u * 0.04, tw * 1.9, u * 0.14, u * 0.04, '#b84f3d', lw);
  } else if (arch === 'mannequin') {
    ctx.strokeStyle = 'rgba(29,27,34,0.35)';
    ctx.lineWidth = Math.max(1.2, lw * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(0, hipY);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  }

  // Waist belt
  if (!isLongDress) {
    strokeRoundRect(ctx, -tw * 1.0, hipY - u * 0.1, tw * 2.08, u * 0.075, u * 0.03, '#4c3529', lw);
  }

  // Scarf collar wrap
  if (arch === 'tess' || arch === 'kai' || arch === 'ren' || arch === 'pilot' || arch === 'artist') {
    strokeRoundRect(ctx, -u * 0.2, shoulderY - u * 0.05, u * 0.42, u * 0.135, u * 0.065, accent, lw);
  }

  // Neck
  strokeRoundRect(ctx, -u * 0.06, shoulderY - u * 0.17, u * 0.12, u * 0.15, u * 0.04, skinShade, lw);

  // HEAD GROUP
  ctx.save();
  ctx.translate(0, shoulderY - headR - u * 0.09);
  ctx.rotate(k.headTilt);

  // Back pigtail for Tess / Bun for Duchess
  if (arch === 'tess') {
    ctx.save();
    ctx.translate(-headR * 0.88, headR * 0.18);
    ctx.rotate(0.28 + k.scarfWave * 0.85);
    ctx.fillStyle = hair;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(-u * 0.05, u * 0.15, u * 0.1, u * 0.21, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, u * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (arch === 'duchess' || arch === 'teacher') {
    ctx.fillStyle = hair;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(-headR * 0.92, -headR * 0.1, headR * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head sphere
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Side nose bump
  ctx.beginPath();
  ctx.moveTo(headR * 0.9, -u * 0.015);
  ctx.quadraticCurveTo(headR * 1.15, u * 0.04, headR * 0.88, u * 0.09);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.stroke();

  // Hair base & iconic hats per CharAI skin
  if (arch === 'tess' || arch === 'ren' || arch === 'teacher' || arch === 'gardener' || arch === 'artist' || arch === 'doctor') {
    ctx.beginPath();
    ctx.arc(-u * 0.01, -u * 0.02, headR * 1.06, Math.PI * 0.84, Math.PI * 2.02);
    ctx.quadraticCurveTo(headR * 0.56, -headR * 0.2, headR * 0.16, -headR * 0.3);
    ctx.quadraticCurveTo(-headR * 0.4, headR * 0.08, -headR * 0.84, headR * 0.44);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'kai' || arch === 'scientist') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.82, headR * 0.36);
    ctx.quadraticCurveTo(-headR * 1.24, -headR * 0.2, -headR * 0.96, -headR * 0.78);
    ctx.lineTo(-headR * 0.55, -headR * 1.05);
    ctx.lineTo(-headR * 0.32, -headR * 0.82);
    ctx.lineTo(-headR * 0.06, -headR * 1.16);
    ctx.lineTo(headR * 0.22, -headR * 0.86);
    ctx.lineTo(headR * 0.64, -headR * 0.98);
    ctx.lineTo(headR * 0.55, -headR * 0.52);
    ctx.lineTo(headR * 0.96, -headR * 0.38);
    ctx.quadraticCurveTo(headR * 0.3, -headR * 0.25, -headR * 0.18, -headR * 0.15);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'titan' || arch === 'athlete') {
    ctx.beginPath();
    ctx.arc(0, -headR * 0.04, headR * 1.03, Math.PI * 0.9, Math.PI * 1.98);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.stroke();
    if (arch === 'titan') {
      // Iconic white basketball headband
      strokeRoundRect(ctx, -headR * 1.02, -headR * 0.44, headR * 2.04, headR * 0.2, u * 0.03, '#f6f6f9', lw);
    }
  } else if (arch === 'mannequin') {
    ctx.strokeStyle = 'rgba(29,27,34,0.35)';
    ctx.lineWidth = Math.max(1, lw * 0.6);
    ctx.beginPath();
    ctx.moveTo(0, -headR * 0.94);
    ctx.lineTo(0, headR * 0.94);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  }

  // Distinct Headwear / Props
  if (arch === 'baker') {
    // Tall white puffy chef/baker hat
    ctx.fillStyle = '#faf8f4';
    ctx.beginPath();
    ctx.arc(-headR * 0.32, -headR * 1.15, headR * 0.48, 0, Math.PI * 2);
    ctx.arc(headR * 0.28, -headR * 1.18, headR * 0.5, 0, Math.PI * 2);
    ctx.arc(0, -headR * 1.48, headR * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    strokeRoundRect(ctx, -headR * 0.85, -headR * 1.18, headR * 1.7, headR * 0.46, u * 0.04, '#faf8f4', lw);
    // Baker mustache
    strokeRoundRect(ctx, headR * 0.28, headR * 0.22, headR * 0.68, headR * 0.2, u * 0.06, hair, lw);
  } else if (arch === 'captain') {
    // Peaked navy sea captain cap + gold emblem + white beard
    strokeRoundRect(ctx, -headR * 0.95, -headR * 1.1, headR * 1.9, headR * 0.48, u * 0.06, '#233b5d', lw);
    strokeRoundRect(ctx, -headR * 0.2, -headR * 0.7, headR * 1.38, headR * 0.16, u * 0.04, '#141e2e', lw);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(headR * 0.35, -headR * 0.88, headR * 0.14, 0, Math.PI * 2);
    ctx.fill();
    // White beard
    ctx.fillStyle = '#f0eee9';
    ctx.beginPath();
    ctx.ellipse(headR * 0.4, headR * 0.72, headR * 0.58, headR * 0.5, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'duchess') {
    // Wide lilac hat
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.76, headR * 1.48, headR * 0.22, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    strokeRoundRect(ctx, -headR * 0.72, -headR * 1.28, headR * 1.44, headR * 0.52, u * 0.1, accent, lw);
  } else if (arch === 'wizard') {
    // Starry cone hat + long silver beard
    ctx.fillStyle = '#f0f1f4';
    ctx.beginPath();
    ctx.moveTo(headR * 0.12, headR * 0.38);
    ctx.lineTo(headR * 0.92, headR * 0.38);
    ctx.lineTo(headR * 0.48, headR * 1.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tunic;
    ctx.beginPath();
    ctx.moveTo(-headR * 1.38, -headR * 0.62);
    ctx.lineTo(headR * 1.32, -headR * 0.62);
    ctx.lineTo(-headR * 0.08, -headR * 2.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'explorer' || arch === 'farmer' || arch === 'gardener') {
    const hatCol = arch === 'farmer' ? '#dfb25b' : arch === 'gardener' ? '#e6c26e' : accent;
    ctx.fillStyle = hatCol;
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.66, headR * 1.45, headR * 0.2, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    strokeRoundRect(ctx, -headR * 0.72, -headR * 1.18, headR * 1.44, headR * 0.52, u * 0.12, hatCol, lw);
  } else if (arch === 'knight') {
    // Helmet visor + red plume
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.15, -headR * 1.28, headR * 0.55, headR * 0.26, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#aeb9c7';
    ctx.beginPath();
    ctx.arc(0, -headR * 0.06, headR * 1.08, Math.PI * 0.9, Math.PI * 2.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'artist') {
    // Red beret tilted
    ctx.save();
    ctx.translate(-headR * 0.12, -headR * 0.88);
    ctx.rotate(-0.18);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(0, 0, headR * 0.96, headR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (arch === 'pilot') {
    // Leather flying cap + brass goggles
    ctx.fillStyle = '#5c3824';
    ctx.beginPath();
    ctx.arc(0, -headR * 0.05, headR * 1.08, Math.PI * 0.82, Math.PI * 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9dd2f0';
    ctx.beginPath();
    ctx.arc(headR * 0.48, -headR * 0.54, headR * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'musician') {
    // Fedora hat
    strokeRoundRect(ctx, -headR * 1.18, -headR * 0.72, headR * 2.36, headR * 0.16, u * 0.04, '#362d30', lw);
    strokeRoundRect(ctx, -headR * 0.76, -headR * 1.24, headR * 1.52, headR * 0.54, u * 0.08, '#362d30', lw);
  } else if (arch === 'ren') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.24);
    ctx.quadraticCurveTo(0, -headR * 0.52, headR * 0.94, -headR * 0.32);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(3, u * 0.052);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  }

  // Ear
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(-headR * 0.16, headR * 0.08, headR * 0.18, headR * 0.24, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Side-view Eye, Brow, Blush & Lip-Sync Mouth
  drawSideFace(
    ctx,
    headR * 0.44,
    -u * 0.01,
    headR * 0.56,
    headR * 0.42,
    u * (isAthletic ? 0.85 : isKid ? 1.0 : 0.92),
    p.mood,
    k.blink,
    k.mouthOpen,
    skin
  );

  // Glasses for Teacher & Scientist
  if (arch === 'teacher' || arch === 'scientist') {
    ctx.strokeStyle = arch === 'scientist' ? accent : '#3b2b24';
    ctx.lineWidth = Math.max(1.8, u * 0.024);
    ctx.beginPath();
    ctx.arc(headR * 0.44, -u * 0.01, headR * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(headR * 0.14, -u * 0.02);
    ctx.lineTo(-headR * 0.2, headR * 0.02);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  }

  ctx.restore(); // end head

  // Front arm
  drawArm(k.frontArmAngle, k.frontElbowBend, false);

  ctx.restore(); // end torso
  ctx.restore(); // end squash
}

/**
 * Pure 2D CharAI articulated side-view animal puppets (all 15 exact repo puppets):
 * dog, cat, tiger, lion, deer, zebra, camel, elephant, bear, lamb, bird, snake, frog, monkey, eagle
 */
function drawAnimalCharAI(ctx: CanvasRenderingContext2D, p: CharAIDrawParams, k: PoseKinematics): void {
  const arch = p.character.archetype;
  const entry = CHARAI_BY_ARCHETYPE[arch];
  const u = p.scale * 0.82;
  const lw = Math.max(1.8, u * 0.025);

  const primary = p.character.primaryColor || entry?.defaultPrimary || '#c68a52';
  const primaryDark = shadeHex(primary, 0.78);
  const cream = shadeHex(primary, 1.24);
  const accent = p.character.accentColor || entry?.defaultAccent || '#c9433d';

  ctx.save();
  ctx.scale(k.squashX, k.squashY);

  // 1. SNAKE (legless undulating CharAI puppet with tongue flick)
  if (arch === 'snake') {
    const segs = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const sx = -u * 0.72 + f * u * 1.18;
      const sy = -u * 0.11 - Math.sin(f * Math.PI * 2 + p.time * 4.5) * u * 0.09 - (i > 7 ? (i - 7) * u * 0.14 : 0);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = u * 0.2 + lw * 2;
    ctx.stroke();
    ctx.strokeStyle = primary;
    ctx.lineWidth = u * 0.2;
    ctx.stroke();

    // Dark saddle pattern along body
    ctx.setLineDash([u * 0.1, u * 0.16]);
    ctx.strokeStyle = accent;
    ctx.lineWidth = u * 0.12;
    ctx.stroke();
    ctx.setLineDash([]);

    // Head
    const hx = u * 0.5;
    const hy = -u * 0.55 + Math.sin(p.time * 3.8) * u * 0.05;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(k.headTilt);
    ctx.fillStyle = primary;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, 0, u * 0.22, u * 0.14, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tongue flick
    if (Math.sin(p.time * 5.2) > 0.35 || p.isSpeaking) {
      ctx.strokeStyle = '#d9454c';
      ctx.lineWidth = Math.max(1.8, u * 0.025);
      ctx.beginPath();
      ctx.moveTo(u * 0.2, u * 0.03);
      ctx.lineTo(u * 0.42, u * 0.04);
      ctx.lineTo(u * 0.48, -u * 0.01);
      ctx.moveTo(u * 0.42, u * 0.04);
      ctx.lineTo(u * 0.48, u * 0.09);
      ctx.stroke();
    }
    drawSideFace(ctx, u * 0.05, -u * 0.04, u * 0.15, u * 0.06, u * 0.72, p.mood, k.blink, 0, primary, '#e6b83c');
    ctx.restore();
    ctx.restore();
    return;
  }

  // 2. BIRDS: songbird & sea eagle
  if (arch === 'bird' || arch === 'eagle') {
    const bodyY = arch === 'eagle' ? -u * 0.78 : -u * 0.58;
    const bScale = arch === 'eagle' ? 1.18 : 0.88;
    ctx.save();
    ctx.scale(bScale, bScale);

    // Tail feathers
    ctx.save();
    ctx.translate(-u * 0.3, bodyY / bScale + u * 0.06);
    ctx.rotate(-0.35 + k.tailWag * 0.16);
    strokeRoundRect(ctx, -u * 0.36, -u * 0.08, u * 0.4, u * 0.16, u * 0.07, primaryDark, lw);
    ctx.restore();

    // Legs
    drawCapsuleLimb(ctx, -u * 0.06, bodyY / bScale + u * 0.22, -u * 0.08 + k.backLegSwing * u * 0.18, -u * 0.03, u * 0.052, '#d99b3c', lw);
    drawCapsuleLimb(ctx, u * 0.08, bodyY / bScale + u * 0.22, u * 0.1 + k.frontLegSwing * u * 0.18, -u * 0.03, u * 0.052, '#e8ae4a', lw);

    // Body
    ctx.beginPath();
    ctx.ellipse(0, bodyY / bScale, u * 0.34, u * 0.26, -0.18, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Orange breast for songbird / dark chest for eagle
    if (arch === 'bird') {
      ctx.beginPath();
      ctx.ellipse(u * 0.13, bodyY / bScale + u * 0.07, u * 0.19, u * 0.17, -0.1, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    }

    // Articulated wing
    ctx.save();
    ctx.translate(-u * 0.02, bodyY / bScale - u * 0.05);
    ctx.rotate(
      p.action === 'jump' || p.action === 'wave' || p.action === 'dance'
        ? -0.9 + Math.sin(p.time * 10.5) * 0.56
        : -0.16 + Math.sin(p.time * 2.4) * 0.08
    );
    ctx.beginPath();
    ctx.ellipse(-u * 0.15, u * 0.07, u * 0.27, u * 0.13, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = primaryDark;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Head
    ctx.save();
    ctx.translate(u * 0.21, bodyY / bScale - u * 0.28);
    ctx.rotate(k.headTilt);
    const hFill = arch === 'eagle' ? accent : primary;
    ctx.beginPath();
    ctx.arc(0, 0, u * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = hFill;
    ctx.fill();
    ctx.stroke();

    // Articulated Beak
    const bOpen = k.mouthOpen * 0.35;
    ctx.fillStyle = '#e8a238';
    ctx.beginPath();
    ctx.moveTo(u * 0.17, -u * 0.03);
    ctx.lineTo(u * (arch === 'eagle' ? 0.42 : 0.34), u * 0.02 - bOpen * u * 0.08);
    ctx.lineTo(u * 0.17, u * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawSideFace(ctx, u * 0.07, -u * 0.03, u * 0.22, u * 0.06, u * 0.85, p.mood, k.blink, 0, hFill);
    ctx.restore();
    ctx.restore();
    ctx.restore();
    return;
  }

  // 3. FROG (pond frog with olive blotches, gold eyes, throat swell)
  if (arch === 'frog') {
    const by = -u * 0.3;
    drawCapsuleLimb(ctx, -u * 0.16, by + u * 0.05, -u * 0.26, -u * 0.04, u * 0.12, primaryDark, lw);
    drawCapsuleLimb(ctx, u * 0.18, by + u * 0.05, u * 0.24, -u * 0.04, u * 0.09, primary, lw);

    ctx.beginPath();
    ctx.ellipse(0, by, u * 0.32, u * 0.23, -0.22, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Swelling croak throat
    const swell = p.isSpeaking || p.action === 'talk' ? 0.08 + Math.abs(Math.sin(p.time * 8)) * 0.09 : 0;
    ctx.fillStyle = '#d9e3a8';
    ctx.beginPath();
    ctx.arc(u * 0.22, by - u * 0.02, u * (0.1 + swell), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Olive blotches
    ctx.fillStyle = shadeHex(primary, 0.72);
    ctx.beginPath();
    ctx.arc(-u * 0.08, by - u * 0.06, u * 0.075, 0, Math.PI * 2);
    ctx.fill();

    // Big gold bulging eye
    drawSideFace(ctx, u * 0.16, by - u * 0.22, u * 0.26, by - u * 0.08, u * 0.96, p.mood, k.blink, k.mouthOpen, primary, accent);
    ctx.restore();
    return;
  }

  // 4. UPRIGHT BEAR & MONKEY
  if (arch === 'bear' || arch === 'monkey') {
    const isBear = arch === 'bear';
    const bodyY = isBear ? -u * 0.72 : -u * 0.56;
    drawCapsuleLimb(ctx, -u * 0.11, bodyY + u * 0.26, -u * 0.12 + k.backLegSwing * u * 0.22, -u * 0.04, u * (isBear ? 0.17 : 0.11), primaryDark, lw);
    drawCapsuleLimb(ctx, u * 0.11, bodyY + u * 0.26, u * 0.12 + k.frontLegSwing * u * 0.22, -u * 0.04, u * (isBear ? 0.17 : 0.11), primary, lw);

    if (arch === 'monkey') {
      ctx.save();
      ctx.translate(-u * 0.22, bodyY + u * 0.12);
      ctx.rotate(-0.4 + k.tailWag * 0.35);
      drawCapsuleLimb(ctx, 0, 0, -u * 0.36, -u * 0.28, u * 0.055, primaryDark, lw);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.ellipse(0, bodyY, u * (isBear ? 0.36 : 0.24), u * (isBear ? 0.42 : 0.3), k.torsoTilt, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(u * 0.1, bodyY + u * 0.05, u * (isBear ? 0.2 : 0.14), u * (isBear ? 0.28 : 0.2), 0, 0, Math.PI * 2);
    ctx.fillStyle = cream;
    ctx.fill();

    // Head
    ctx.save();
    ctx.translate(0, bodyY - u * (isBear ? 0.56 : 0.46));
    ctx.rotate(k.headTilt);

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(-u * 0.16, -u * 0.2, u * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, u * (isBear ? 0.3 : 0.26), 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.stroke();

    // Muzzle
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.ellipse(u * 0.18, u * 0.08, u * 0.14, u * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#241a18';
    ctx.beginPath();
    ctx.arc(u * 0.28, u * 0.03, u * 0.048, 0, Math.PI * 2);
    ctx.fill();

    drawSideFace(ctx, u * 0.12, -u * 0.05, u * 0.2, u * 0.14, u * 0.9, p.mood, k.blink, k.mouthOpen, primary);
    ctx.restore();

    // Front arm
    ctx.save();
    ctx.translate(u * 0.1, bodyY - u * 0.14);
    ctx.rotate(k.frontArmAngle * 0.65);
    drawCapsuleLimb(ctx, 0, 0, 0, u * (isBear ? 0.34 : 0.28), u * (isBear ? 0.13 : 0.088), primary, lw);
    ctx.restore();

    ctx.restore();
    return;
  }

  // 5. ALL FOUR-LEGGED CHARAI PUPPETS:
  // dog, cat, tiger, lion, deer, zebra, camel, elephant, lamb
  const bodyY =
    arch === 'elephant'
      ? -u * 0.72
      : arch === 'camel'
        ? -u * 0.78
        : arch === 'lamb'
          ? -u * 0.42
          : -u * 0.52;
  const bodyW =
    arch === 'elephant'
      ? u * 0.54
      : arch === 'camel'
        ? u * 0.48
        : arch === 'lamb'
          ? u * 0.32
          : arch === 'deer' || arch === 'zebra'
            ? u * 0.42
            : u * 0.44;
  const bodyH =
    arch === 'elephant'
      ? u * 0.36
      : arch === 'lamb'
        ? u * 0.24
        : u * 0.24;

  // Tail
  ctx.save();
  ctx.translate(-bodyW * 0.92, bodyY - u * 0.04);
  ctx.rotate(-0.4 + k.tailWag * 0.3);
  if (arch === 'lion' || arch === 'zebra') {
    drawCapsuleLimb(ctx, 0, 0, -u * 0.34, -u * 0.12, u * 0.046, primary, lw);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-u * 0.36, -u * 0.13, u * 0.082, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (arch === 'lamb') {
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(-u * 0.06, 0, u * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    drawCapsuleLimb(ctx, 0, 0, -u * 0.26, -u * 0.18, u * 0.062, primaryDark, lw);
  }
  ctx.restore();

  // Back legs
  const legThick =
    arch === 'elephant'
      ? u * 0.165
      : arch === 'deer' || arch === 'zebra' || arch === 'camel'
        ? u * 0.075
        : arch === 'lamb'
          ? u * 0.065
          : u * 0.105;
  const legFill = arch === 'lamb' ? '#262328' : primaryDark;
  const frontLegFill = arch === 'lamb' ? '#262328' : primary;
  drawCapsuleLimb(ctx, -bodyW * 0.58, bodyY + bodyH * 0.45, -bodyW * 0.58 + k.backLegSwing * u * 0.25, -u * 0.04, legThick, legFill, lw);
  drawCapsuleLimb(ctx, bodyW * 0.5, bodyY + bodyH * 0.45, bodyW * 0.5 - k.backLegSwing * u * 0.25, -u * 0.04, legThick, legFill, lw);

  // Camel Hump
  if (arch === 'camel') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(-u * 0.04, bodyY - u * 0.22, u * 0.24, u * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Body
  ctx.beginPath();
  ctx.ellipse(0, bodyY, bodyW, bodyH, 0, 0, Math.PI * 2);
  ctx.fillStyle = primary;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Tiger / Zebra stripes or Deer white spots
  if (arch === 'tiger' || arch === 'zebra') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2, u * 0.042);
    for (const sx of [-0.26, -0.1, 0.06, 0.2]) {
      ctx.beginPath();
      ctx.moveTo(sx * u, bodyY - bodyH * 0.88);
      ctx.lineTo((sx - 0.04) * u, bodyY + bodyH * 0.25);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
  } else if (arch === 'deer') {
    ctx.fillStyle = accent;
    for (const [sx, sy] of [[-0.2, -0.06], [-0.04, 0.02], [0.1, -0.08], [-0.12, 0.06]]) {
      ctx.beginPath();
      ctx.arc(sx * u, bodyY + sy * u, u * 0.036, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Front legs
  drawCapsuleLimb(ctx, -bodyW * 0.36, bodyY + bodyH * 0.45, -bodyW * 0.36 - k.frontLegSwing * u * 0.25, -u * 0.04, legThick, frontLegFill, lw);
  drawCapsuleLimb(ctx, bodyW * 0.34, bodyY + bodyH * 0.45, bodyW * 0.34 + k.frontLegSwing * u * 0.25, -u * 0.04, legThick, frontLegFill, lw);

  // Camel arched neck
  if (arch === 'camel') {
    drawCapsuleLimb(ctx, bodyW * 0.56, bodyY - u * 0.06, bodyW * 0.88, bodyY - u * 0.5, u * 0.14, primary, lw);
  }

  // Collar + bell for Lamb, Dog, Cat
  if (arch === 'lamb' || arch === 'dog' || arch === 'cat') {
    strokeRoundRect(ctx, bodyW * 0.4, bodyY - u * 0.2, u * 0.16, u * 0.2, u * 0.07, accent, lw);
    if (arch === 'lamb' || arch === 'cat') {
      ctx.fillStyle = '#e6b852';
      ctx.beginPath();
      ctx.arc(bodyW * 0.58, bodyY + u * 0.03, u * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Head Group
  const headX = arch === 'camel' ? bodyW * 0.94 : bodyW * 0.72;
  const headY =
    arch === 'camel'
      ? bodyY - u * 0.52
      : arch === 'deer' || arch === 'zebra'
        ? bodyY - u * 0.42
        : bodyY - u * 0.24;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(k.headTilt);

  if (arch === 'lion') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-u * 0.04, 0, u * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const hr = arch === 'elephant' ? u * 0.28 : arch === 'lamb' ? u * 0.18 : u * 0.23;
  const headFill = arch === 'lamb' ? '#262328' : primary;
  ctx.beginPath();
  ctx.arc(0, 0, hr, 0, Math.PI * 2);
  ctx.fillStyle = headFill;
  ctx.fill();
  ctx.stroke();

  if (arch === 'elephant') {
    ctx.fillStyle = primaryDark;
    ctx.beginPath();
    ctx.ellipse(-u * 0.17, u * 0.02, u * 0.18, u * 0.25, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Little ivory tusk
    ctx.fillStyle = '#f8f3e6';
    ctx.beginPath();
    ctx.moveTo(hr * 0.55, u * 0.12);
    ctx.quadraticCurveTo(hr * 1.15, u * 0.18, hr * 1.25, u * 0.02);
    ctx.lineTo(hr * 0.72, u * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Swinging trunk
    ctx.save();
    ctx.translate(hr * 0.74, u * 0.03);
    ctx.rotate(-0.16 + Math.sin(p.time * 2.8) * 0.15 + (p.action === 'wave' ? -0.82 : 0));
    strokeRoundRect(ctx, 0, -u * 0.06, u * 0.42, u * 0.13, u * 0.06, primary, lw);
    ctx.restore();
  } else if (arch === 'deer') {
    drawCapsuleLimb(ctx, -u * 0.06, -hr * 0.8, -u * 0.14, -hr * 1.9, u * 0.04, '#5a3b2a', lw);
    drawCapsuleLimb(ctx, -u * 0.1, -hr * 1.38, u * 0.06, -hr * 1.75, u * 0.03, '#5a3b2a', lw);
  } else if (arch === 'dog' || arch === 'lamb') {
    ctx.fillStyle = arch === 'lamb' ? '#262328' : primaryDark;
    ctx.beginPath();
    ctx.ellipse(-u * 0.1, hr * 0.1, u * 0.095, u * 0.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-u * 0.14, -hr * 0.52);
    ctx.lineTo(-u * 0.18, -hr * 1.24);
    ctx.lineTo(u * 0.02, -hr * 0.76);
    ctx.closePath();
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.stroke();
  }

  if (arch !== 'elephant') {
    ctx.fillStyle = arch === 'lamb' ? '#262328' : cream;
    ctx.beginPath();
    ctx.ellipse(hr * 0.7, hr * 0.2, u * 0.13, u * 0.095, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241a18';
    ctx.beginPath();
    ctx.arc(hr * 1.12, hr * 0.12, u * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSideFace(ctx, hr * 0.34, -u * 0.04, hr * 0.64, hr * 0.32, u * 0.88, p.mood, k.blink, k.mouthOpen, headFill);
  ctx.restore();

  if (p.heldProp && p.heldProp !== 'none') {
    drawHeldProp2D(ctx, p.heldProp, u * 0.56, -u * 0.56, u * 0.92, lw, p.time);
  }

  ctx.restore();
}

export function drawCharAICharacter(ctx: CanvasRenderingContext2D, p: CharAIDrawParams): void {
  const k = evaluatePose(p);
  const entry = CHARAI_BY_ARCHETYPE[p.character.archetype];
  const drawX = p.screenX + k.offsetX * p.scale * p.facing;
  const liftPx = k.offsetY * p.scale;

  // Soft perspective-grounded shadow beneath character feet on 3D street/ground
  drawGroundShadow(ctx, drawX, p.groundY, p.scale * 0.32, k.offsetY);

  ctx.save();
  ctx.translate(drawX, p.groundY - liftPx);
  ctx.scale(p.facing, 1);

  if (!entry || entry.category === 'human') {
    drawHumanCharAI(ctx, p, k);
  } else {
    drawAnimalCharAI(ctx, p, k);
  }

  ctx.restore();
}

/**
 * Parses a CharAI `.char` script or skin JSON object pasted from riponcm/CharAI
 */
export function parseCharAIScriptImport(raw: string): {
  characters: Array<{ name: string; archetype: CharacterArchetype; primaryColor?: string; accentColor?: string; hairColor?: string; skinTone?: string }>;
  dialogueLine?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { characters: [] };

  const valid = new Set(Object.keys(CHARAI_BY_ARCHETYPE));

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      return {
        characters: list.map((obj: Record<string, unknown>, idx: number) => {
          const rawArch = String(obj.archetype || obj.skin || obj.base || 'tess').toLowerCase();
          return {
            name: typeof obj.name === 'string' ? obj.name : `Karakter ${idx + 1}`,
            archetype: (valid.has(rawArch) ? rawArch : 'tess') as CharacterArchetype,
            primaryColor: typeof obj.tunic === 'string' ? obj.tunic : typeof obj.primaryColor === 'string' ? obj.primaryColor : undefined,
            accentColor: typeof obj.scarf === 'string' ? obj.scarf : typeof obj.accentColor === 'string' ? obj.accentColor : undefined,
            hairColor: typeof obj.hair === 'string' ? obj.hair : typeof obj.hairColor === 'string' ? obj.hairColor : undefined,
            skinTone: typeof obj.skinTone === 'string' ? obj.skinTone : undefined,
          };
        }),
      };
    } catch {
      return { characters: [] };
    }
  }

  const actorRegex = /(?:actor|puppet)\s+(\w+)\s*=\s*(?:skin\s+)?(\w+)/gi;
  const matches = [...trimmed.matchAll(actorRegex)];
  const sayMatch = trimmed.match(/say\s*\(\s*["']([^"']+)["']|say\s+["']([^"']+)["']/i);

  return {
    characters: matches.map((m) => {
      const rawArch = m[2].toLowerCase();
      return {
        name: m[1],
        archetype: (valid.has(rawArch) ? rawArch : 'tess') as CharacterArchetype,
      };
    }),
    dialogueLine: sayMatch ? sayMatch[1] || sayMatch[2] : undefined,
  };
}
