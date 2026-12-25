import type { StoryProject } from '../types/story';
import { CHARAI_BY_ARCHETYPE } from '../data/charaiCatalog';
import { getSceneEffectiveDuration, getSceneTurnWindows, getTotalDuration } from './timeline';

export function buildFullCharScript(project: StoryProject): string {
  const header = [
    `# KisaFrame CharAI Movie Script (Narrator-Free Multi-Dialogue)`,
    `# Title: ${project.title}`,
    `# Aspect: ${project.aspectRatio} | FPS: ${project.fps} | Moral: ${project.moral}`,
    ``,
    ...project.characters.map((ch) => {
      const entry = CHARAI_BY_ARCHETYPE[ch.archetype];
      const kind = entry?.scriptKind === 'puppet' ? 'puppet' : 'actor';
      const safeName = ch.name.replace(/\s+/g, '_');
      return `${kind} ${safeName} = ${kind === 'actor' ? `skin ${ch.archetype}` : ch.archetype} # voice=${ch.voice} primary=${ch.primaryColor} accent=${ch.accentColor}`;
    }),
    ``,
  ];

  const body = project.scenes.map((scene, i) => {
    const dur = getSceneEffectiveDuration(scene);
    const castLines = (scene.cast || [])
      .map((a) => {
        const ch = project.characters.find((c) => c.id === a.characterId);
        if (!ch) return '';
        const n = ch.name.replace(/\s+/g, '_');
        return `${n}: ${a.action}(mood=${a.mood}, x=${a.x.toFixed(2)}, z=${a.z.toFixed(2)}, facing=${a.facing === 1 ? 'right' : 'left'})`;
      })
      .filter(Boolean);

    const dialogueLines = (scene.dialogues || []).map((t) => {
      const n = t.speakerName.replace(/\s+/g, '_');
      return `${n} say "${t.text.replace(/"/g, "'")}" # emotion=${t.emotion} sfx=${t.sfx || 'none'}`;
    });

    return [
      `# --- Scene ${i + 1}: ${scene.title} (${dur.toFixed(1)}s) ---`,
      `stage "${scene.environment}" time=${scene.timeOfDay} camera=${scene.camera} music=${scene.musicMood} transition=${scene.transition} prop=${scene.prop}`,
      ...castLines,
      ...dialogueLines,
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [...header, ...body].join('\n\n');
}

export function buildRemotionCompositionCode(project: StoryProject): string {
  const fps = project.fps || 30;
  const width = project.aspectRatio === '9:16' ? 1080 : 1920;
  const height = project.aspectRatio === '9:16' ? 1920 : 1080;
  const totalFrames = Math.round(getTotalDuration(project.scenes) * fps);

  const scenesJson = JSON.stringify(
    project.scenes.map((s) => ({
      id: s.id,
      title: s.title,
      environment: s.environment,
      timeOfDay: s.timeOfDay,
      camera: s.camera,
      musicMood: s.musicMood,
      transition: s.transition,
      introSfx: s.introSfx,
      durationInFrames: Math.round(getSceneEffectiveDuration(s) * fps),
      prop: s.prop,
      cast: s.cast,
      dialogues: getSceneTurnWindows(s).map((w) => ({
        speakerName: w.turn.speakerName,
        text: w.turn.text,
        emotion: w.turn.emotion,
        sfx: w.turn.sfx || 'none',
        fromFrame: Math.round(w.startSec * fps),
        durationInFrames: Math.round(w.durationSec * fps),
      })),
    })),
    null,
    2
  );

  return `import React from 'react';
import {
  AbsoluteFill,
  Composition,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export const MOVIE_META = {
  title: ${JSON.stringify(project.title)},
  subtitle: ${JSON.stringify(project.subtitle)},
  fps: ${fps},
  width: ${width},
  height: ${height},
  durationInFrames: ${totalFrames},
  characters: ${JSON.stringify(project.characters, null, 2)},
};

export const SCENES = ${scenesJson} as const;

const CinemaScene: React.FC<{ scene: (typeof SCENES)[number] }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localTimeSec = frame / fps;

  const activeTurn = scene.dialogues.find(
    (d) => frame >= d.fromFrame && frame <= d.fromFrame + d.durationInFrames
  );

  const bubblePop = activeTurn
    ? spring({ frame: frame - activeTurn.fromFrame, fps, config: { damping: 14, stiffness: 220 } })
    : 0;

  const fadeOut = interpolate(
    frame,
    [scene.durationInFrames - 10, scene.durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#0e131b', opacity: fadeOut }}>
      <div
        data-charai-stage
        data-time={localTimeSec.toFixed(4)}
        data-env={scene.environment}
        data-music={scene.musicMood}
        data-cast-count={scene.cast.length}
        style={{ width: '100%', height: '100%' }}
      />

      {activeTurn ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 92,
            transform: \`translateX(-50%) scale(\${0.85 + bubblePop * 0.15})\`,
            background: '#fffdf7',
            color: '#1d1b22',
            border: '4px solid #1d1b22',
            borderRadius: 22,
            padding: '16px 28px',
            maxWidth: '72%',
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontWeight: 700,
            fontSize: 28,
            boxShadow: '0 10px 0 rgba(29,27,34,0.2)',
          }}
        >
          <span style={{ color: '#c9433d', marginRight: 10 }}>{activeTurn.speakerName}:</span>
          {activeTurn.text}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const KisaFrameMovie: React.FC = () => {
  let cursor = 0;
  return (
    <AbsoluteFill>
      {SCENES.map((scene) => {
        const from = cursor;
        cursor += scene.durationInFrames;
        return (
          <Sequence
            key={scene.id}
            from={from}
            durationInFrames={scene.durationInFrames}
            name={scene.title}
          >
            <CinemaScene scene={scene} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="KisaFrameMovie"
    component={KisaFrameMovie}
    durationInFrames={MOVIE_META.durationInFrames}
    fps={MOVIE_META.fps}
    width={MOVIE_META.width}
    height={MOVIE_META.height}
  />
);
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
