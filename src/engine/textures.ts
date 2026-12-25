import * as THREE from 'three';
import type { EnvironmentTheme, TimeOfDay } from '../types/story';

export interface ProceduralTextureSet {
  feltBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  chalkboard: THREE.CanvasTexture;
  groundTextures: Record<EnvironmentTheme, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function createFeltBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Fine wool/storybook plush weave noise
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 256) * 29) % 256;
    const v = 108 + ((i * 31) % 42);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#6c4932';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 3) {
    const shade = Math.sin(x * 0.14) * 14 + Math.cos(x * 0.37) * 8;
    const r = Math.min(255, Math.max(0, 106 + shade));
    const g = Math.min(255, Math.max(0, 72 + shade * 0.7));
    const b = Math.min(255, Math.max(0, 48 + shade * 0.5));
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    ctx.fillRect(x, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 14, 22, 0.56)');
  grad.addColorStop(0.55, 'rgba(10, 14, 22, 0.22)');
  grad.addColorStop(1, 'rgba(10, 14, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundTexture(theme: EnvironmentTheme, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const palettes: Record<EnvironmentTheme, { base: string; patch1: string; patch2: string; path: string }> = {
    forest: { base: '#3d6b47', patch1: '#2f573a', patch2: '#4e7f54', path: '#8b6f52' },
    meadow: { base: '#5d9352', patch1: '#4c8044', patch2: '#76ab5e', path: '#b69772' },
    village: { base: '#5f8650', patch1: '#4f7343', patch2: '#789861', path: '#b89f82' },
    night_sky: { base: '#25394d', patch1: '#1d2d3e', patch2: '#314b63', path: '#4a5d73' },
    beach: { base: '#d9be8d', patch1: '#cbb07d', patch2: '#e4cca0', path: '#c7a471' },
    house: { base: '#9e7048', patch1: '#8b603b', patch2: '#b07f55', path: '#7a5233' },
    castle: { base: '#7d7a82', patch1: '#6c6973', patch2: '#928e99', path: '#a89f8f' },
    classroom: { base: '#c49d72', patch1: '#b58d63', patch2: '#d2ad82', path: '#9e7b54' },
    market: { base: '#b99672', patch1: '#a6825e', patch2: '#c9a682', path: '#9b7b5b' },
    cave: { base: '#353e4a', patch1: '#28303b', patch2: '#42505f', path: '#495b6e' },
  };
  const pal = palettes[theme];
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 512, 512);

  if (theme === 'house' || theme === 'classroom') {
    // Warm wooden plank flooring
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? pal.base : pal.patch2;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y, 512, 30);
      ctx.fillStyle = pal.patch1;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, y + 30, 512, 2);
      const offset = ((y / 32) % 2) * 64;
      for (let x = offset; x < 512; x += 128) {
        ctx.fillRect(x, y, 2, 32);
      }
    }
    ctx.globalAlpha = 1;
  } else if (theme === 'castle' || theme === 'market') {
    // Checkered stone marble (castle) or warm terracotta cobble grid (market)
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = alt ? pal.patch2 : pal.patch1;
        ctx.globalAlpha = theme === 'castle' ? 0.55 : 0.4;
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    ctx.globalAlpha = 1;
  } else {
    // Soft painterly storybook patches
    for (let i = 0; i < 420; i++) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      const r = 10 + (i % 24);
      ctx.fillStyle = i % 2 === 0 ? pal.patch1 : pal.patch2;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.65, (i % 6) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle curved dirt/sand path near center
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = pal.path;
    ctx.lineWidth = 54;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.quadraticCurveTo(256, 230, 512, 310);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createChalkboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#234a39';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle dusty chalk smudges
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 71) % 512, (i * 43) % 256, 56, 22, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(248, 250, 240, 0.78)';
  ctx.fillStyle = 'rgba(248, 250, 240, 0.88)';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('A B C  1 2 3', 42, 74);

  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.fillText('2 + 3 = 5', 46, 134);

  ctx.fillStyle = 'rgba(248, 250, 240, 0.78)';
  ctx.font = 'italic 22px sans-serif';
  ctx.fillText('Cerita Hari Ini ★', 46, 188);

  // Little chalk sun & flower doodle on right side
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.82)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(412, 76, 24, 0, Math.PI * 2);
  ctx.stroke();
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(412 + Math.cos(rad) * 30, 76 + Math.sin(rad) * 30);
    ctx.lineTo(412 + Math.cos(rad) * 40, 76 + Math.sin(rad) * 40);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.78)';
  ctx.beginPath();
  ctx.moveTo(390, 200);
  ctx.lineTo(390, 152);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(251, 207, 232, 0.85)';
  ctx.beginPath();
  ctx.arc(390, 146, 11, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSkyGradientTexture(timeOfDay: TimeOfDay, theme: EnvironmentTheme): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (theme === 'cave') {
    grad.addColorStop(0, '#0d1422');
    grad.addColorStop(0.55, '#19263a');
    grad.addColorStop(1, '#223347');
  } else if (theme === 'house') {
    grad.addColorStop(0, '#5a3f2f');
    grad.addColorStop(0.6, '#87634b');
    grad.addColorStop(1, '#b89474');
  } else if (theme === 'classroom') {
    grad.addColorStop(0, '#d8d1be');
    grad.addColorStop(0.65, '#ece6d8');
    grad.addColorStop(1, '#d8ccb2');
  } else if (theme === 'castle') {
    grad.addColorStop(0, timeOfDay === 'night' ? '#131d36' : '#314468');
    grad.addColorStop(0.55, timeOfDay === 'night' ? '#243354' : '#586d94');
    grad.addColorStop(1, timeOfDay === 'sunset' ? '#c28c6e' : '#7b879e');
  } else if (timeOfDay === 'night' || theme === 'night_sky') {
    grad.addColorStop(0, '#0a1224');
    grad.addColorStop(0.52, '#162847');
    grad.addColorStop(0.84, '#243e61');
    grad.addColorStop(1, '#1d3048');
  } else if (timeOfDay === 'sunset') {
    grad.addColorStop(0, '#2a3d66');
    grad.addColorStop(0.4, '#8d5b73');
    grad.addColorStop(0.72, '#e38c67');
    grad.addColorStop(1, '#f4c78e');
  } else if (timeOfDay === 'morning') {
    grad.addColorStop(0, '#5a99d6');
    grad.addColorStop(0.55, '#9bc9ec');
    grad.addColorStop(0.85, '#dceef9');
    grad.addColorStop(1, '#f8e6cb');
  } else {
    // afternoon
    grad.addColorStop(0, '#3f86cc');
    grad.addColorStop(0.55, '#7dbbe8');
    grad.addColorStop(0.88, '#c8e6f7');
    grad.addColorStop(1, '#e7f2f8');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft storybook clouds for daytime outdoor or stars for night
  if (theme === 'house' || theme === 'classroom' || theme === 'cave') {
    // Clean interior/cavern backdrop without outdoor clouds
  } else if (timeOfDay === 'night' || theme === 'night_sky') {
    for (let i = 0; i < 120; i++) {
      const sx = (i * 89 + 17) % 512;
      const sy = (i * 53 + 11) % 310;
      const sr = i % 5 === 0 ? 1.9 : 1.0;
      ctx.fillStyle = i % 3 === 0 ? '#fff6d6' : '#d8ebff';
      ctx.globalAlpha = 0.45 + ((i * 19) % 55) / 100;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = timeOfDay === 'sunset' ? 'rgba(255, 224, 198, 0.32)' : 'rgba(255, 255, 255, 0.34)';
    for (let i = 0; i < 9; i++) {
      const cx = ((i * 79) % 440) + 36;
      const cy = 95 + (i % 4) * 38;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 24, cy + 4, 34, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 26, cy + 5, 32, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  const feltBump = createFeltBumpTexture();
  const woodAlbedo = createWoodTexture(maxAnisotropy);
  const contactShadow = createContactShadowTexture();
  const chalkboard = createChalkboardTexture(maxAnisotropy);
  const groundTextures: Record<EnvironmentTheme, THREE.CanvasTexture> = {
    forest: createGroundTexture('forest', maxAnisotropy),
    meadow: createGroundTexture('meadow', maxAnisotropy),
    village: createGroundTexture('village', maxAnisotropy),
    night_sky: createGroundTexture('night_sky', maxAnisotropy),
    beach: createGroundTexture('beach', maxAnisotropy),
    house: createGroundTexture('house', maxAnisotropy),
    castle: createGroundTexture('castle', maxAnisotropy),
    classroom: createGroundTexture('classroom', maxAnisotropy),
    market: createGroundTexture('market', maxAnisotropy),
    cave: createGroundTexture('cave', maxAnisotropy),
  };

  return {
    feltBump,
    woodAlbedo,
    contactShadow,
    chalkboard,
    groundTextures,
    dispose: () => {
      feltBump.dispose();
      woodAlbedo.dispose();
      contactShadow.dispose();
      chalkboard.dispose();
      Object.values(groundTextures).forEach((t) => t.dispose());
    },
  };
}
