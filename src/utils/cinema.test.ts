import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActorBlocking,
  getEmotionFxConfig,
  resolveSceneWeather,
  selectReactionTargetActor,
} from './cinema.ts';
import {
  getSceneEffectiveDuration,
  getSceneStartOffset,
  getTotalDuration,
  MOVIE_INTRO_SEC,
  MOVIE_OUTRO_SEC,
  resolveTimelineCursor,
} from './timeline.ts';
import type { DialogueTurn, SceneActorState, StoryScene } from '../types/story.ts';

const sampleCast: SceneActorState[] = [
  { characterId: 'c1', x: -1.8, z: 0.2, scale: 1, facing: 1, action: 'wave', mood: 'happy' },
  { characterId: 'c2', x: 0.0, z: 0.2, scale: 1, facing: 1, action: 'talk', mood: 'happy' },
  { characterId: 'c3', x: 1.9, z: 0.2, scale: 1, facing: -1, action: 'idle', mood: 'curious' },
];

const sampleTurn: DialogueTurn = {
  id: 't1',
  characterId: 'c1',
  speakerName: 'Budi',
  text: 'Wah lihat itu bintang jatuh!',
  emotion: 'surprised',
  action: 'jump',
  sfx: 'gasp',
  durationSec: 2.6,
};

function makeScene(overrides?: Partial<StoryScene>): StoryScene {
  return {
    id: 's1',
    index: 0,
    title: 'Adegan Satu',
    narration: '',
    dialogues: [sampleTurn],
    environment: 'village',
    timeOfDay: 'morning',
    camera: 'establishing',
    prop: 'none',
    durationSec: 4,
    musicMood: 'cheerful',
    transition: 'iris',
    introSfx: 'none',
    charScript: '',
    cast: sampleCast,
    ...overrides,
  };
}

test('resolveSceneWeather picks smart defaults and respects explicit overrides', () => {
  assert.equal(resolveSceneWeather('auto', 'village', 'morning'), 'clear');
  assert.equal(resolveSceneWeather('auto', 'forest', 'afternoon'), 'petals');
  assert.equal(resolveSceneWeather('auto', 'meadow', 'morning'), 'petals');
  assert.equal(resolveSceneWeather('auto', 'village', 'night'), 'fireflies');
  assert.equal(resolveSceneWeather('auto', 'night_sky', 'sunset'), 'fireflies');
  assert.equal(resolveSceneWeather('rain', 'village', 'morning'), 'rain');
  assert.equal(resolveSceneWeather('clear', 'forest', 'night'), 'clear');
});

test('computeActorBlocking animates walk-in entrance, speaker lean-in, and listener recoil', () => {
  const walkIn = computeActorBlocking({
    actor: sampleCast[0],
    actorIndex: 0,
    sceneLocalTime: 0.2,
    isPlaying: true,
    isActiveSpeaker: false,
    activeTurn: null,
    activeTurnLocalTime: 0,
    speakerX: null,
  });
  assert.equal(walkIn.isEntering, true);
  assert.ok(walkIn.dx < -0.1, 'Left actor should enter from the left side');

  const speaker = computeActorBlocking({
    actor: sampleCast[0],
    actorIndex: 0,
    sceneLocalTime: 2.0,
    isPlaying: true,
    isActiveSpeaker: true,
    activeTurn: sampleTurn,
    activeTurnLocalTime: 0.2,
    speakerX: sampleCast[0].x,
  });
  assert.ok(speaker.dz > 0.05, 'Active speaker should step subtly forward');
  assert.ok(speaker.hopY > 0.05, 'Surprised speaker should hop on line start');

  const listener = computeActorBlocking({
    actor: sampleCast[1],
    actorIndex: 1,
    sceneLocalTime: 2.0,
    isPlaying: true,
    isActiveSpeaker: false,
    activeTurn: sampleTurn,
    activeTurnLocalTime: 0.2,
    speakerX: sampleCast[0].x,
  });
  assert.ok(listener.dx > 0.05, 'Listener to the right should recoil slightly away');
  assert.ok(listener.hopY > 0.05, 'Listener should bounce slightly on surprise');
});

test('selectReactionTargetActor triggers near tail of surprised/laugh turns and picks nearest listener', () => {
  // Too early in turn
  assert.equal(selectReactionTargetActor(sampleCast, sampleTurn, 0.5, 2.6), null);

  // Too short turn
  assert.equal(selectReactionTargetActor(sampleCast, sampleTurn, 1.4, 1.8), null);

  // Inside reaction window: speaker is c1 (-1.8), nearest listener is c2 (0.0)
  const target = selectReactionTargetActor(sampleCast, sampleTurn, 2.1, 2.6);
  assert.equal(target?.characterId, 'c2');

  // Non-reaction emotion returns null
  const calmTurn: DialogueTurn = { ...sampleTurn, emotion: 'happy' };
  assert.equal(selectReactionTargetActor(sampleCast, calmTurn, 2.1, 2.6), null);
});

test('getEmotionFxConfig maps emotions to distinct comic FX badges', () => {
  assert.equal(getEmotionFxConfig('surprised').kind, 'burst');
  assert.equal(getEmotionFxConfig('curious').kind, 'question');
  assert.equal(getEmotionFxConfig('excited').kind, 'sparkle');
  assert.equal(getEmotionFxConfig('laugh').kind, 'heart');
  assert.equal(getEmotionFxConfig('sad').kind, 'sweat');
});

test('timeline honors pauseAfterSec and intro/outro credit phases', () => {
  const noPause = makeScene({
    dialogues: [
      { ...sampleTurn, id: 't1', pauseAfterSec: 0 },
      { ...sampleTurn, id: 't2', pauseAfterSec: 0 },
    ],
  });
  const withPause = makeScene({
    dialogues: [
      { ...sampleTurn, id: 't1', pauseAfterSec: 1.0 },
      { ...sampleTurn, id: 't2', pauseAfterSec: 0 },
    ],
  });
  const d0 = getSceneEffectiveDuration(noPause);
  const d1 = getSceneEffectiveDuration(withPause);
  assert.ok(Math.abs(d1 - d0 - 1.0) < 0.05, 'pauseAfterSec should extend scene duration by ~1.0s');

  const scenes = [noPause, makeScene({ id: 's2' })];
  const baseTotal = getTotalDuration(scenes, { includeCredits: false });
  const creditsTotal = getTotalDuration(scenes, { includeCredits: true });
  assert.ok(
    Math.abs(creditsTotal - (baseTotal + MOVIE_INTRO_SEC + MOVIE_OUTRO_SEC)) < 0.05,
    'includeCredits should add MOVIE_INTRO_SEC + MOVIE_OUTRO_SEC'
  );

  assert.equal(
    getSceneStartOffset(scenes, 0, { includeCredits: true }),
    Number(MOVIE_INTRO_SEC.toFixed(2))
  );

  const introCur = resolveTimelineCursor(scenes, 0.5, 30, { includeCredits: true });
  assert.equal(introCur.phase, 'intro');
  assert.ok(introCur.introProgress > 0 && introCur.introProgress < 1);

  const midCur = resolveTimelineCursor(scenes, MOVIE_INTRO_SEC + 1.0, 30, { includeCredits: true });
  assert.equal(midCur.phase, 'scene');
  assert.equal(midCur.sceneIndex, 0);

  const outroCur = resolveTimelineCursor(scenes, creditsTotal - 1.0, 30, { includeCredits: true });
  assert.equal(outroCur.phase, 'outro');
  assert.ok(outroCur.outroProgress > 0 && outroCur.outroProgress < 1);
});
