import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActorBlocking,
  computeDynamicFacing,
  getEmotionFxConfig,
  resolveApproachTarget,
  resolveScenePropState,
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

test('resolveScenePropState replays turns, handles mid-air handoffs, stage placement, and none prop', () => {
  const noPropScene = makeScene({ prop: 'none', propHolderId: 'c1' });
  assert.deepEqual(resolveScenePropState(noPropScene, 0, 1.0, 3.0), {
    holderId: null,
    handoff: null,
  });

  const handoffScene = makeScene({
    prop: 'crown',
    propHolderId: 'c1',
    dialogues: [
      { ...sampleTurn, id: 't1', characterId: 'c1', handoffPropToId: 'c2', durationSec: 4.0 },
      { ...sampleTurn, id: 't2', characterId: 'c2', handoffPropToId: 'stage', durationSec: 4.0 },
      { ...sampleTurn, id: 't3', characterId: 'c3', handoffPropToId: 'c3', durationSec: 4.0 },
    ],
  });

  // Before turn 0 starts -> resting holder c1
  assert.deepEqual(resolveScenePropState(handoffScene, -1, 0, 4.0), {
    holderId: 'c1',
    handoff: null,
  });

  // Turn 0 early -> still c1
  assert.deepEqual(resolveScenePropState(handoffScene, 0, 0.2, 4.0), {
    holderId: 'c1',
    handoff: null,
  });

  // Turn 0 mid-air (startSec=0.9, endSec=3.12)
  const mid = resolveScenePropState(handoffScene, 0, 2.0, 4.0);
  assert.equal(mid.holderId, null);
  assert.equal(mid.handoff?.fromId, 'c1');
  assert.equal(mid.handoff?.toId, 'c2');
  assert.ok(mid.handoff && mid.handoff.progress > 0 && mid.handoff.progress < 1);

  // Turn 0 completed -> c2 holds crown
  assert.deepEqual(resolveScenePropState(handoffScene, 0, 3.6, 4.0), {
    holderId: 'c2',
    handoff: null,
  });

  // Turn 1 replays t1 -> starts with c2, ends on stage
  assert.deepEqual(resolveScenePropState(handoffScene, 1, 0.1, 4.0), {
    holderId: 'c2',
    handoff: null,
  });
  const toStage = resolveScenePropState(handoffScene, 1, 2.0, 4.0);
  assert.equal(toStage.handoff?.fromId, 'c2');
  assert.equal(toStage.handoff?.toId, 'stage');
  assert.deepEqual(resolveScenePropState(handoffScene, 1, 3.8, 4.0), {
    holderId: 'stage',
    handoff: null,
  });

  // Turn 2 picks up from stage to c3
  const pickup = resolveScenePropState(handoffScene, 2, 2.0, 4.0);
  assert.equal(pickup.handoff?.fromId, 'stage');
  assert.equal(pickup.handoff?.toId, 'c3');
  assert.deepEqual(resolveScenePropState(handoffScene, 2, 3.8, 4.0), {
    holderId: 'c3',
    handoff: null,
  });
});

test('resolveApproachTarget respects handoff priority, explicit target, stay mode, previous speaker, and nearest fallback', () => {
  // Forced handoff overrides explicit approachTargetId and stay
  const forced = resolveApproachTarget(
    sampleCast,
    { ...sampleTurn, characterId: 'c1', approachTargetId: 'stay' },
    'c2',
    'c3'
  );
  assert.equal(forced.targetActor?.characterId, 'c3');
  assert.equal(forced.isForcedHandoff, true);
  assert.equal(forced.allowWalk, true);

  // Explicit approach target
  const explicit = resolveApproachTarget(
    sampleCast,
    { ...sampleTurn, characterId: 'c1', approachTargetId: 'c3' },
    'c2',
    null
  );
  assert.equal(explicit.targetActor?.characterId, 'c3');
  assert.equal(explicit.isForcedHandoff, false);
  assert.equal(explicit.allowWalk, true);

  // Stay mode disables walking while keeping look target
  const stay = resolveApproachTarget(
    sampleCast,
    { ...sampleTurn, characterId: 'c1', approachTargetId: 'stay' },
    'c3',
    null
  );
  assert.equal(stay.targetActor?.characterId, 'c3');
  assert.equal(stay.allowWalk, false);

  // Previous speaker preferred over nearest
  const prev = resolveApproachTarget(
    sampleCast,
    { ...sampleTurn, characterId: 'c1' },
    'c3',
    null
  );
  assert.equal(prev.targetActor?.characterId, 'c3');
  assert.equal(prev.allowWalk, true);

  // Nearest listener fallback when no previous speaker
  const nearest = resolveApproachTarget(
    sampleCast,
    { ...sampleTurn, characterId: 'c1' },
    null,
    null
  );
  assert.equal(nearest.targetActor?.characterId, 'c2');
  assert.equal(nearest.allowWalk, true);
});

test('computeActorBlocking handles automatic walking approach, forced handoff closing gap, and receiver catch hop', () => {
  const farCast: SceneActorState[] = [
    { characterId: 'giver', x: -2.4, z: 0.2, scale: 1, facing: 1, action: 'idle', mood: 'happy' },
    { characterId: 'recv', x: 2.2, z: 0.2, scale: 1, facing: -1, action: 'idle', mood: 'happy' },
  ];

  // Mid-walk automatic approach
  const walking = computeActorBlocking({
    actor: farCast[0],
    actorIndex: 0,
    sceneLocalTime: 2.5,
    isPlaying: true,
    isActiveSpeaker: true,
    activeTurn: { ...sampleTurn, characterId: 'giver', emotion: 'happy' },
    activeTurnLocalTime: 0.35,
    speakerX: farCast[0].x,
    approachTargetX: farCast[1].x,
    allowApproach: true,
    isForcedHandoff: false,
    activeTurnDuration: 3.5,
  });
  assert.equal(walking.isApproaching, true);
  assert.ok(walking.dx > 0.2, 'Speaker should walk right toward distant listener');

  // Forced handoff closes in closer than normal approach
  const normalSettled = computeActorBlocking({
    actor: farCast[0],
    actorIndex: 0,
    sceneLocalTime: 3.5,
    isPlaying: true,
    isActiveSpeaker: true,
    activeTurn: { ...sampleTurn, characterId: 'giver', emotion: 'happy' },
    activeTurnLocalTime: 1.5,
    speakerX: farCast[0].x,
    approachTargetX: farCast[1].x,
    allowApproach: true,
    isForcedHandoff: false,
    activeTurnDuration: 3.5,
  });
  const handoffSettled = computeActorBlocking({
    actor: farCast[0],
    actorIndex: 0,
    sceneLocalTime: 3.5,
    isPlaying: true,
    isActiveSpeaker: true,
    activeTurn: { ...sampleTurn, characterId: 'giver', emotion: 'happy' },
    activeTurnLocalTime: 1.5,
    speakerX: farCast[0].x,
    approachTargetX: farCast[1].x,
    allowApproach: true,
    isForcedHandoff: true,
    handoffProgress: 0.3,
    activeTurnDuration: 3.5,
  });
  assert.ok(
    handoffSettled.dx > normalSettled.dx,
    'Forced handoff should bring giver closer than normal talk'
  );
  assert.ok(handoffSettled.headTiltBoost > 0, 'Giver should tilt head slightly during handoff');

  // Receiver steps toward giver and hops on catch
  const receiverCatch = computeActorBlocking({
    actor: farCast[1],
    actorIndex: 1,
    sceneLocalTime: 3.5,
    isPlaying: true,
    isActiveSpeaker: false,
    activeTurn: { ...sampleTurn, characterId: 'giver', emotion: 'happy' },
    activeTurnLocalTime: 2.8,
    speakerX: farCast[0].x,
    isHandoffReceiver: true,
    handoffProgress: 0.86,
    activeTurnDuration: 3.5,
  });
  assert.ok(receiverCatch.dx < -0.1, 'Receiver should step left toward giver');
  assert.ok(receiverCatch.hopY > 0.05, 'Receiver should hop joyfully on prop catch');
});

test('computeDynamicFacing turns characters toward focus and applies expressive head tilts', () => {
  // Speaker turns toward focus target on the left
  const speakerLeft = computeDynamicFacing({
    actor: { ...sampleCast[2], facing: 1 },
    actorWorldX: 1.8,
    isActiveSpeaker: true,
    speakerWorldX: 1.8,
    focusTargetX: -1.2,
    emotion: 'curious',
    isHandoffParticipant: false,
    isPlaying: true,
    turnLocalTime: 0.4,
  });
  assert.equal(speakerLeft.facing, -1);
  assert.ok(speakerLeft.headTiltBoost > 0.1, 'Curious speaker should tilt head expressively');

  // Listener turns toward speaker and snaps head tilt at turn start
  const listenerStart = computeDynamicFacing({
    actor: { ...sampleCast[0], facing: -1 },
    actorWorldX: -1.5,
    isActiveSpeaker: false,
    speakerWorldX: 1.5,
    focusTargetX: null,
    emotion: 'surprised',
    isHandoffParticipant: true,
    isPlaying: true,
    turnLocalTime: 0.08,
  });
  assert.equal(listenerStart.facing, 1);
  assert.ok(listenerStart.headTiltBoost !== 0, 'Handoff listener should show head-tilt impulse');

  // Proud speaker gets slight chin-up tilt
  const proud = computeDynamicFacing({
    actor: sampleCast[0],
    actorWorldX: -1.0,
    isActiveSpeaker: true,
    speakerWorldX: -1.0,
    focusTargetX: 1.0,
    emotion: 'proud',
    isHandoffParticipant: false,
    isPlaying: true,
    turnLocalTime: 0.5,
  });
  assert.equal(proud.facing, 1);
  assert.ok(proud.headTiltBoost < 0, 'Proud speaker should tilt head back slightly');
});

