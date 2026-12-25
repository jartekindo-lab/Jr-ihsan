import type { DialogueTurn, StoryChapter, StoryScene, TimelineCursor } from '../types/story';
import { buildAutoChapters } from './duration';

export const SCENE_INTRO_SEC = 0.48;
export const TURN_GAP_SEC = 0.28;
export const SCENE_OUTRO_SEC = 0.65;
export const MOVIE_INTRO_SEC = 2.8;
export const MOVIE_OUTRO_SEC = 4.2;
export const CHAPTER_CARD_SEC = 2.4;

export interface TurnWindow {
  turn: DialogueTurn;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface TimelineOptions {
  includeCredits?: boolean;
  includeChapterCards?: boolean;
}

export interface ChapterTimeRange {
  chapter: StoryChapter;
  startSec: number;
  endSec: number;
  cardStartSec: number | null;
  durationSec: number;
}

export function shouldShowChapterCards(scenes: StoryScene[], options?: TimelineOptions): boolean {
  if (!options) return false;
  const enabled =
    typeof options.includeChapterCards === 'boolean'
      ? options.includeChapterCards
      : Boolean(options.includeCredits);
  if (!enabled) return false;
  return buildAutoChapters(scenes).length >= 2;
}

/**
 * Returns a map from sceneIndex -> StoryChapter for chapters >= 2 that get an intertitle card.
 */
function getChapterCardBeforeMap(
  scenes: StoryScene[],
  options?: TimelineOptions
): Map<number, StoryChapter> {
  const map = new Map<number, StoryChapter>();
  if (!shouldShowChapterCards(scenes, options)) return map;
  const chapters = buildAutoChapters(scenes);
  for (let i = 1; i < chapters.length; i++) {
    const ch = chapters[i];
    if (ch.startSceneIndex > 0) {
      map.set(ch.startSceneIndex, ch);
    }
  }
  return map;
}

export function estimateTurnDuration(text: string): number {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.8, Math.min(6.0, Number((1.05 + words * 0.38).toFixed(2))));
}

export function getTurnEffectiveDuration(turn: DialogueTurn): number {
  if (turn.audioDurationSec && turn.audioDurationSec > 0.6) {
    return Number((turn.audioDurationSec + 0.18).toFixed(2));
  }
  if (turn.durationSec && turn.durationSec > 1.0) {
    return Number(turn.durationSec.toFixed(2));
  }
  return estimateTurnDuration(turn.text);
}

export function getSceneTurnWindows(scene: StoryScene): TurnWindow[] {
  const turns = scene.dialogues || [];
  const windows: TurnWindow[] = [];
  let cursor = SCENE_INTRO_SEC;

  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i];
    const dur = getTurnEffectiveDuration(turn);
    const pause = Math.max(0, Math.min(2.5, turn.pauseAfterSec ?? 0));
    windows.push({
      turn,
      index: i,
      startSec: cursor,
      endSec: cursor + dur,
      durationSec: dur,
    });
    cursor += dur + (i < turns.length - 1 ? TURN_GAP_SEC + pause : pause * 0.5);
  }
  return windows;
}

export function getSceneEffectiveDuration(scene: StoryScene): number {
  const turns = scene.dialogues || [];
  if (turns.length === 0) {
    return Math.max(3, scene.durationSec || 5);
  }
  const windows = getSceneTurnWindows(scene);
  const lastEnd = windows[windows.length - 1]?.endSec ?? SCENE_INTRO_SEC;
  return Number((lastEnd + SCENE_OUTRO_SEC).toFixed(2));
}

export function getScenesDuration(scenes: StoryScene[]): number {
  return scenes.reduce((sum, s) => sum + getSceneEffectiveDuration(s), 0);
}

export function getTotalDuration(scenes: StoryScene[], options?: TimelineOptions): number {
  const scenesDur = getScenesDuration(scenes);
  const cardMap = getChapterCardBeforeMap(scenes, options);
  const cardsDur = cardMap.size * CHAPTER_CARD_SEC;
  if (options?.includeCredits) {
    return Number((MOVIE_INTRO_SEC + scenesDur + cardsDur + MOVIE_OUTRO_SEC).toFixed(2));
  }
  return Number((scenesDur + cardsDur).toFixed(2));
}

export function getSceneStartOffset(
  scenes: StoryScene[],
  targetIndex: number,
  options?: TimelineOptions
): number {
  const cardMap = getChapterCardBeforeMap(scenes, options);
  let acc = options?.includeCredits ? MOVIE_INTRO_SEC : 0;
  for (let i = 0; i < Math.min(targetIndex, scenes.length); i++) {
    if (cardMap.has(i)) acc += CHAPTER_CARD_SEC;
    acc += getSceneEffectiveDuration(scenes[i]);
  }
  if (cardMap.has(targetIndex)) {
    acc += CHAPTER_CARD_SEC;
  }
  return Number(acc.toFixed(2));
}

/**
 * Computes exact global timeline bounds for each chapter (useful for per-chapter export & SRT).
 */
export function getChapterTimeRanges(
  scenes: StoryScene[],
  options?: TimelineOptions
): ChapterTimeRange[] {
  const chapters = buildAutoChapters(scenes);
  if (chapters.length === 0) return [];
  const cardMap = getChapterCardBeforeMap(scenes, options);
  const hasCredits = Boolean(options?.includeCredits);

  return chapters.map((ch, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === chapters.length - 1;
    const cardBefore = cardMap.has(ch.startSceneIndex);
    const firstSceneStart = getSceneStartOffset(scenes, ch.startSceneIndex, options);
    const cardStartSec = cardBefore ? Number((firstSceneStart - CHAPTER_CARD_SEC).toFixed(2)) : null;

    const startSec =
      isFirst && hasCredits
        ? 0
        : cardStartSec !== null
          ? cardStartSec
          : firstSceneStart;

    const lastSceneIdx = Math.min(scenes.length - 1, ch.startSceneIndex + ch.sceneCount - 1);
    const lastSceneStart = getSceneStartOffset(scenes, lastSceneIdx, options);
    const lastSceneEnd = lastSceneStart + getSceneEffectiveDuration(scenes[lastSceneIdx]);
    const endSec = isLast && hasCredits ? lastSceneEnd + MOVIE_OUTRO_SEC : lastSceneEnd;

    return {
      chapter: ch,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      cardStartSec,
      durationSec: Number(Math.max(0.1, endSec - startSec).toFixed(2)),
    };
  });
}

function findChapterForScene(
  chapters: StoryChapter[],
  sceneIndex: number
): { index: number; title: string; total: number } {
  const found = chapters.find(
    (c) => sceneIndex >= c.startSceneIndex && sceneIndex < c.startSceneIndex + c.sceneCount
  );
  return {
    index: found?.index ?? 1,
    title: found?.title ?? '',
    total: Math.max(1, chapters.length),
  };
}

export function resolveTimelineCursor(
  scenes: StoryScene[],
  globalTime: number,
  fps = 30,
  options?: TimelineOptions
): TimelineCursor {
  const chapters = buildAutoChapters(scenes);
  const cardMap = getChapterCardBeforeMap(scenes, options);
  const hasCredits = Boolean(options?.includeCredits);
  const introLen = hasCredits ? MOVIE_INTRO_SEC : 0;
  const outroLen = hasCredits ? MOVIE_OUTRO_SEC : 0;
  const scenesDur = getScenesDuration(scenes) + cardMap.size * CHAPTER_CARD_SEC;
  const totalDuration = Math.max(0.1, introLen + scenesDur + outroLen);
  const clamped = Math.max(0, Math.min(globalTime, totalDuration));

  if (hasCredits && clamped < introLen) {
    const firstDur = Math.max(0.01, getSceneEffectiveDuration(scenes[0]));
    const chInfo = findChapterForScene(chapters, 0);
    return {
      phase: 'intro',
      introProgress: Math.min(1, clamped / introLen),
      outroProgress: 0,
      chapterProgress: 0,
      chapterIndex: chInfo.index,
      chapterTitle: chInfo.title,
      totalChapters: chInfo.total,
      globalTime: clamped,
      totalDuration,
      sceneIndex: 0,
      sceneLocalTime: 0,
      sceneProgress: Math.min(0.1, clamped / firstDur),
      activeTurnIndex: -1,
      activeTurnLocalTime: 0,
      activeTurnProgress: 0,
      frame: Math.floor(clamped * fps),
      totalFrames: Math.max(1, Math.round(totalDuration * fps)),
    };
  }

  if (hasCredits && clamped >= introLen + scenesDur) {
    const lastIdx = Math.max(0, scenes.length - 1);
    const lastDur = scenes[lastIdx] ? getSceneEffectiveDuration(scenes[lastIdx]) : 1;
    const outroTime = clamped - (introLen + scenesDur);
    const chInfo = findChapterForScene(chapters, lastIdx);
    return {
      phase: 'outro',
      introProgress: 1,
      outroProgress: Math.min(1, outroTime / Math.max(0.01, outroLen)),
      chapterProgress: 0,
      chapterIndex: chInfo.index,
      chapterTitle: chInfo.title,
      totalChapters: chInfo.total,
      globalTime: clamped,
      totalDuration,
      sceneIndex: lastIdx,
      sceneLocalTime: lastDur,
      sceneProgress: 1,
      activeTurnIndex: -1,
      activeTurnLocalTime: 0,
      activeTurnProgress: 0,
      frame: Math.floor(clamped * fps),
      totalFrames: Math.max(1, Math.round(totalDuration * fps)),
    };
  }

  const bodyElapsed = Math.max(0, clamped - introLen);
  let elapsed = 0;
  let sceneIndex = Math.max(0, scenes.length - 1);
  let sceneLocalTime = 0;
  let sceneProgress = 0;

  for (let i = 0; i < scenes.length; i++) {
    const chCard = cardMap.get(i);
    if (chCard) {
      if (bodyElapsed < elapsed + CHAPTER_CARD_SEC) {
        const cardLocal = Math.max(0, bodyElapsed - elapsed);
        return {
          phase: 'chapter',
          introProgress: hasCredits ? 1 : 0,
          outroProgress: 0,
          chapterProgress: Math.min(1, cardLocal / CHAPTER_CARD_SEC),
          chapterIndex: chCard.index,
          chapterTitle: chCard.title,
          totalChapters: Math.max(1, chapters.length),
          globalTime: clamped,
          totalDuration,
          sceneIndex: i,
          sceneLocalTime: 0,
          sceneProgress: 0,
          activeTurnIndex: -1,
          activeTurnLocalTime: 0,
          activeTurnProgress: 0,
          frame: Math.floor(clamped * fps),
          totalFrames: Math.max(1, Math.round(totalDuration * fps)),
        };
      }
      elapsed += CHAPTER_CARD_SEC;
    }

    const dur = getSceneEffectiveDuration(scenes[i]);
    if (bodyElapsed < elapsed + dur || i === scenes.length - 1) {
      sceneIndex = i;
      sceneLocalTime = Math.max(0, bodyElapsed - elapsed);
      sceneProgress = Math.min(1, sceneLocalTime / Math.max(0.01, dur));
      break;
    }
    elapsed += dur;
  }

  const activeScene = scenes[sceneIndex];
  let activeTurnIndex = -1;
  let activeTurnLocalTime = 0;
  let activeTurnProgress = 0;

  if (activeScene) {
    const windows = getSceneTurnWindows(activeScene);
    for (const w of windows) {
      if (sceneLocalTime >= w.startSec && sceneLocalTime <= w.endSec) {
        activeTurnIndex = w.index;
        activeTurnLocalTime = sceneLocalTime - w.startSec;
        activeTurnProgress = Math.min(1, activeTurnLocalTime / Math.max(0.01, w.durationSec));
        break;
      }
    }
  }

  const chInfo = findChapterForScene(chapters, sceneIndex);
  return {
    phase: 'scene',
    introProgress: hasCredits ? 1 : 0,
    outroProgress: 0,
    chapterProgress: 1,
    chapterIndex: chInfo.index,
    chapterTitle: chInfo.title,
    totalChapters: chInfo.total,
    globalTime: clamped,
    totalDuration,
    sceneIndex,
    sceneLocalTime,
    sceneProgress,
    activeTurnIndex,
    activeTurnLocalTime,
    activeTurnProgress,
    frame: Math.floor(clamped * fps),
    totalFrames: Math.max(1, Math.round(totalDuration * fps)),
  };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}
