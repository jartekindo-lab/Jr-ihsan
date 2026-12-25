import type {
  DialogueEmotion,
  DialogueTurn,
  EnvironmentTheme,
  SceneActorState,
  SceneWeather,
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
}

/**
 * Smooth ease-out cubic helper.
 */
export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Computes live stage blocking (walk-in entrance, subtle lean toward listener,
 * and comic reaction hop/recoil for listeners during surprised/excited turns).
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
  } = params;

  let dx = 0;
  let dz = 0;
  let hopY = 0;
  let isEntering = false;

  // Walk-in entrance choreography during first 0.9s of each playing scene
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

  // Active speaker steps subtly forward to command focus
  if (isPlaying && isActiveSpeaker && activeTurn) {
    const leanIn = easeOutCubic(Math.min(1, activeTurnLocalTime / 0.35));
    dz += leanIn * 0.14;
    if (speakerX !== null && Math.abs(actor.x) > 0.4) {
      dx += (actor.x > 0 ? -0.1 : 0.1) * leanIn;
    }
    if (activeTurn.emotion === 'surprised' || activeTurn.emotion === 'excited') {
      const pop = Math.max(0, 1 - activeTurnLocalTime / 0.42);
      hopY += Math.sin(pop * Math.PI) * 0.22;
    }
  }

  // Listeners recoil slightly or bounce with excitement when reacting
  if (isPlaying && !isActiveSpeaker && activeTurn && activeTurnLocalTime < 0.45) {
    const p = activeTurnLocalTime / 0.45;
    if (activeTurn.emotion === 'surprised') {
      const away = speakerX !== null && actor.x < speakerX ? -1 : 1;
      dx += away * Math.sin(p * Math.PI) * 0.14;
      hopY += Math.sin(p * Math.PI) * 0.12;
    } else if (activeTurn.emotion === 'laugh') {
      hopY += Math.abs(Math.sin(p * Math.PI * 2)) * 0.07;
    }
  }

  return { dx, dz, hopY, isEntering };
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
