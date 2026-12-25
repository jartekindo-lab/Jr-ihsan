import type {
  DialogueEmotion,
  DialogueTurn,
  EnvironmentTheme,
  SceneActorState,
  SceneWeather,
  StoryScene,
  TimeOfDay,
} from '../types/story';

export type ResolvedWeather = 'clear' | 'petals' | 'fireflies' | 'rain';

/**
 * Resolves the effective atmospheric weather effect for a scene.
 */
export function resolveSceneWeather(
  weather: SceneWeather | undefined,
  environment: EnvironmentTheme,
  timeOfDay: TimeOfDay
): ResolvedWeather {
  if (weather && weather !== 'auto') return weather;
  if (environment === 'house' || environment === 'classroom' || environment === 'castle') {
    return 'clear';
  }
  if (environment === 'cave') return 'fireflies';
  if (timeOfDay === 'night' || environment === 'night_sky') return 'fireflies';
  if (environment === 'forest' || environment === 'meadow') return 'petals';
  return 'clear';
}

export interface ActorBlockingOffset {
  dx: number;
  dz: number;
  hopY: number;
  isEntering: boolean;
  isApproaching: boolean;
  isHandoffReceiver: boolean;
  headTiltBoost: number;
}

export interface PropHandoffState {
  fromId: string | 'stage';
  toId: string | 'stage';
  progress: number; // 0..1 while traveling mid-air
}

export interface ScenePropState {
  holderId: string | 'stage' | null;
  handoff: PropHandoffState | null;
}

export const HANDOFF_START_RATIO = 0.28;
export const HANDOFF_END_RATIO = 0.78;

/**
 * Smooth ease-out cubic helper.
 */
export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Smooth ease-in-out quadratic helper for graceful mid-turn movement.
 */
export function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function normalizeHolderForCast(
  rawHolder: string | undefined,
  cast: SceneActorState[]
): string | 'stage' {
  if (!rawHolder || rawHolder === 'stage') return 'stage';
  return cast.some((a) => a.characterId === rawHolder) ? rawHolder : 'stage';
}

/**
 * Deterministically resolves who holds the scene prop at any exact moment of playback,
 * including smooth mid-turn parabolic handoffs between characters (or to/from the 3D stage).
 */
export function resolveScenePropState(
  scene: Pick<StoryScene, 'prop' | 'propHolderId' | 'cast' | 'dialogues'>,
  activeTurnIndex: number,
  activeTurnLocalTime: number,
  activeTurnDuration: number
): ScenePropState {
  if (!scene.prop || scene.prop === 'none') {
    return { holderId: null, handoff: null };
  }

  let currentHolder: string | 'stage' = normalizeHolderForCast(scene.propHolderId, scene.cast);
  const turns = scene.dialogues || [];
  const limit = activeTurnIndex < 0 ? -1 : Math.min(activeTurnIndex, turns.length - 1);

  // Replay completed turns before the active turn so scrubbing/seeking stays 100% consistent
  for (let i = 0; i < limit; i++) {
    const t = turns[i];
    if (!t?.handoffPropToId) continue;
    const nextHolder = normalizeHolderForCast(t.handoffPropToId, scene.cast);
    currentHolder = nextHolder;
  }

  if (limit >= 0 && limit === activeTurnIndex) {
    const activeTurn = turns[limit];
    if (activeTurn?.handoffPropToId) {
      const targetHolder = normalizeHolderForCast(activeTurn.handoffPropToId, scene.cast);
      if (targetHolder !== currentHolder) {
        const dur = Math.max(1.2, activeTurnDuration || activeTurn.durationSec || 2.6);
        const startSec = Math.min(0.9, dur * HANDOFF_START_RATIO);
        const endSec = Math.max(startSec + 0.45, Math.min(dur - 0.18, dur * HANDOFF_END_RATIO));

        if (activeTurnLocalTime < startSec) {
          return { holderId: currentHolder, handoff: null };
        }
        if (activeTurnLocalTime >= endSec) {
          return { holderId: targetHolder, handoff: null };
        }
        const progress = Math.max(
          0,
          Math.min(1, (activeTurnLocalTime - startSec) / Math.max(0.1, endSec - startSec))
        );
        return {
          holderId: null,
          handoff: { fromId: currentHolder, toId: targetHolder, progress },
        };
      }
    }
  }

  return { holderId: currentHolder, handoff: null };
}

/**
 * Picks who the speaking character should walk closer to / look toward.
 * Prioritizes: explicit handoff target -> explicit approachTargetId -> previous speaker -> nearest listener.
 */
export function resolveApproachTarget(
  cast: SceneActorState[],
  activeTurn: DialogueTurn | null,
  previousSpeakerId: string | null,
  handoffTargetId?: string | 'stage' | null
): { targetActor: SceneActorState | null; isForcedHandoff: boolean; allowWalk: boolean } {
  if (!activeTurn || cast.length < 2) {
    return { targetActor: null, isForcedHandoff: false, allowWalk: false };
  }

  const speaker = cast.find((a) => a.characterId === activeTurn.characterId);
  const listeners = cast.filter((a) => a.characterId !== activeTurn.characterId);
  if (listeners.length === 0) {
    return { targetActor: null, isForcedHandoff: false, allowWalk: false };
  }

  if (handoffTargetId && handoffTargetId !== 'stage' && handoffTargetId !== activeTurn.characterId) {
    const match = listeners.find((a) => a.characterId === handoffTargetId);
    if (match) return { targetActor: match, isForcedHandoff: true, allowWalk: true };
  }

  const mode = activeTurn.approachTargetId;
  if (mode === 'stay') {
    const look =
      (previousSpeakerId && listeners.find((a) => a.characterId === previousSpeakerId)) ||
      (speaker
        ? listeners.reduce((best, curr) =>
            Math.abs(curr.x - speaker.x) < Math.abs(best.x - speaker.x) ? curr : best
          )
        : listeners[0]);
    return { targetActor: look, isForcedHandoff: false, allowWalk: false };
  }

  if (mode && mode !== 'auto') {
    const explicit = listeners.find((a) => a.characterId === mode);
    if (explicit) return { targetActor: explicit, isForcedHandoff: false, allowWalk: true };
  }

  if (previousSpeakerId) {
    const prev = listeners.find((a) => a.characterId === previousSpeakerId);
    if (prev) return { targetActor: prev, isForcedHandoff: false, allowWalk: true };
  }

  const nearest = speaker
    ? listeners.reduce((best, curr) =>
        Math.abs(curr.x - speaker.x) < Math.abs(best.x - speaker.x) ? curr : best
      )
    : listeners[0];
  return { targetActor: nearest, isForcedHandoff: false, allowWalk: true };
}

/**
 * Computes expressive facing direction & subtle head-tilt anticipation toward the focus point
 * (speaker, approach target, or active mid-air prop handoff).
 */
export function computeDynamicFacing(params: {
  actor: SceneActorState;
  actorWorldX: number;
  isActiveSpeaker: boolean;
  speakerWorldX: number | null;
  focusTargetX: number | null;
  emotion: DialogueEmotion | null;
  isHandoffParticipant: boolean;
  isPlaying: boolean;
  turnLocalTime: number;
}): { facing: 1 | -1; headTiltBoost: number } {
  const {
    actor,
    actorWorldX,
    isActiveSpeaker,
    speakerWorldX,
    focusTargetX,
    emotion,
    isHandoffParticipant,
    isPlaying,
    turnLocalTime,
  } = params;

  let facing: 1 | -1 = actor.facing === -1 ? -1 : 1;
  const targetX = isActiveSpeaker
    ? focusTargetX
    : isHandoffParticipant && focusTargetX !== null
      ? focusTargetX
      : speakerWorldX;

  if (targetX !== null && Math.abs(targetX - actorWorldX) > 0.22) {
    facing = targetX > actorWorldX ? 1 : -1;
  }

  // Expressive head-turn tilt / glance impulse
  let headTiltBoost = 0;
  if (isPlaying) {
    if (isActiveSpeaker) {
      if (emotion === 'curious') headTiltBoost = 0.14;
      else if (emotion === 'proud') headTiltBoost = -0.1;
      else if (emotion === 'excited' || emotion === 'laugh') headTiltBoost = -0.07;
      else if (emotion === 'sad') headTiltBoost = 0.16;
    } else if (speakerWorldX !== null) {
      // Quick expressive head-turn impulse when someone new starts speaking
      const snap = Math.max(0, 1 - turnLocalTime / 0.38);
      if (emotion === 'curious') headTiltBoost = 0.1 + snap * 0.08;
      else if (emotion === 'surprised') headTiltBoost = -0.08 * snap;
      else headTiltBoost = 0.06 * snap;
    }
    if (isHandoffParticipant) {
      headTiltBoost += 0.07;
    }
  }

  return { facing, headTiltBoost };
}

/**
 * Computes live stage blocking (walk-in entrance, automatic approach toward listener,
 * handoff stepping/catch hop, speaker lean-in, and comic reaction hop/recoil).
 */
export function computeActorBlocking(params: {
  actor: SceneActorState;
  actorIndex: number;
  sceneLocalTime: number;
  isPlaying: boolean;
  isActiveSpeaker: boolean;
  activeTurn: DialogueTurn | null;
  activeTurnLocalTime: number;
  speakerX: number | null;
  approachTargetX?: number | null;
  allowApproach?: boolean;
  isForcedHandoff?: boolean;
  isHandoffReceiver?: boolean;
  handoffProgress?: number | null;
  activeTurnDuration?: number;
}): ActorBlockingOffset {
  const {
    actor,
    actorIndex,
    sceneLocalTime,
    isPlaying,
    isActiveSpeaker,
    activeTurn,
    activeTurnLocalTime,
    speakerX,
    approachTargetX = null,
    allowApproach = false,
    isForcedHandoff = false,
    isHandoffReceiver = false,
    handoffProgress = null,
    activeTurnDuration = 2.6,
  } = params;

  let dx = 0;
  let dz = 0;
  let hopY = 0;
  let isEntering = false;
  let isApproaching = false;
  let headTiltBoost = 0;

  // 1. Walk-in entrance choreography during first 0.9s of each playing scene
  if (isPlaying && sceneLocalTime < 0.95) {
    const delay = actorIndex * 0.08;
    const rawP = (sceneLocalTime - delay) / 0.72;
    if (rawP < 1) {
      isEntering = rawP > 0;
      const eased = easeOutCubic(Math.max(0, rawP));
      const sideSign = actor.x < 0 ? -1 : 1;
      dx += sideSign * (1 - eased) * 1.15;
      hopY += Math.abs(Math.sin(Math.max(0, rawP) * Math.PI * 3)) * 0.06 * (1 - eased);
    }
  }

  // 2. Active speaker steps forward & optionally walks closer to listener / handoff recipient
  if (isPlaying && isActiveSpeaker && activeTurn) {
    const leanIn = easeOutCubic(Math.min(1, activeTurnLocalTime / 0.35));
    dz += leanIn * 0.14;

    let walkedTowardTarget = false;
    if (allowApproach && approachTargetX !== null) {
      const dist = approachTargetX - actor.x;
      const absDist = Math.abs(dist);
      const minComfortGap = isForcedHandoff ? 0.98 : 1.35;
      const triggerGap = isForcedHandoff ? 1.18 : 1.85;
      if (absDist > triggerGap) {
        const travelMax = Math.min(isForcedHandoff ? 2.4 : 1.35, Math.max(0, absDist - minComfortGap));
        if (travelMax > 0.12) {
          walkedTowardTarget = true;
          const walkDur = Math.min(0.85, Math.max(0.42, activeTurnDuration * 0.34));
          const wp = Math.max(0, Math.min(1, activeTurnLocalTime / walkDur));
          const easedWalk = easeInOutQuad(wp);
          dx += Math.sign(dist) * travelMax * easedWalk;
          if (wp > 0 && wp < 0.96) {
            isApproaching = true;
            hopY += Math.abs(Math.sin(wp * Math.PI * 3)) * 0.045;
          }
        }
      }
    }

    if (!walkedTowardTarget && speakerX !== null && Math.abs(actor.x) > 0.4) {
      dx += (actor.x > 0 ? -0.1 : 0.1) * leanIn;
    }

    if (activeTurn.emotion === 'surprised' || activeTurn.emotion === 'excited') {
      const pop = Math.max(0, 1 - activeTurnLocalTime / 0.42);
      hopY += Math.sin(pop * Math.PI) * 0.22;
    }
    if (isForcedHandoff && handoffProgress !== null && handoffProgress < 0.5) {
      headTiltBoost = 0.08;
    }
  }

  // 3. Handoff receiver steps slightly closer and hops joyfully on catch
  if (isPlaying && isHandoffReceiver && activeTurn && speakerX !== null) {
    const towardGiver = speakerX < actor.x ? -1 : 1;
    const stepP = easeOutCubic(Math.min(1, activeTurnLocalTime / 0.48));
    dx += towardGiver * 0.26 * stepP;
    dz += 0.1 * stepP;
    if (handoffProgress !== null && handoffProgress > 0.72) {
      const catchP = (handoffProgress - 0.72) / 0.28;
      hopY += Math.sin(catchP * Math.PI) * 0.12;
    }
    headTiltBoost = 0.1;
  }

  // 4. Listeners recoil slightly or bounce with excitement when reacting
  if (isPlaying && !isActiveSpeaker && !isHandoffReceiver && activeTurn && activeTurnLocalTime < 0.45) {
    const p = activeTurnLocalTime / 0.45;
    if (activeTurn.emotion === 'surprised') {
      const away = speakerX !== null && actor.x < speakerX ? -1 : 1;
      dx += away * Math.sin(p * Math.PI) * 0.14;
      hopY += Math.sin(p * Math.PI) * 0.12;
    } else if (activeTurn.emotion === 'laugh') {
      hopY += Math.abs(Math.sin(p * Math.PI * 2)) * 0.07;
    }
  }

  return {
    dx,
    dz,
    hopY,
    isEntering,
    isApproaching,
    isHandoffReceiver,
    headTiltBoost,
  };
}

/**
 * Determines whether the cinema camera should perform a quick listener reaction shot
 * near the tail of a surprised/laugh dialogue beat.
 */
export function selectReactionTargetActor(
  cast: SceneActorState[],
  activeTurn: DialogueTurn | null,
  activeTurnLocalTime: number,
  activeTurnDuration: number
): SceneActorState | null {
  if (!activeTurn || cast.length < 2) return null;
  const eligibleEmotion =
    activeTurn.emotion === 'surprised' || activeTurn.emotion === 'laugh';
  if (!eligibleEmotion || activeTurnDuration < 2.1) return null;

  // Trigger a brief 0.7s reaction cut near the end of the line
  const reactStart = activeTurnDuration - 0.85;
  const reactEnd = activeTurnDuration - 0.15;
  if (activeTurnLocalTime < reactStart || activeTurnLocalTime > reactEnd) return null;

  const speaker = cast.find((a) => a.characterId === activeTurn.characterId);
  const listeners = cast.filter((a) => a.characterId !== activeTurn.characterId);
  if (listeners.length === 0) return null;

  // Pick nearest listener to the speaker for natural 180-degree eye-line cut
  if (!speaker) return listeners[0];
  return listeners.reduce((best, curr) =>
    Math.abs(curr.x - speaker.x) < Math.abs(best.x - speaker.x) ? curr : best
  );
}

/**
 * Returns a short comic emotion badge symbol & accent color for FX rendering.
 */
export function getEmotionFxConfig(emotion: DialogueEmotion): {
  kind: 'burst' | 'question' | 'sparkle' | 'heart' | 'sweat' | 'none';
  color: string;
} {
  switch (emotion) {
    case 'surprised':
      return { kind: 'burst', color: '#ef4444' };
    case 'curious':
      return { kind: 'question', color: '#3b82f6' };
    case 'excited':
    case 'proud':
      return { kind: 'sparkle', color: '#f59e0b' };
    case 'laugh':
    case 'happy':
      return { kind: 'heart', color: '#f43f5e' };
    case 'sad':
    case 'whisper':
      return { kind: 'sweat', color: '#38bdf8' };
    default:
      return { kind: 'none', color: '#f59e0b' };
  }
}
