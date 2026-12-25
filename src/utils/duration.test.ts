import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutoChapters,
  canExtendMovie,
  DURATION_PRESETS,
  estimateMovieDurationSec,
  getBatchPlan,
  getRecommendedExtendCount,
  MAX_MOVIE_DURATION_SEC,
  MAX_MOVIE_SCENES,
} from './duration.ts';
import type { StoryScene } from '../types/story.ts';

function stubScene(idx: number, overrides?: Partial<StoryScene>): StoryScene {
  return {
    id: `sc-${idx}`,
    index: idx,
    title: `Adegan ${idx + 1}`,
    environment: 'village',
    timeOfDay: 'morning',
    camera: 'establishing',
    durationSec: 15,
    musicMood: 'cheerful',
    transition: 'iris',
    introSfx: 'none',
    prop: 'none',
    charScript: '',
    cast: [],
    dialogues: [],
    ...overrides,
  };
}

test('DURATION_PRESETS covers 1 to 5 minutes with accurate chapter counts', () => {
  const fiveMin = DURATION_PRESETS.find((p) => p.id === '5m');
  assert.ok(fiveMin, '5m preset should exist');
  assert.equal(fiveMin.sceneCount, 16);
  assert.equal(fiveMin.chapterCount, 4);
  const est = estimateMovieDurationSec(fiveMin.sceneCount, fiveMin.turnsPerScene);
  assert.ok(est >= 270 && est <= 325, `5m estimate should be around 5 min, got ${est}s`);
});

test('getBatchPlan splits long movies into coherent <= 4 scene chapters', () => {
  assert.deepEqual(getBatchPlan(4, 4), [4]);
  assert.deepEqual(getBatchPlan(7, 4), [4, 3]);
  assert.deepEqual(getBatchPlan(10, 4), [4, 4, 2]);
  assert.deepEqual(getBatchPlan(16, 4), [4, 4, 4, 4]);
  assert.deepEqual(getBatchPlan(99, 4), [4, 4, 4, 4, 2]); // clamped to MAX_MOVIE_SCENES (18)
});

test('buildAutoChapters preserves explicit chapterIndex and auto-groups legacy long movies', () => {
  const explicit = [
    stubScene(0, { chapterIndex: 1, chapterTitle: 'Awal' }),
    stubScene(1, { chapterIndex: 1, chapterTitle: 'Awal' }),
    stubScene(2, { chapterIndex: 2, chapterTitle: 'Puncak' }),
    stubScene(3, { chapterIndex: 2, chapterTitle: 'Puncak' }),
  ];
  const chExp = buildAutoChapters(explicit);
  assert.equal(chExp.length, 2);
  assert.equal(chExp[0].title, 'Awal');
  assert.equal(chExp[0].sceneCount, 2);
  assert.equal(chExp[1].startSceneIndex, 2);

  // Short legacy film -> 1 chapter
  assert.equal(buildAutoChapters([0, 1, 2, 3].map((i) => stubScene(i))).length, 1);

  // Long legacy film -> auto 4-scene chapters
  const longLegacy = Array.from({ length: 10 }, (_, i) => stubScene(i));
  const chAuto = buildAutoChapters(longLegacy);
  assert.equal(chAuto.length, 3);
  assert.deepEqual(
    chAuto.map((c) => c.sceneCount),
    [4, 4, 2]
  );
});

test('extend helpers respect the 5-minute / 18-scene cap', () => {
  assert.equal(canExtendMovie(4, 52), true);
  assert.equal(canExtendMovie(MAX_MOVIE_SCENES, 240), false);
  assert.equal(canExtendMovie(12, MAX_MOVIE_DURATION_SEC - 5), false);
  assert.equal(getRecommendedExtendCount(4, 52), 3);
  assert.equal(getRecommendedExtendCount(17, 260), 1);
  assert.equal(getRecommendedExtendCount(18, 280), 0);
});
