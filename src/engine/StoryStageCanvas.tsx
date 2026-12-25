import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  CaptionStyle,
  CharacterAction,
  CharacterMood,
  DialogueEmotion,
  DialogueTurn,
  SceneTransition,
  StoryCharacter,
  StoryScene,
} from '../types/story';
import { CHARAI_BY_ARCHETYPE } from '../data/charaiCatalog';
import {
  computeActorBlocking,
  resolveSceneWeather,
  selectReactionTargetActor,
} from '../utils/cinema';
import { drawCharAICharacter } from './charai2d';
import {
  drawChapterTitleCard,
  drawCinemaColorGrade,
  drawCinemaSubtitleBar,
  drawEmotionComicFx,
  drawFootDustPuffs,
  drawMovieIntroTitleCard,
  drawMovieOutroCredits,
  drawWeatherParticles,
} from './cinemaFx';
import { createProceduralTextureSet } from './textures';
import { createStorybookWorld } from './worlds';

export interface StoryStageProps {
  storyTitle: string;
  storySubtitle?: string;
  storyMoral?: string;
  characters: StoryCharacter[];
  scene: StoryScene;
  sceneLocalTime: number;
  sceneProgress: number;
  activeTurn: DialogueTurn | null;
  activeTurnLocalTime: number;
  activeTurnDuration?: number;
  phase?: 'intro' | 'chapter' | 'scene' | 'outro';
  introProgress?: number;
  chapterIndex?: number;
  totalChapters?: number;
  chapterTitle?: string;
  chapterProgress?: number;
  outroProgress?: number;
  captionStyle?: CaptionStyle;
  isPlaying: boolean;
  aspectRatio: '16:9' | '9:16';
  cinemaBars?: boolean;
  getAudioEnergy: () => number;
}

export interface StoryStageHandle {
  resetCamera: () => void;
  drawExportFrame: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    overlay: {
      storyTitle: string;
      sceneTitle: string;
      activeTurn: DialogueTurn | null;
      sceneIndex: number;
      totalScenes: number;
    }
  ) => void;
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _projGround = new THREE.Vector3();
const _projTop = new THREE.Vector3();

function emotionToMood(emotion: DialogueEmotion): CharacterMood {
  switch (emotion) {
    case 'excited':
    case 'laugh':
      return 'excited';
    case 'surprised':
      return 'surprised';
    case 'curious':
    case 'whisper':
      return 'curious';
    case 'proud':
      return 'proud';
    case 'sad':
      return 'sad';
    default:
      return 'happy';
  }
}

function computeCinemaCameraPose(
  preset: CameraPreset,
  localTime: number,
  aspectRatio: '16:9' | '9:16',
  viewportAspect: number,
  speakerActor: { x: number; z: number } | null,
  activeTurnLocalTime: number,
  activeEmotion: DialogueEmotion | null,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): void {
  const safeAspect = Math.max(0.4, viewportAspect || 1.77);
  // Exact frustum math (fov = 42deg -> tan(21deg) = 0.38386) so the cast stays inside portrait viewports
  const tanHalfV = 0.38386;
  const requiredCastHalfWidth = 3.25;
  const minFitDistance = Math.min(20.5, requiredCastHalfWidth / (tanHalfV * safeAspect));
  const extraPullForAspect = Math.max(0, minFitDistance - 7.6);
  const portraitPull = (aspectRatio === '9:16' && safeAspect > 1.0 ? 2.2 : 0) + extraPullForAspect;

  // Dynamic film director: automatically frames the character who is currently speaking!
  if (speakerActor) {
    const pushIn = Math.min(0.65, activeTurnLocalTime * 0.22);
    const punch = activeEmotion === 'surprised' || activeEmotion === 'excited' ? 0.55 : 0;
    const shake =
      (activeEmotion === 'surprised' || activeEmotion === 'excited') && activeTurnLocalTime < 0.35
        ? Math.sin(activeTurnLocalTime * 48) * 0.08 * (1 - activeTurnLocalTime / 0.35)
        : 0;
    const sideBias = speakerActor.x >= 0 ? -0.45 : 0.45;
    const speakerZ =
      safeAspect < 1.0
        ? Math.max(7.2, Math.min(16.5, 2.3 / (tanHalfV * safeAspect)))
        : 6.45 + portraitPull * 0.78;

    outPos.set(
      speakerActor.x * (safeAspect < 1.0 ? 0.85 : 0.72) +
        sideBias * (safeAspect < 1.0 ? 0.35 : 1) +
        shake,
      1.95 - (activeEmotion === 'proud' ? 0.22 : 0) + Math.sin(localTime * 1.4) * 0.04,
      speakerZ - pushIn - punch
    );
    outTarget.set(speakerActor.x * (safeAspect < 1.0 ? 0.92 : 0.85), 1.32, speakerActor.z - 0.1);
    return;
  }

  const targetY = safeAspect < 1.0 ? 1.15 : 1.4;

  switch (preset) {
    case 'establishing':
      outPos.set(
        Math.sin(localTime * 0.28) * 0.75,
        2.7 + (safeAspect < 1.0 ? 0.45 : 0),
        9.1 + portraitPull - Math.min(0.85, localTime * 0.12)
      );
      outTarget.set(0, targetY, -1.0);
      break;
    case 'closeup_left':
      outPos.set(-1.3, 1.85, 5.4 + portraitPull * 0.65);
      outTarget.set(-1.1, 1.25, 0.2);
      break;
    case 'closeup_right':
      outPos.set(1.3, 1.85, 5.4 + portraitPull * 0.65);
      outTarget.set(1.1, 1.25, 0.2);
      break;
    case 'orbit_gentle': {
      const angle = -0.32 + localTime * 0.12;
      const radius = 7.8 + portraitPull;
      outPos.set(Math.sin(angle) * radius, 2.5, Math.cos(angle) * radius);
      outTarget.set(0, targetY, -0.7);
      break;
    }
    case 'low_hero':
      outPos.set(0.3, 1.2, 6.9 + portraitPull);
      outTarget.set(0, 1.75, -0.8);
      break;
    case 'medium_two_shot':
    default:
      outPos.set(
        Math.sin(localTime * 0.28) * (safeAspect < 1.0 ? 0.2 : 0.45),
        2.15 + (safeAspect < 1.0 ? 0.35 : 0),
        7.6 + portraitPull
      );
      outTarget.set(0, targetY, -0.6);
      break;
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Draws a crisp pure 2D CharAI-style comic speech bubble anchored cleanly above the speaker's head.
 */
function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  anchorX: number,
  anchorY: number,
  speakerName: string,
  text: string,
  emotion: DialogueEmotion,
  popTime: number,
  minTopSafeY: number
): void {
  if (!text.trim()) return;

  // Snappy cartoon pop-in curve
  const t = Math.min(1, Math.max(0, popTime / 0.2));
  const scalePop = t < 1 ? 0.65 + Math.sin(t * Math.PI * 0.65) * 0.4 : 1;

  const isCompact = viewportW < 640;
  const fontSize = isCompact ? 13 : Math.max(14, Math.min(20, Math.round(viewportH * 0.025)));
  const nameSize = Math.max(11, Math.round(fontSize * 0.78));
  const padX = isCompact ? 12 : 18;
  const padY = isCompact ? 9 : 12;
  const maxBubbleW = Math.min(isCompact ? viewportW * 0.78 : 370, viewportW - 44);

  ctx.save();
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  const lines = wrapCanvasText(ctx, text, maxBubbleW - padX * 2);

  let widest = ctx.measureText(speakerName).width;
  for (const l of lines) {
    widest = Math.max(widest, ctx.measureText(l).width);
  }

  const boxW = Math.min(maxBubbleW, Math.max(128, widest + padX * 2));
  const lineH = fontSize * 1.28;
  const boxH = nameSize + 5 + lines.length * lineH + padY * 2;
  const tailH = 14;

  // Clamp bubble horizontally inside screen margins
  const halfW = boxW / 2;
  let bx = Math.max(16 + halfW, Math.min(viewportW - 16 - halfW, anchorX));
  let by = Math.max(minTopSafeY + boxH + tailH, anchorY - 12);

  // If still colliding with bottom control dock, cap safely
  const minBottomClearance = isCompact ? 195 : 148;
  if (by > viewportH - minBottomClearance) {
    by = Math.max(minTopSafeY + boxH + tailH, viewportH - minBottomClearance);
  }

  const left = bx - halfW;
  const top = by - tailH - boxH;
  const tailTipX = Math.max(left + 20, Math.min(left + boxW - 20, anchorX));

  ctx.translate(tailTipX, by);
  ctx.scale(scalePop, scalePop);
  ctx.translate(-tailTipX, -by);

  const isExcited = emotion === 'excited' || emotion === 'surprised' || emotion === 'laugh';
  const fillCol = isExcited ? '#fff9e6' : '#fffdf7';
  const accentCol = emotion === 'surprised' ? '#c9433d' : emotion === 'excited' ? '#d97706' : '#2563eb';
  const r = 16;

  // Soft ink offset shadow
  ctx.beginPath();
  ctx.moveTo(left + r + 3, top + 4);
  ctx.lineTo(left + boxW - r + 3, top + 4);
  ctx.quadraticCurveTo(left + boxW + 3, top + 4, left + boxW + 3, top + r + 4);
  ctx.lineTo(left + boxW + 3, top + boxH - r + 4);
  ctx.quadraticCurveTo(left + boxW + 3, top + boxH + 4, left + boxW - r + 3, top + boxH + 4);
  ctx.lineTo(left + r + 3, top + boxH + 4);
  ctx.quadraticCurveTo(left + 3, top + boxH + 4, left + 3, top + boxH - r + 4);
  ctx.lineTo(left + 3, top + r + 4);
  ctx.quadraticCurveTo(left + 3, top + 4, left + r + 3, top + 4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(29, 27, 34, 0.28)';
  ctx.fill();

  // Main rounded speech bubble with tail pointing at speaker
  const tailBaseL = Math.max(left + r, tailTipX - 9);
  const tailBaseR = Math.min(left + boxW - r, tailTipX + 9);
  ctx.beginPath();
  ctx.moveTo(left + r, top);
  ctx.lineTo(left + boxW - r, top);
  ctx.quadraticCurveTo(left + boxW, top, left + boxW, top + r);
  ctx.lineTo(left + boxW, top + boxH - r);
  ctx.quadraticCurveTo(left + boxW, top + boxH, left + boxW - r, top + boxH);
  ctx.lineTo(tailBaseR, top + boxH);
  ctx.lineTo(tailTipX, by);
  ctx.lineTo(tailBaseL, top + boxH);
  ctx.lineTo(left + r, top + boxH);
  ctx.quadraticCurveTo(left, top + boxH, left, top + boxH - r);
  ctx.lineTo(left, top + r);
  ctx.quadraticCurveTo(left, top, left + r, top);
  ctx.closePath();
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1d1b22';
  ctx.stroke();

  // Speaker Name header inside bubble
  ctx.textAlign = 'left';
  ctx.fillStyle = accentCol;
  ctx.font = `700 ${nameSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(speakerName.toUpperCase(), left + padX, top + padY + nameSize * 0.85);

  // Dialogue text lines
  ctx.fillStyle = '#1d1b22';
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  let ty = top + padY + nameSize + 5 + fontSize * 0.82;
  for (const line of lines) {
    ctx.fillText(line, left + padX, ty);
    ty += lineH;
  }

  ctx.restore();
}

/**
 * Renders animated cinema scene entry transitions (iris circle wipe, whip slide, or fade).
 */
function drawSceneTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  transition: SceneTransition,
  sceneLocalTime: number,
  isPlaying: boolean
): void {
  if (!isPlaying || transition === 'cut' || sceneLocalTime > 0.55) return;
  const p = Math.min(1, Math.max(0, sceneLocalTime / 0.52));
  const eased = 1 - Math.pow(1 - p, 3);

  ctx.save();
  if (transition === 'fade') {
    ctx.fillStyle = `rgba(9, 13, 20, ${1 - eased})`;
    ctx.fillRect(0, 0, width, height);
  } else if (transition === 'whip') {
    const wipeX = eased * width;
    ctx.fillStyle = '#0c111a';
    ctx.fillRect(wipeX, 0, width - wipeX, height);
  } else if (transition === 'iris') {
    const maxR = Math.hypot(width, height) * 0.62;
    const r = eased * maxR;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(width / 2, height / 2, Math.max(2, r), 0, Math.PI * 2, true);
    ctx.fillStyle = '#0b1018';
    ctx.fill('evenodd');
  }
  ctx.restore();
}

export const StoryStageCanvas = forwardRef<StoryStageHandle, StoryStageProps>(
  function StoryStageCanvas(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const charCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const propsRef = useRef<StoryStageProps>(props);
    propsRef.current = props;

    const [contextLost, setContextLost] = useState(false);

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const userOrbitOverrideRef = useRef(false);
    const lastSceneIdRef = useRef<string>('');
    const lastTurnIdRef = useRef<string>('');

    const drawAllCharactersAndBubble = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      camera: THREE.PerspectiveCamera,
      evalTime: number,
      isExport = false
    ) => {
      const cur = propsRef.current;
      const castList = cur.scene?.cast || [];
      const phase = cur.phase || 'scene';
      const weather = resolveSceneWeather(
        cur.scene.weather,
        cur.scene.environment,
        cur.scene.timeOfDay
      );

      // 1. Atmospheric color grade + radial vignette unifying 3D & 2D
      drawCinemaColorGrade(ctx, width, height, cur.scene.timeOfDay);

      if (castList.length === 0) {
        drawWeatherParticles(ctx, width, height, weather, evalTime);
        return;
      }

      const audioEnergy = cur.getAudioEnergy();
      const activeTurn = phase === 'scene' ? cur.activeTurn : null;
      const speakerActorId = activeTurn?.characterId ?? null;
      const speakerActorRef = speakerActorId
        ? castList.find((a) => a.characterId === speakerActorId) ?? null
        : null;

      // Depth-sort far-to-near (lower Z drawn first, closer Z drawn on top)
      const sorted = [...castList].sort((a, b) => a.z - b.z);
      let bubbleAnchor: {
        x: number;
        y: number;
        headTopY: number;
        charScale: number;
        name: string;
        text: string;
        emotion: DialogueEmotion;
      } | null = null;

      for (let i = 0; i < sorted.length; i++) {
        const actor = sorted[i];
        const character = cur.characters.find((c) => c.id === actor.characterId);
        if (!character) continue;

        const isActiveSpeaker = Boolean(activeTurn && speakerActorId === actor.characterId);
        const blocking = computeActorBlocking({
          actor,
          actorIndex: i,
          sceneLocalTime: cur.sceneLocalTime,
          isPlaying: cur.isPlaying || isExport,
          isActiveSpeaker,
          activeTurn,
          activeTurnLocalTime: cur.activeTurnLocalTime,
          speakerX: speakerActorRef?.x ?? null,
        });

        const worldX = actor.x + blocking.dx;
        const worldZ = actor.z + blocking.dz;

        _projGround.set(worldX, blocking.hopY, worldZ);
        _projTop.set(worldX, 1.0 + blocking.hopY, worldZ);
        _projGround.project(camera);
        _projTop.project(camera);

        if (_projGround.z > 1 || _projGround.z < -1) continue;

        const screenX = (_projGround.x * 0.5 + 0.5) * width;
        const groundY = (-_projGround.y * 0.5 + 0.5) * height;
        const topY = (-_projTop.y * 0.5 + 0.5) * height;
        const basePxPerUnit = Math.max(52, Math.min(265, Math.abs(groundY - topY)));
        const scaleFactor =
          actor.scale || CHARAI_BY_ARCHETYPE[character.archetype]?.defaultScale || 1.0;
        const charScale = basePxPerUnit * scaleFactor;

        const effAction: CharacterAction = blocking.isEntering
          ? 'walk'
          : isActiveSpeaker
            ? activeTurn?.action || 'talk'
            : activeTurn
              ? activeTurn.emotion === 'surprised'
                ? 'jump'
                : 'nod'
              : actor.action;
        const effMood: CharacterMood =
          isActiveSpeaker && activeTurn
            ? emotionToMood(activeTurn.emotion)
            : activeTurn && activeTurn.emotion === 'surprised'
              ? 'surprised'
              : actor.mood;

        // Subtle spotlight focus facing: listeners glance toward active speaker
        let effFacing: 1 | -1 = actor.facing === -1 ? -1 : 1;
        if (!isActiveSpeaker && speakerActorRef) {
          if (Math.abs(speakerActorRef.x - actor.x) > 0.25) {
            effFacing = speakerActorRef.x > actor.x ? 1 : -1;
          }
        }

        // Comic dust puffs beneath walking/entering/jumping characters
        if (
          (cur.isPlaying || isExport) &&
          (blocking.isEntering || effAction === 'walk' || effAction === 'jump')
        ) {
          drawFootDustPuffs(ctx, screenX, groundY, charScale, evalTime, i * 0.41);
        }

        drawCharAICharacter(ctx, {
          character,
          screenX,
          groundY,
          scale: charScale,
          facing: effFacing,
          time: evalTime,
          action: effAction,
          mood: effMood,
          isSpeaking: isActiveSpeaker && (cur.isPlaying || isExport),
          audioEnergy: isActiveSpeaker ? audioEnergy : 0,
          seedOffset: (i + 1) * 1.37,
          heldProp:
            cur.scene.prop &&
            cur.scene.prop !== 'none' &&
            cur.scene.propHolderId === actor.characterId
              ? cur.scene.prop
              : 'none',
        });

        if (isActiveSpeaker && activeTurn) {
          const headClearance =
            character.category === 'animal' ? charScale * 1.24 : charScale * 1.98;
          bubbleAnchor = {
            x: screenX,
            y: groundY - headClearance,
            headTopY: groundY - (character.category === 'animal' ? charScale * 1.0 : charScale * 1.56),
            charScale,
            name: activeTurn.speakerName,
            text: activeTurn.text,
            emotion: activeTurn.emotion,
          };
        }
      }

      // 2. Depth weather particles in front of characters
      drawWeatherParticles(ctx, width, height, weather, evalTime);

      // 3. Speaker comic emotion FX (!, ?, sparkles, heart, sweat)
      if (bubbleAnchor && (cur.isPlaying || isExport)) {
        drawEmotionComicFx(
          ctx,
          bubbleAnchor.x,
          bubbleAnchor.headTopY,
          bubbleAnchor.charScale,
          bubbleAnchor.emotion,
          cur.activeTurnLocalTime
        );
      }

      // 4. Dialogue captions (comic speech bubble, movie subtitle bar, or both)
      const capStyle: CaptionStyle = cur.captionStyle || 'bubble';
      if (bubbleAnchor && phase === 'scene') {
        if (capStyle === 'bubble' || capStyle === 'both') {
          const isCompact = width < 640;
          const minSafeTop = isExport
            ? 64
            : cur.cinemaBars
              ? isCompact
                ? 148
                : 120
              : isCompact
                ? 128
                : 118;
          drawSpeechBubble(
            ctx,
            width,
            height,
            bubbleAnchor.x,
            bubbleAnchor.y,
            bubbleAnchor.name,
            bubbleAnchor.text,
            bubbleAnchor.emotion,
            cur.activeTurnLocalTime,
            minSafeTop
          );
        }
        if (capStyle === 'subtitle' || capStyle === 'both') {
          drawCinemaSubtitleBar(
            ctx,
            width,
            height,
            bubbleAnchor.name,
            bubbleAnchor.text,
            isExport
          );
        }
      }

      // 5. Movie Opening Title Card (Intro), Chapter Intertitle, & Ending Credits (Outro "Tamat")
      if (phase === 'intro') {
        drawMovieIntroTitleCard(
          ctx,
          width,
          height,
          cur.storyTitle || 'KisaFrame',
          cur.storySubtitle || '',
          cur.introProgress ?? 0
        );
      } else if (phase === 'chapter') {
        drawChapterTitleCard(
          ctx,
          width,
          height,
          cur.chapterIndex ?? 2,
          cur.totalChapters ?? 2,
          cur.chapterTitle || cur.scene.title,
          cur.chapterProgress ?? 0
        );
      } else if (phase === 'outro') {
        drawMovieOutroCredits(
          ctx,
          width,
          height,
          cur.storyMoral || '',
          cur.characters,
          cur.outroProgress ?? 0
        );
      }
    };

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        userOrbitOverrideRef.current = false;
      },
      drawExportFrame: (ctx, width, height, overlay) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return;

        // 1. Render 3D Three.js architectural stage right before compositing
        renderer.render(scene, camera);

        const srcCanvas = renderer.domElement;
        const srcAspect = srcCanvas.width / Math.max(1, srcCanvas.height);
        const dstAspect = width / Math.max(1, height);

        let sx = 0;
        let sy = 0;
        let sw = srcCanvas.width;
        let sh = srcCanvas.height;

        if (srcAspect > dstAspect) {
          sw = srcCanvas.height * dstAspect;
          sx = (srcCanvas.width - sw) / 2;
        } else {
          sh = srcCanvas.width / dstAspect;
          sy = (srcCanvas.height - sh) / 2;
        }

        ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, width, height);

        // 2. Pure 2D CharAI puppets + active cartoon speech bubble
        const cur = propsRef.current;
        drawAllCharactersAndBubble(ctx, width, height, camera, cur.sceneLocalTime, true);

        // 3. Cinema letterbox + crisp chapter corner caption (skip during intro/outro cards)
        if (width > height) {
          const barH = Math.round(height * 0.055);
          ctx.fillStyle = '#070a10';
          ctx.fillRect(0, 0, width, barH);
          ctx.fillRect(0, height - barH, width, barH);
        }

        if (cur.phase !== 'intro' && cur.phase !== 'chapter' && cur.phase !== 'outro') {
          const pad = Math.round(width * 0.028);
          ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
          ctx.font = `700 ${Math.round(height * 0.022)}px "Bricolage Grotesque", sans-serif`;
          ctx.textAlign = 'left';
          ctx.fillText(
            `${overlay.storyTitle}  ·  ${overlay.sceneIndex + 1}/${overlay.totalScenes} ${overlay.sceneTitle}`,
            pad,
            Math.round(height * 0.036)
          );

          // 4. Scene transition overlay
          drawSceneTransition(
            ctx,
            width,
            height,
            cur.scene.transition || 'iris',
            cur.sceneLocalTime,
            true
          );
        }
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      const charCanvas = charCanvasRef.current;
      if (!container || !charCanvas) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = container.clientWidth || window.innerWidth;
      const initH = Math.max(1, container.clientHeight || window.innerHeight);
      renderer.setSize(initW, initH);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const charCtx = charCanvas.getContext('2d');
      if (!charCtx) return;

      const syncCharCanvasSize = (w: number, h: number) => {
        const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
        charCanvas.width = Math.round(w * dpr);
        charCanvas.height = Math.round(h * dpr);
        charCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      syncCharCanvasSize(initW, initH);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 140);
      camera.position.set(0, 2.35, 8.2);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.minPolarAngle = 0.25;
      controls.minDistance = 3.5;
      controls.maxDistance = 24;
      controls.target.set(0, 1.4, -0.8);
      controls.addEventListener('start', () => {
        userOrbitOverrideRef.current = true;
      });

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const textures = createProceduralTextureSet(maxAniso);
      const world = createStorybookWorld(textures, isSoftwareGl);
      scene.add(world.root);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let vpW = initW;
      let vpH = initH;
      let hasSnappedInitialCamera = false;

      const resizeObserver = new ResizeObserver(() => {
        vpW = container.clientWidth || window.innerWidth;
        vpH = Math.max(1, container.clientHeight || window.innerHeight);
        camera.aspect = vpW / vpH;
        camera.updateProjectionMatrix();
        renderer.setSize(vpW, vpH);
        syncCharCanvasSize(vpW, vpH);
        if (!userOrbitOverrideRef.current) {
          hasSnappedInitialCamera = false;
        }
      });
      resizeObserver.observe(container);

      let frameId = 0;
      let disposed = false;
      let prevNow = performance.now();
      let idleAmbientTime = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext | null;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;

        const now = performance.now();
        const dt = Math.min(0.08, Math.max(0.001, (now - prevNow) / 1000));
        prevNow = now;

        const cur = propsRef.current;
        if (!cur.scene) {
          frameId = requestAnimationFrame(tick);
          return;
        }

        const isPropHeld = Boolean(
          cur.scene.prop &&
            cur.scene.prop !== 'none' &&
            cur.scene.propHolderId &&
            cur.scene.propHolderId !== 'stage' &&
            cur.scene.cast.some((a) => a.characterId === cur.scene.propHolderId)
        );
        world.applySceneAtmosphere(
          scene,
          cur.scene.environment,
          cur.scene.timeOfDay,
          cur.scene.prop,
          isPropHeld
        );

        const sceneKey = `${cur.scene.id}_${cur.aspectRatio}`;
        if (sceneKey !== lastSceneIdRef.current) {
          lastSceneIdRef.current = sceneKey;
          userOrbitOverrideRef.current = false;
        }

        const turnId = cur.activeTurn?.id ?? '';
        if (turnId !== lastTurnIdRef.current) {
          lastTurnIdRef.current = turnId;
          if (turnId && cur.isPlaying) {
            userOrbitOverrideRef.current = false;
          }
        }

        if (!cur.isPlaying) {
          idleAmbientTime += dt * 0.55;
        }
        const evalTime = cur.isPlaying ? cur.sceneLocalTime : cur.sceneLocalTime + idleAmbientTime;

        world.update(evalTime);

        if (!userOrbitOverrideRef.current) {
          const isIntertitle =
            cur.phase === 'intro' || cur.phase === 'chapter' || cur.phase === 'outro';
          const speakerActor =
            !isIntertitle && cur.isPlaying && cur.activeTurn
              ? cur.scene.cast.find((a) => a.characterId === cur.activeTurn?.characterId) ?? null
              : null;

          // Brief reaction cut to nearest listener on surprised/laugh lines
          const reactionActor =
            !isIntertitle && cur.isPlaying && cur.activeTurn
              ? selectReactionTargetActor(
                  cur.scene.cast,
                  cur.activeTurn,
                  cur.activeTurnLocalTime,
                  cur.activeTurnDuration ?? cur.activeTurn.durationSec ?? 2.8
                )
              : null;

          const focusActor = reactionActor ?? speakerActor;
          const cameraPreset: CameraPreset = isIntertitle ? 'establishing' : cur.scene.camera;

          computeCinemaCameraPose(
            cameraPreset,
            isIntertitle ? evalTime * 0.65 : cur.sceneLocalTime,
            cur.aspectRatio,
            vpW / Math.max(1, vpH),
            focusActor,
            reactionActor ? 0.25 : cur.activeTurnLocalTime,
            reactionActor ? 'surprised' : cur.activeTurn?.emotion ?? null,
            _camGoalPos,
            _camGoalTarget
          );
          const alpha = !hasSnappedInitialCamera
            ? 1
            : 1 - Math.exp(-(focusActor ? 5.0 : 3.2) * dt);
          camera.position.lerp(_camGoalPos, alpha);
          controls.target.lerp(_camGoalTarget, alpha);
          hasSnappedInitialCamera = true;
        }

        controls.update();
        renderer.render(scene, camera);

        // Render pure crisp 2D CharAI puppets + VFX + captions + cinema transitions
        charCtx.clearRect(0, 0, vpW, vpH);
        drawAllCharactersAndBubble(charCtx, vpW, vpH, camera, evalTime, false);
        if (cur.phase !== 'intro' && cur.phase !== 'chapter' && cur.phase !== 'outro') {
          drawSceneTransition(
            charCtx,
            vpW,
            vpH,
            cur.scene.transition || 'iris',
            cur.sceneLocalTime,
            cur.isPlaying
          );
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      frameId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        world.dispose();
        textures.dispose();
        envTex.dispose();
        renderer.dispose();
        rendererRef.current = null;
      };
    }, []);

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#0e131b]">
        {/* Layer 0: Three.js 3D Architectural Background Stage (interactive orbit) */}
        <div ref={mountRef} className="w-full h-full" />
        {/* Layer 1: Pure Crisp 2D CharAI Characters, Speech Bubbles & Scene Transitions */}
        <canvas
          ref={charCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {/* Optional sleek cinema letterbox bars when watching in Cinema mode */}
        {props.cinemaBars ? (
          <>
            <div className="pointer-events-none fixed top-12 left-0 right-0 h-8 bg-[#070a10]" />
            <div className="pointer-events-none fixed bottom-0 left-0 right-0 h-8 bg-[#070a10]" />
          </>
        ) : null}
        {contextLost ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0e131b]/95 text-slate-200">
            <div className="text-center px-6 py-4 rounded-xl border border-slate-700 bg-slate-900">
              <p className="font-display text-lg font-semibold">WebGL Context Terhenti</p>
              <p className="text-sm text-slate-400 mt-1">
                Memulihkan panggung 3D secara otomatis...
              </p>
            </div>
          </div>
        ) : null}
      </div>
    );
  }
);
