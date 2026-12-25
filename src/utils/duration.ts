import type { StoryChapter, StoryScene } from '../types/story';

export const MAX_MOVIE_DURATION_SEC = 300;
export const MAX_MOVIE_SCENES = 18;
export const MAX_BATCH_SCENES = 4;

export interface DurationPreset {
  id: '1m' | '2m' | '3m' | '5m';
  label: string;
  targetMinutes: number;
  sceneCount: number;
  turnsPerScene: number;
  chapterCount: number;
  hint: string;
}

export const DURATION_PRESETS: DurationPreset[] = [
  { id: '1m', label: '1 mnt', targetMinutes: 1, sceneCount: 4, turnsPerScene: 4, chapterCount: 1, hint: '1 Bab · 4 adegan' },
  { id: '2m', label: '2 mnt', targetMinutes: 2, sceneCount: 7, turnsPerScene: 5, chapterCount: 2, hint: '2 Bab · 7 adegan' },
  { id: '3m', label: '3 mnt', targetMinutes: 3, sceneCount: 10, turnsPerScene: 5, chapterCount: 3, hint: '3 Bab · 10 adegan' },
  { id: '5m', label: '5 mnt', targetMinutes: 5, sceneCount: 16, turnsPerScene: 5, chapterCount: 4, hint: '4 Bab · 16 adegan' },
];

/**
 * Automatically groups scenes into sequential story chapters (Bab 1, Bab 2, ...).
 * Preserves explicit chapterIndex when assigned by the multi-chapter generator.
 */
export function buildAutoChapters(scenes: StoryScene[]): StoryChapter[] {
  if (!scenes || scenes.length === 0) return [];
  const hasExplicit = scenes.some((s) => typeof s.chapterIndex === 'number' && s.chapterIndex > 0);
  const chapters: StoryChapter[] = [];

  if (hasExplicit) {
    let lastChap = -1;
    scenes.forEach((sc, idx) => {
      const ci = sc.chapterIndex && sc.chapterIndex > 0 ? sc.chapterIndex : 1;
      if (ci !== lastChap) {
        chapters.push({
          index: ci,
          title: sc.chapterTitle?.trim() || sc.title || `Bab ${ci}`,
          startSceneIndex: idx,
          sceneCount: 1,
        });
        lastChap = ci;
      } else {
        chapters[chapters.length - 1].sceneCount += 1;
      }
    });
    return chapters;
  }

  // Fallback automatic grouping: ~4 scenes per chapter for long films, 1 chapter for short films
  const batchSizes =
    scenes.length <= 5 ? [scenes.length] : getBatchPlan(scenes.length, MAX_BATCH_SCENES);
  let cursor = 0;
  batchSizes.forEach((count, bi) => {
    const first = scenes[cursor];
    chapters.push({
      index: bi + 1,
      title: first?.chapterTitle?.trim() || first?.title || `Bab ${bi + 1}`,
      startSceneIndex: cursor,
      sceneCount: count,
    });
    cursor += count;
  });
  return chapters;
}

/**
 * Splits a movie scene count into sequential chapter batches so Gemini generates
 * fast, coherent, non-truncated scripts even for full 5-minute episodes.
 */
export function getBatchPlan(
  totalScenes: number,
  maxPerBatch: number = MAX_BATCH_SCENES
): number[] {
  const safeTotal = Math.max(1, Math.min(MAX_MOVIE_SCENES, Math.round(totalScenes)));
  const safeBatch = Math.max(1, Math.round(maxPerBatch));
  const batches: number[] = [];
  let remaining = safeTotal;
  while (remaining > 0) {
    const take = Math.min(safeBatch, remaining);
    batches.push(take);
    remaining -= take;
  }
  return batches;
}

/**
 * Rough duration estimate in seconds for previewing preset lengths.
 */
export function estimateMovieDurationSec(
  sceneCount: number,
  turnsPerScene: number,
  avgTurnSec = 3.15
): number {
  const perScene = 0.48 + turnsPerScene * (avgTurnSec + 0.28) + 0.65;
  return Math.round(sceneCount * perScene + 7.0); // includes intro & outro credits
}

/**
 * Returns whether more scenes can be appended without exceeding the 5-minute cap.
 */
export function canExtendMovie(currentSceneCount: number, currentDurationSec: number): boolean {
  return currentSceneCount < MAX_MOVIE_SCENES && currentDurationSec < MAX_MOVIE_DURATION_SEC - 10;
}

/**
 * Computes how many continuation scenes to append (capped to keep total <= 18 scenes).
 */
export function getRecommendedExtendCount(
  currentSceneCount: number,
  currentDurationSec: number
): number {
  const remainingScenes = MAX_MOVIE_SCENES - currentSceneCount;
  if (remainingScenes <= 0 || currentDurationSec >= MAX_MOVIE_DURATION_SEC - 10) return 0;
  const remainingSec = Math.max(0, MAX_MOVIE_DURATION_SEC - currentDurationSec);
  const byTime = Math.max(1, Math.floor(remainingSec / 18));
  return Math.max(1, Math.min(3, remainingScenes, byTime));
}
