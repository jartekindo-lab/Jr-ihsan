import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Film,
  FolderOpen,
  FileText,
  Home,
  Loader2,
  Menu,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEFAULT_STORY_PROJECT } from './data/presets';
import {
  CHARAI_BY_ARCHETYPE,
  computeAutoStageLayout,
  createCharacterFromCatalog,
  normalizeStoryProject,
} from './data/charaiCatalog';
import { parseCharAIScriptImport } from './engine/charai2d';
import { DEFAULT_MIX_LEVELS, StorybookAudioEngine } from './engine/audioPlayer';
import { StoryStageCanvas, type StoryStageHandle } from './engine/StoryStageCanvas';
import { AudioMixerPopover } from './components/AudioMixerPopover';
import { StoryCreatorModal, type CreateStoryPayload } from './components/StoryCreatorModal';
import {
  CharacterGalleryModal,
  type CharacterGalleryMode,
} from './components/CharacterGalleryModal';
import { ScriptEditorDrawer } from './components/ScriptEditorDrawer';
import { RemotionExportModal } from './components/RemotionExportModal';
import type {
  AudioMixerLevels,
  CaptionStyle,
  CharacterArchetype,
  DialogueTurn,
  SceneActorState,
  StoryCharacter,
  StoryProject,
  StoryScene,
} from './types/story';
import { resolveScenePropState, resolveSceneWeather } from './utils/cinema';
import {
  CHAPTER_CARD_SEC,
  formatTimecode,
  getChapterTimeRanges,
  getSceneEffectiveDuration,
  getSceneStartOffset,
  getSceneTurnWindows,
  getTotalDuration,
  MOVIE_INTRO_SEC,
  MOVIE_OUTRO_SEC,
  resolveTimelineCursor,
} from './utils/timeline';
import {
  buildAutoChapters,
  getBatchPlan,
  getRecommendedExtendCount,
  MAX_BATCH_SCENES,
} from './utils/duration';
import { downloadBlob, downloadTextFile } from './utils/remotionExport';
import { buildSrtContent } from './utils/subtitles';

const STORAGE_KEY = 'kisaframe_saved_stories_v2';
const MIXER_STORAGE_KEY = 'kisaframe_audio_mixer_v1';

function loadMixerLevels(): AudioMixerLevels {
  try {
    const raw = localStorage.getItem(MIXER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MIX_LEVELS };
    const parsed = JSON.parse(raw) as Partial<AudioMixerLevels>;
    return {
      voice: typeof parsed.voice === 'number' ? Math.max(0, Math.min(1.5, parsed.voice)) : DEFAULT_MIX_LEVELS.voice,
      music: typeof parsed.music === 'number' ? Math.max(0, Math.min(0.8, parsed.music)) : DEFAULT_MIX_LEVELS.music,
      sfx: typeof parsed.sfx === 'number' ? Math.max(0, Math.min(1.2, parsed.sfx)) : DEFAULT_MIX_LEVELS.sfx,
      ambience: typeof parsed.ambience === 'number' ? Math.max(0, Math.min(0.8, parsed.ambience)) : DEFAULT_MIX_LEVELS.ambience,
    };
  } catch {
    return { ...DEFAULT_MIX_LEVELS };
  }
}

type ActiveOverlay = 'none' | 'create' | 'characters' | 'script' | 'remotion' | 'library';

function loadSavedProjects(): StoryProject[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('kisaframe_saved_stories_v1');
    if (!raw) return [DEFAULT_STORY_PROJECT];
    const parsed = JSON.parse(raw) as StoryProject[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [DEFAULT_STORY_PROJECT];
    return parsed.map((p) => normalizeStoryProject(p));
  } catch {
    return [DEFAULT_STORY_PROJECT];
  }
}

function persistProjects(projects: StoryProject[]): void {
  try {
    // Strip large WAV audio data URLs before persisting to localStorage
    const compact = projects.slice(0, 12).map((p) => ({
      ...p,
      aiVideoUrl: undefined,
      scenes: p.scenes.map((s) => ({
        ...s,
        audioDataUrl: undefined,
        ttsStatus: 'idle' as const,
        dialogues: (s.dialogues || []).map((d) => ({
          ...d,
          audioDataUrl: undefined,
          ttsStatus: 'idle' as const,
        })),
      })),
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore quota errors
  }
}

function relayoutCast(cast: SceneActorState[]): SceneActorState[] {
  return cast.map((actor, idx) => {
    const layout = computeAutoStageLayout(cast.length, idx);
    return {
      ...actor,
      x: layout.x,
      z: layout.z,
      facing: layout.facing,
    };
  });
}

export default function App() {
  const initialProjects = useMemo(() => loadSavedProjects(), []);
  const [library, setLibrary] = useState<StoryProject[]>(initialProjects);
  const [project, setProject] = useState<StoryProject>(
    initialProjects[0] ?? DEFAULT_STORY_PROJECT
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [globalTime, setGlobalTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [mixLevels, setMixLevels] = useState<AudioMixerLevels>(() => loadMixerLevels());
  const [mixerOpen, setMixerOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [overlay, setOverlay] = useState<ActiveOverlay>('none');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Character Gallery context
  const [galleryMode, setGalleryMode] = useState<CharacterGalleryMode>('browse');
  const [replaceTargetCharacterId, setReplaceTargetCharacterId] = useState<string | undefined>(
    undefined
  );

  // Generation & Export states
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [storyStatus, setStoryStatus] = useState('');
  const [storyError, setStoryError] = useState<string | null>(null);

  const [isSynthesizingAll, setIsSynthesizingAll] = useState(false);
  const [voiceProgressText, setVoiceProgressText] = useState('');
  const [isExtendingChapter, setIsExtendingChapter] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);
  const cancelVoiceRef = useRef(false);

  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportLabel, setExportLabel] = useState('Film');

  const stageRef = useRef<StoryStageHandle | null>(null);
  const audioRef = useRef<StorybookAudioEngine | null>(null);
  const projectRef = useRef<StoryProject>(project);
  projectRef.current = project;

  const globalTimeRef = useRef(globalTime);
  globalTimeRef.current = globalTime;

  const lastScenePlayedRef = useRef<string | null>(null);
  const lastTurnPlayedRef = useRef<string | null>(null);
  const lastHandoffWhooshRef = useRef<string | null>(null);
  const lastHandoffCatchRef = useRef<string | null>(null);
  const exportAbortRef = useRef<(() => void) | null>(null);

  // Initialize audio mixer once
  useEffect(() => {
    const engine = new StorybookAudioEngine();
    engine.setMixLevels(mixLevels);
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMixLevels(mixLevels);
    try {
      localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(mixLevels));
    } catch {
      // Ignore storage quota errors
    }
  }, [mixLevels]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioRef.current?.setMusicEnabled(musicEnabled);
    if (musicEnabled && isPlaying) {
      const proj = projectRef.current;
      const cur = resolveTimelineCursor(proj.scenes, globalTimeRef.current, proj.fps, {
        includeCredits: proj.includeCredits !== false,
      });
      const sc = proj.scenes[cur.sceneIndex];
      if (sc) {
        audioRef.current?.startMusic(cur.phase === 'outro' ? 'celebration' : sc.musicMood || 'cheerful');
        audioRef.current?.startAmbience(
          sc.environment,
          sc.timeOfDay,
          resolveSceneWeather(sc.weather, sc.environment, sc.timeOfDay)
        );
      }
    }
  }, [musicEnabled, isPlaying]);

  // Keyboard shortcuts (Space = Play/Pause, H = Hide/Show bottom dock / Cinema Letterbox)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Escape') {
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        } else if (overlay !== 'none' && !isGeneratingStory) {
          setOverlay('none');
        }
        return;
      }
      if (e.code === 'Space' && overlay === 'none' && !mobileMenuOpen) {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key.toLowerCase() === 'h' && overlay === 'none' && !mobileMenuOpen) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay, mobileMenuOpen, isGeneratingStory]);

  const timelineOpts = useMemo(
    () => ({ includeCredits: project.includeCredits !== false }),
    [project.includeCredits]
  );

  const cursor = useMemo(
    () => resolveTimelineCursor(project.scenes, globalTime, project.fps, timelineOpts),
    [project.scenes, globalTime, project.fps, timelineOpts]
  );

  const activeScene = project.scenes[cursor.sceneIndex] ?? project.scenes[0];
  const activeTurnWindow = useMemo(() => {
    if (!activeScene || cursor.activeTurnIndex < 0) return null;
    return getSceneTurnWindows(activeScene)[cursor.activeTurnIndex] ?? null;
  }, [activeScene, cursor.activeTurnIndex]);
  const activeTurn: DialogueTurn | null = activeTurnWindow?.turn ?? null;

  const autoChapters = useMemo(() => buildAutoChapters(project.scenes), [project.scenes]);
  const chapterRanges = useMemo(
    () => getChapterTimeRanges(project.scenes, timelineOpts),
    [project.scenes, timelineOpts]
  );
  const activeChapter = useMemo(
    () =>
      autoChapters.find(
        (c) =>
          cursor.sceneIndex >= c.startSceneIndex &&
          cursor.sceneIndex < c.startSceneIndex + c.sceneCount
      ) ?? null,
    [autoChapters, cursor.sceneIndex]
  );
  const isLongTimeline = project.scenes.length > 6;

  const getAudioEnergy = useCallback(() => {
    return audioRef.current?.sampleSpeechEnergy() ?? 0;
  }, []);

  const triggerCinemaAudioSync = useCallback((timeSec: number) => {
    const proj = projectRef.current;
    const opts = { includeCredits: proj.includeCredits !== false };
    const cur = resolveTimelineCursor(proj.scenes, timeSec, proj.fps, opts);
    const sc = proj.scenes[cur.sceneIndex];
    if (!sc || !audioRef.current) return;

    // Keep music & ambience flowing across intro, scenes, and outro
    const targetMood = cur.phase === 'outro' ? 'celebration' : sc.musicMood || 'cheerful';
    audioRef.current.setMusicMood(targetMood);
    audioRef.current.startAmbience(
      sc.environment,
      sc.timeOfDay,
      resolveSceneWeather(sc.weather, sc.environment, sc.timeOfDay)
    );

    if (cur.phase !== 'scene') {
      if (lastTurnPlayedRef.current !== null) {
        lastTurnPlayedRef.current = null;
        audioRef.current.stopVoice();
      }
      lastHandoffWhooshRef.current = null;
      lastHandoffCatchRef.current = null;
      if (cur.phase === 'outro' && lastScenePlayedRef.current !== '__outro__') {
        lastScenePlayedRef.current = '__outro__';
        audioRef.current.playSfx('fanfare');
      } else if (cur.phase === 'intro' && lastScenePlayedRef.current !== '__intro__') {
        lastScenePlayedRef.current = '__intro__';
        audioRef.current.playSfx('chime');
      } else if (
        cur.phase === 'chapter' &&
        lastScenePlayedRef.current !== `__chapter_${cur.chapterIndex ?? 2}__`
      ) {
        lastScenePlayedRef.current = `__chapter_${cur.chapterIndex ?? 2}__`;
        audioRef.current.playSfx('chime');
      }
      return;
    }

    // Scene transition SFX & dynamic mood music
    if (sc.id !== lastScenePlayedRef.current) {
      lastScenePlayedRef.current = sc.id;
      lastTurnPlayedRef.current = null;
      if (sc.introSfx && sc.introSfx !== 'none') {
        audioRef.current.playSfx(sc.introSfx);
      }
    }

    // Per-turn dialogue audio + action SFX
    const turn =
      cur.activeTurnIndex >= 0 ? sc.dialogues?.[cur.activeTurnIndex] ?? null : null;
    if (turn) {
      if (turn.id !== lastTurnPlayedRef.current) {
        lastTurnPlayedRef.current = turn.id;
        if (turn.sfx && turn.sfx !== 'none') {
          audioRef.current.playSfx(turn.sfx);
        } else {
          audioRef.current.playSfx('pop');
        }
        if (turn.audioDataUrl) {
          audioRef.current.playSceneAudio(
            turn.id,
            turn.audioDataUrl,
            cur.activeTurnLocalTime
          );
        } else {
          audioRef.current.stopVoice();
        }
      }

      // Sync mid-turn prop handoff SFX (whoosh on throw, sparkle on catch)
      if (turn.handoffPropToId && sc.prop && sc.prop !== 'none') {
        const turnWindows = getSceneTurnWindows(sc);
        const turnDur =
          turnWindows.find((w) => w.turn.id === turn.id)?.durationSec ??
          turn.durationSec ??
          2.6;
        const propState = resolveScenePropState(
          sc,
          cur.activeTurnIndex,
          cur.activeTurnLocalTime,
          turnDur
        );
        if (propState.handoff) {
          if (lastHandoffWhooshRef.current !== turn.id) {
            lastHandoffWhooshRef.current = turn.id;
            audioRef.current.playSfx('whoosh');
          }
        } else if (
          cur.activeTurnLocalTime > turnDur * 0.5 &&
          lastHandoffWhooshRef.current === turn.id &&
          lastHandoffCatchRef.current !== turn.id
        ) {
          lastHandoffCatchRef.current = turn.id;
          audioRef.current.playSfx('sparkle');
        }
      }
    } else if (lastTurnPlayedRef.current !== null) {
      lastTurnPlayedRef.current = null;
      lastHandoffWhooshRef.current = null;
      lastHandoffCatchRef.current = null;
      audioRef.current.stopVoice();
    }
  }, []);

  // Deterministic cinema clock loop
  useEffect(() => {
    if (!isPlaying) {
      audioRef.current?.stop();
      lastScenePlayedRef.current = null;
      lastTurnPlayedRef.current = null;
      lastHandoffWhooshRef.current = null;
      lastHandoffCatchRef.current = null;
      return;
    }

    const startProj = projectRef.current;
    const startOpts = { includeCredits: startProj.includeCredits !== false };
    const startCur = resolveTimelineCursor(
      startProj.scenes,
      globalTimeRef.current,
      startProj.fps,
      startOpts
    );
    const startScene = startProj.scenes[startCur.sceneIndex];
    audioRef.current?.startMusic(
      startCur.phase === 'outro' ? 'celebration' : startScene?.musicMood || 'cheerful'
    );
    if (startScene) {
      audioRef.current?.startAmbience(
        startScene.environment,
        startScene.timeOfDay,
        resolveSceneWeather(startScene.weather, startScene.environment, startScene.timeOfDay)
      );
    }
    triggerCinemaAudioSync(globalTimeRef.current);

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const proj = projectRef.current;
      const totalDur = getTotalDuration(proj.scenes, {
        includeCredits: proj.includeCredits !== false,
      });
      const nextTime = globalTimeRef.current + dt;

      if (nextTime >= totalDur) {
        setGlobalTime(totalDur);
        globalTimeRef.current = totalDur;
        setIsPlaying(false);
        audioRef.current?.stop();
        lastScenePlayedRef.current = null;
        lastTurnPlayedRef.current = null;
        return;
      }

      globalTimeRef.current = nextTime;
      setGlobalTime(nextTime);
      triggerCinemaAudioSync(nextTime);

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, triggerCinemaAudioSync]);

  const updateProjectAndSave = useCallback((updater: (prev: StoryProject) => StoryProject) => {
    setProject((prev) => {
      const next = updater(prev);
      setLibrary((lib) => {
        const exists = lib.some((p) => p.id === next.id);
        const updatedLib = exists
          ? lib.map((p) => (p.id === next.id ? next : p))
          : [next, ...lib];
        persistProjects(updatedLib);
        return updatedLib;
      });
      return next;
    });
  }, []);

  const generateVoiceForTurn = useCallback(
    async (
      targetProject: StoryProject,
      sceneIndex: number,
      turnId: string,
      ttsMode: 'expressive' | 'fast' = 'expressive'
    ): Promise<boolean> => {
      const scene = targetProject.scenes[sceneIndex];
      const turn = scene?.dialogues?.find((t) => t.id === turnId);
      if (!scene || !turn) return false;

      const speaker =
        targetProject.characters.find((c) => c.id === turn.characterId) ??
        targetProject.characters.find(
          (c) => c.name.toLowerCase() === turn.speakerName.toLowerCase()
        ) ??
        targetProject.characters[0];

      setProject((prev) => {
        if (prev.id !== targetProject.id) return prev;
        return {
          ...prev,
          scenes: prev.scenes.map((s, si) =>
            si === sceneIndex
              ? {
                  ...s,
                  dialogues: s.dialogues.map((d) =>
                    d.id === turnId ? { ...d, ttsStatus: 'generating', ttsError: undefined } : d
                  ),
                }
              : s
          ),
        };
      });

      try {
        const res = await fetch('/api/tts/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: turn.text,
            speakerName: speaker?.name || turn.speakerName,
            voice: speaker?.voice || 'Puck',
            emotion: turn.emotion || 'happy',
            language: targetProject.language,
            mode: ttsMode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Gagal membuat suara dialog (HTTP ${res.status})`);
        }
        const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;

        setProject((prev) => {
          if (prev.id !== targetProject.id) return prev;
          return {
            ...prev,
            scenes: prev.scenes.map((s, si) =>
              si === sceneIndex
                ? {
                    ...s,
                    dialogues: s.dialogues.map((d) =>
                      d.id === turnId
                        ? {
                            ...d,
                            audioDataUrl: dataUrl,
                            audioDurationSec: data.durationSec || d.durationSec,
                            ttsStatus: 'ready',
                            ttsError: undefined,
                          }
                        : d
                    ),
                  }
                : s
            ),
          };
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal membuat suara dialog.';
        setToastError(msg);
        setProject((prev) => {
          if (prev.id !== targetProject.id) return prev;
          return {
            ...prev,
            scenes: prev.scenes.map((s, si) =>
              si === sceneIndex
                ? {
                    ...s,
                    dialogues: s.dialogues.map((d) =>
                      d.id === turnId ? { ...d, ttsStatus: 'error', ttsError: msg } : d
                    ),
                  }
                : s
            ),
          };
        });
        return false;
      }
    },
    []
  );

  const generateVoicesForScene = useCallback(
    async (
      targetProject: StoryProject,
      sceneIndex: number,
      ttsMode: 'expressive' | 'fast' = 'expressive'
    ) => {
      const sc = targetProject.scenes[sceneIndex];
      if (!sc) return;
      for (const turn of sc.dialogues) {
        await generateVoiceForTurn(targetProject, sceneIndex, turn.id, ttsMode);
      }
    },
    [generateVoiceForTurn]
  );

  const generateVoicesForAllScenes = useCallback(
    async (targetProject: StoryProject, ttsMode: 'expressive' | 'fast' = 'expressive') => {
      if (isSynthesizingAll) {
        cancelVoiceRef.current = true;
        return;
      }
      cancelVoiceRef.current = false;
      setIsSynthesizingAll(true);
      setToastError(null);

      const tasks: Array<{ sceneIndex: number; turnId: string }> = [];
      targetProject.scenes.forEach((sc, si) => {
        sc.dialogues.forEach((t) => {
          if (!t.audioDataUrl) tasks.push({ sceneIndex: si, turnId: t.id });
        });
      });
      if (tasks.length === 0) {
        targetProject.scenes.forEach((sc, si) => {
          sc.dialogues.forEach((t) => tasks.push({ sceneIndex: si, turnId: t.id }));
        });
      }

      try {
        for (let i = 0; i < tasks.length; i++) {
          if (cancelVoiceRef.current) break;
          setVoiceProgressText(`Suara ${i + 1}/${tasks.length}`);
          await generateVoiceForTurn(targetProject, tasks[i].sceneIndex, tasks[i].turnId, ttsMode);
        }
      } finally {
        cancelVoiceRef.current = false;
        setIsSynthesizingAll(false);
        setVoiceProgressText('');
      }
    },
    [generateVoiceForTurn, isSynthesizingAll]
  );

  const handleCreateStory = async (payload: CreateStoryPayload) => {
    setIsGeneratingStory(true);
    setStoryError(null);
    const batches = getBatchPlan(payload.sceneCount, MAX_BATCH_SCENES);
    setStoryStatus(
      batches.length > 1
        ? `Menulis Bab 1/${batches.length} (Adegan 1–${batches[0]})...`
        : 'Menulis dialog film bersahut-sahutan & memilih karakter CharAI...'
    );
    setIsPlaying(false);
    audioRef.current?.stop();

    try {
      const firstCount = batches[0] ?? 4;
      const res = await fetch('/api/story/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          language: payload.language,
          sceneCount: firstCount,
          turnsPerScene: payload.turnsPerScene,
          totalPlannedScenes: payload.sceneCount,
          aspectRatio: payload.aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Gagal membuat film (HTTP ${res.status})`);
      }

      let baseProject = normalizeStoryProject(data.project as StoryProject);
      const firstChapterTitle = baseProject.scenes[0]?.title || 'Bab 1';
      let combinedScenes = baseProject.scenes.map((sc) => ({
        ...sc,
        chapterIndex: 1,
        chapterTitle: firstChapterTitle,
      }));

      // Sequentially generate remaining automatic chapters for 2–5 minute movies
      for (let bIdx = 1; bIdx < batches.length; bIdx++) {
        const addCount = batches[bIdx];
        const startIdx = combinedScenes.length;
        setStoryStatus(
          `Menulis Bab ${bIdx + 1}/${batches.length} (Adegan ${startIdx + 1}–${startIdx + addCount})...`
        );
        const summary = combinedScenes
          .slice(-6)
          .map((sc, k) => `${sc.index + 1}. "${sc.title}": ${sc.dialogues.map((d) => `${d.speakerName}: ${d.text}`).join(' ')}`)
          .join('\n');

        const extRes = await fetch('/api/story/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: baseProject.title,
            language: payload.language,
            ageGroup: baseProject.ageGroup,
            characters: baseProject.characters,
            existingScenesSummary: summary,
            startSceneIndex: startIdx,
            addCount,
            turnsPerScene: payload.turnsPerScene,
            isFinalChapter: bIdx === batches.length - 1,
          }),
        });
        const extData = await extRes.json();
        if (!extRes.ok) {
          throw new Error(extData.error || `Gagal menulis Bab ${bIdx + 1}`);
        }
        const nextRaw = Array.isArray(extData.scenes) ? (extData.scenes as StoryScene[]) : [];
        const chapTitle = nextRaw[0]?.title || `Bab ${bIdx + 1}`;
        combinedScenes = [
          ...combinedScenes,
          ...nextRaw.map((sc, li) => ({
            ...sc,
            index: startIdx + li,
            chapterIndex: bIdx + 1,
            chapterTitle: chapTitle,
          })),
        ];
      }

      const newProject: StoryProject = {
        ...normalizeStoryProject({
          ...baseProject,
          scenes: combinedScenes,
        }),
        captionStyle: payload.captionStyle,
        includeCredits: payload.includeCredits,
        chapters: buildAutoChapters(combinedScenes),
      };

      setProject(newProject);
      projectRef.current = newProject;
      setGlobalTime(0);
      globalTimeRef.current = 0;

      setLibrary((prev) => {
        const nextLib = [newProject, ...prev.filter((p) => p.id !== newProject.id)];
        persistProjects(nextLib);
        return nextLib;
      });

      setOverlay('none');

      if (payload.autoNarrate) {
        await generateVoicesForAllScenes(newProject, payload.ttsMode);
      }

      setGlobalTime(0);
      globalTimeRef.current = 0;
      setIsPlaying(true);
    } catch (err) {
      setStoryError(err instanceof Error ? err.message : 'Gagal membuat naskah film.');
    } finally {
      setIsGeneratingStory(false);
      setStoryStatus('');
    }
  };

  const handleExtendChapter = async () => {
    if (isExtendingChapter) return;
    const curProj = projectRef.current;
    const curTotal = getTotalDuration(curProj.scenes, {
      includeCredits: curProj.includeCredits !== false,
    });
    const addCount = getRecommendedExtendCount(curProj.scenes.length, curTotal);
    if (addCount <= 0) {
      setToastError('Film sudah mencapai batas maksimal 5 menit (18 adegan).');
      return;
    }

    setIsExtendingChapter(true);
    setToastError(null);
    try {
      const existingChapters = buildAutoChapters(curProj.scenes);
      const nextChapIdx = (existingChapters[existingChapters.length - 1]?.index ?? 0) + 1;
      const startIdx = curProj.scenes.length;
      const summary = curProj.scenes
        .slice(-5)
        .map((sc) => `${sc.index + 1}. "${sc.title}": ${sc.dialogues.map((d) => `${d.speakerName}: ${d.text}`).join(' ')}`)
        .join('\n');

      const res = await fetch('/api/story/extend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: curProj.title,
          language: curProj.language,
          ageGroup: curProj.ageGroup,
          characters: curProj.characters,
          existingScenesSummary: summary,
          startSceneIndex: startIdx,
          addCount,
          turnsPerScene: 5,
          isFinalChapter: startIdx + addCount >= 16,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah bab lanjutan.');

      const addedRaw = Array.isArray(data.scenes) ? (data.scenes as StoryScene[]) : [];
      if (addedRaw.length === 0) throw new Error('Tidak ada adegan baru yang dihasilkan.');
      const chapTitle = addedRaw[0]?.title || `Bab ${nextChapIdx}`;
      const taggedNew = addedRaw.map((sc, li) => ({
        ...sc,
        index: startIdx + li,
        chapterIndex: nextChapIdx,
        chapterTitle: chapTitle,
      }));

      // Tag existing scenes with explicit chapterIndex if missing so Bab 1 stays tidy
      const taggedOld = curProj.scenes.map((sc) =>
        sc.chapterIndex ? sc : { ...sc, chapterIndex: 1, chapterTitle: curProj.scenes[0]?.title || 'Bab 1' }
      );
      const nextScenes = [...taggedOld, ...taggedNew];
      updateProjectAndSave((prev) => ({
        ...prev,
        scenes: nextScenes,
        chapters: buildAutoChapters(nextScenes),
      }));

      const targetOffset = getSceneStartOffset(nextScenes, startIdx, {
        includeCredits: curProj.includeCredits !== false,
      });
      seekToTime(targetOffset);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Gagal menambah bab otomatis.');
    } finally {
      setIsExtendingChapter(false);
    }
  };

  const handleUpdateScene = (index: number, patch: Partial<StoryScene>) => {
    updateProjectAndSave((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  };

  const handleUpdateCharacter = (characterId: string, patch: Partial<StoryCharacter>) => {
    updateProjectAndSave((prev) => {
      const oldChar = prev.characters.find((c) => c.id === characterId);
      const nextChars = prev.characters.map((c) =>
        c.id === characterId ? { ...c, ...patch } : c
      );
      const nextScenes =
        patch.name && oldChar && oldChar.name !== patch.name
          ? prev.scenes.map((sc) => ({
              ...sc,
              dialogues: sc.dialogues.map((d) =>
                d.characterId === characterId ? { ...d, speakerName: patch.name! } : d
              ),
            }))
          : prev.scenes;
      return { ...prev, characters: nextChars, scenes: nextScenes };
    });
  };

  const handleAddCharacterToScene = (archetype: CharacterArchetype) => {
    const entry = CHARAI_BY_ARCHETYPE[archetype];
    if (!entry) return;
    const activeIdx = cursor.sceneIndex;

    updateProjectAndSave((prev) => {
      const existing = prev.characters.filter((c) => c.archetype === archetype);
      const displayName =
        existing.length === 0 ? entry.displayName : `${entry.displayName} ${existing.length + 1}`;
      const newChar = createCharacterFromCatalog(archetype, displayName);
      const nextChars = [...prev.characters, newChar];

      const nextScenes = prev.scenes.map((sc, idx) => {
        if (idx !== activeIdx) return sc;
        const newActor: SceneActorState = {
          characterId: newChar.id,
          x: 0,
          z: 0.25,
          scale: entry.defaultScale,
          facing: 1,
          action: entry.category === 'animal' ? 'walk' : 'wave',
          mood: 'happy',
        };
        return { ...sc, cast: relayoutCast([...sc.cast, newActor]) };
      });

      return { ...prev, characters: nextChars, scenes: nextScenes };
    });
  };

  const handleReplaceCharacter = (targetId: string, archetype: CharacterArchetype) => {
    const entry = CHARAI_BY_ARCHETYPE[archetype];
    if (!entry) return;

    updateProjectAndSave((prev) => {
      const nextChars = prev.characters.map((ch) => {
        if (ch.id !== targetId) return ch;
        return {
          ...ch,
          name: entry.displayName,
          archetype: entry.archetype,
          category: entry.category,
          primaryColor: entry.defaultPrimary,
          accentColor: entry.defaultAccent,
          hairColor: entry.defaultHair,
          skinTone: entry.defaultSkin,
          voice: entry.defaultVoice,
          personality: entry.description,
          source: entry.isRepoNative ? ('repo' as const) : ('custom' as const),
        };
      });

      const nextScenes = prev.scenes.map((sc) => ({
        ...sc,
        dialogues: sc.dialogues.map((d) =>
          d.characterId === targetId
            ? { ...d, speakerName: entry.displayName, audioDataUrl: undefined, ttsStatus: 'idle' as const }
            : d
        ),
        cast: sc.cast.map((actor) =>
          actor.characterId === targetId ? { ...actor, scale: entry.defaultScale } : actor
        ),
      }));

      return { ...prev, characters: nextChars, scenes: nextScenes };
    });
  };

  const handleImportCharAIScript = (rawText: string): number => {
    const parsed = parseCharAIScriptImport(rawText);
    if (!parsed.characters.length) return 0;

    const activeIdx = cursor.sceneIndex;
    updateProjectAndSave((prev) => {
      const addedChars: StoryCharacter[] = parsed.characters.map((item) => {
        const base = createCharacterFromCatalog(item.archetype, item.name);
        return {
          ...base,
          primaryColor: item.primaryColor || base.primaryColor,
          accentColor: item.accentColor || base.accentColor,
          hairColor: item.hairColor || base.hairColor,
          skinTone: item.skinTone || base.skinTone,
        };
      });

      const nextChars = [...prev.characters, ...addedChars];
      const nextScenes = prev.scenes.map((sc, idx) => {
        if (idx !== activeIdx) return sc;
        const addedActors: SceneActorState[] = addedChars.map((ch) => ({
          characterId: ch.id,
          x: 0,
          z: 0.25,
          scale: CHARAI_BY_ARCHETYPE[ch.archetype]?.defaultScale ?? 1.0,
          facing: 1,
          action: ch.category === 'animal' ? 'walk' : 'wave',
          mood: 'happy',
        }));

        const nextDialogues = parsed.dialogueLine && addedChars[0]
          ? [
              ...sc.dialogues,
              {
                id: `turn-imp-${Date.now()}`,
                characterId: addedChars[0].id,
                speakerName: addedChars[0].name,
                text: parsed.dialogueLine,
                emotion: 'excited' as const,
                action: 'talk' as const,
                sfx: 'pop' as const,
              },
            ]
          : sc.dialogues;

        return {
          ...sc,
          dialogues: nextDialogues,
          cast: relayoutCast([...sc.cast, ...addedActors]),
        };
      });

      return { ...prev, characters: nextChars, scenes: nextScenes };
    });

    return parsed.characters.length;
  };

  const handleRefineSceneWithAI = async (index: number, instruction: string) => {
    const scene = project.scenes[index];
    if (!scene) return;
    setToastError(null);
    try {
      const res = await fetch('/api/story/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scene,
          instruction,
          language: project.language,
          characters: project.characters,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal merevisi adegan.');
      const updated = data.updated || {};
      const nextDialogues = Array.isArray(updated.dialogues)
        ? updated.dialogues.map((d: Record<string, unknown>, di: number) => {
            const matched =
              project.characters.find((c) => c.id === String(d.characterId)) ??
              project.characters[di % project.characters.length];
            return {
              id: `turn-ref-${Date.now()}-${di}`,
              characterId: matched.id,
              speakerName: matched.name,
              text: String(d.text || ''),
              emotion: String(d.emotion || 'excited') as DialogueTurn['emotion'],
              action: String(d.action || 'talk') as DialogueTurn['action'],
              sfx: String(d.sfx || 'pop') as DialogueTurn['sfx'],
              ttsStatus: 'idle' as const,
            };
          })
        : scene.dialogues;

      handleUpdateScene(index, {
        title: updated.title || scene.title,
        environment: updated.environment || scene.environment,
        timeOfDay: updated.timeOfDay || scene.timeOfDay,
        camera: updated.camera || scene.camera,
        musicMood: updated.musicMood || scene.musicMood,
        transition: updated.transition || scene.transition,
        introSfx: updated.introSfx || scene.introSfx,
        dialogues: nextDialogues,
      });
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Gagal merevisi adegan.');
    }
  };

  const seekToTime = (sec: number) => {
    const total = getTotalDuration(project.scenes, timelineOpts);
    const clamped = Math.max(0, Math.min(total, sec));
    globalTimeRef.current = clamped;
    setGlobalTime(clamped);
    lastScenePlayedRef.current = null;
    lastTurnPlayedRef.current = null;
    if (isPlaying) {
      triggerCinemaAudioSync(clamped);
    }
  };

  const handleTogglePlay = () => {
    if (!isPlaying && globalTime >= getTotalDuration(project.scenes, timelineOpts) - 0.15) {
      globalTimeRef.current = 0;
      setGlobalTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleDownloadSrt = (chapterIndex?: number) => {
    const slug =
      projectRef.current.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'kisaframe-film';
    const srt = buildSrtContent(projectRef.current, {
      includeCredits: projectRef.current.includeCredits !== false,
      chapterIndex,
    });
    const fileName = chapterIndex ? `${slug}-bab-${chapterIndex}.srt` : `${slug}.srt`;
    downloadTextFile(fileName, srt, 'text/plain;charset=utf-8');
  };

  const handleExportWebM = async (chapterIndex?: number) => {
    if (isExportingVideo || !stageRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setToastError('Browser Anda tidak mendukung MediaRecorder untuk ekspor video langsung.');
      return;
    }

    const opts = { includeCredits: projectRef.current.includeCredits !== false };
    const totalFullDur = getTotalDuration(projectRef.current.scenes, opts);
    let rangeStart = 0;
    let rangeEnd = totalFullDur;
    let fileSuffix = '';
    let label = 'Film';

    if (chapterIndex && chapterIndex > 0) {
      const chRange = getChapterTimeRanges(projectRef.current.scenes, opts).find(
        (r) => r.chapter.index === chapterIndex
      );
      if (chRange) {
        rangeStart = chRange.startSec;
        rangeEnd = chRange.endSec;
        fileSuffix = `-bab-${chapterIndex}`;
        label = `Bab ${chapterIndex}`;
      }
    }
    const rangeDur = Math.max(1, rangeEnd - rangeStart);

    setToastError(null);
    setExportLabel(label);
    setIsExportingVideo(true);
    setExportProgress(0);
    setIsPlaying(false);
    audioRef.current?.stop();
    stageRef.current.resetCamera();

    const width = project.aspectRatio === '9:16' ? 720 : 1280;
    const height = project.aspectRatio === '9:16' ? 1280 : 720;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      setIsExportingVideo(false);
      return;
    }

    const canvasStream = exportCanvas.captureStream(30);
    const audioStream = audioRef.current?.getRecordingAudioStream();
    const combinedTracks = [
      ...canvasStream.getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : []),
    ];
    const combinedStream = new MediaStream(combinedTracks);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    const recorder = new MediaRecorder(
      combinedStream,
      selectedMime ? { mimeType: selectedMime, videoBitsPerSecond: 4_500_000 } : undefined
    );
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    let cancelled = false;
    let exportRaf = 0;

    exportAbortRef.current = () => {
      cancelled = true;
      cancelAnimationFrame(exportRaf);
      if (recorder.state !== 'inactive') recorder.stop();
      audioRef.current?.stop();
      setIsPlaying(false);
      setIsExportingVideo(false);
    };

    recorder.onstop = () => {
      exportAbortRef.current = null;
      if (!cancelled && chunks.length > 0) {
        const blob = new Blob(chunks, { type: selectedMime || 'video/webm' });
        const slug =
          projectRef.current.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'kisaframe-film';
        downloadBlob(`${slug}${fileSuffix}.webm`, blob);
      }
      setIsExportingVideo(false);
      setExportProgress(0);
    };

    globalTimeRef.current = rangeStart;
    setGlobalTime(rangeStart);
    lastScenePlayedRef.current = null;
    lastTurnPlayedRef.current = null;
    recorder.start(250);
    setIsPlaying(true);

    const startClock = performance.now();

    const captureLoop = () => {
      if (cancelled) return;
      const elapsed = (performance.now() - startClock) / 1000;
      const curProj = projectRef.current;
      const cur = resolveTimelineCursor(curProj.scenes, globalTimeRef.current, curProj.fps, {
        includeCredits: curProj.includeCredits !== false,
      });
      const sc = curProj.scenes[cur.sceneIndex];
      const curTurn =
        sc && cur.activeTurnIndex >= 0 ? sc.dialogues?.[cur.activeTurnIndex] ?? null : null;

      if (sc && stageRef.current) {
        stageRef.current.drawExportFrame(ctx, width, height, {
          storyTitle: curProj.title,
          sceneTitle: sc.title,
          activeTurn: curTurn,
          sceneIndex: cur.sceneIndex,
          totalScenes: curProj.scenes.length,
        });
      }

      setExportProgress(Math.min(1, elapsed / Math.max(0.5, rangeDur)));

      if (globalTimeRef.current >= rangeEnd || elapsed >= rangeDur + 0.25) {
        setIsPlaying(false);
        audioRef.current?.stop();
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      exportRaf = requestAnimationFrame(captureLoop);
    };

    exportRaf = requestAnimationFrame(captureLoop);
  };

  const totalTurnsCount = project.scenes.reduce((sum, s) => sum + (s.dialogues?.length || 0), 0);
  const readyTurnsCount = project.scenes.reduce(
    (sum, s) => sum + (s.dialogues || []).filter((d) => Boolean(d.audioDataUrl)).length,
    0
  );

  const activeSceneCastNames = useMemo(() => {
    const names = (activeScene?.cast || [])
      .map((a) => project.characters.find((c) => c.id === a.characterId)?.name)
      .filter((n): n is string => Boolean(n));
    if (names.length <= 4) return names.join(', ');
    return `${names.slice(0, 3).join(', ')} +${names.length - 3}`;
  }, [activeScene?.cast, project.characters]);

  const selectOverlay = (next: ActiveOverlay) => {
    setMobileMenuOpen(false);
    if (next === 'characters' && overlay !== 'characters') {
      setGalleryMode('browse');
      setReplaceTargetCharacterId(undefined);
    }
    if (next === 'create') {
      setStoryError(null);
      setOverlay('create');
      return;
    }
    setOverlay(next === 'none' ? 'none' : overlay === next ? 'none' : next);
  };

  const navItems: Array<{ id: Exclude<ActiveOverlay, 'create'>; label: string; icon: React.ReactNode }> = [
    { id: 'none', label: 'Panggung', icon: <Home className="w-4 h-4" /> },
    { id: 'characters', label: 'Karakter', icon: <Users className="w-4 h-4" /> },
    { id: 'script', label: 'Naskah', icon: <FileText className="w-4 h-4" /> },
    { id: 'remotion', label: 'Remotion', icon: <Film className="w-4 h-4" /> },
    { id: 'library', label: 'Koleksi', icon: <FolderOpen className="w-4 h-4" /> },
  ];

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b1018] select-none">
      {/* Full-Bleed Hybrid Cinema Stage (3D Architecture + Pure 2D CharAI + FX + Captions + Transitions) */}
      <div className="fixed inset-0 z-0">
        <StoryStageCanvas
          ref={stageRef}
          storyTitle={project.title}
          storySubtitle={project.subtitle}
          storyMoral={project.moral}
          characters={project.characters}
          scene={activeScene}
          sceneLocalTime={cursor.sceneLocalTime}
          sceneProgress={cursor.sceneProgress}
          activeTurn={activeTurn}
          activeTurnIndex={cursor.activeTurnIndex}
          activeTurnLocalTime={cursor.activeTurnLocalTime}
          activeTurnDuration={activeTurnWindow?.durationSec}
          phase={isPlaying || globalTime > 0.05 ? cursor.phase : 'scene'}
          introProgress={cursor.introProgress}
          chapterIndex={cursor.chapterIndex}
          totalChapters={cursor.totalChapters}
          chapterTitle={cursor.chapterTitle}
          chapterProgress={cursor.chapterProgress}
          outroProgress={cursor.outroProgress}
          captionStyle={project.captionStyle || 'bubble'}
          isPlaying={isPlaying}
          aspectRatio={project.aspectRatio}
          cinemaBars={dockCollapsed}
          getAudioEnergy={getAudioEnergy}
        />
      </div>

      {/* Portrait 9:16 Safe-Frame Guides */}
      {project.aspectRatio === '9:16' ? (
        <div className="fixed inset-0 z-10 pointer-events-none flex justify-between">
          <div className="h-full flex-1 bg-[#080c12]/72 border-r border-white/12" />
          <div className="h-full aspect-[9/16] max-w-full shrink-0" />
          <div className="h-full flex-1 bg-[#080c12]/72 border-l border-white/12" />
        </div>
      ) : null}

      {/* Strict 3-Zone Top Bar (Responsive Desktop + Clean Mobile Header) */}
      <header className="fixed top-0 left-0 right-0 z-30 h-14 md:h-12 px-4 sm:px-5 bg-[#0b1018]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-4 md:gap-8">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setOverlay('none');
          }}
          className="font-display text-base sm:text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-300 transition-colors"
        >
          KisaFrame
        </button>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
        >
          {navItems.map((item) => {
            const isActive = overlay === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectOverlay(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  isActive
                    ? 'text-white border-amber-400'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => selectOverlay('create')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 md:py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[38px] md:min-h-0"
          >
            <Plus className="w-3.5 h-3.5 md:hidden" />
            <span>Buat Cerita</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="md:hidden fixed inset-0 z-30 top-14">
          <div
            className="absolute inset-0 bg-[#05080d]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Menu navigasi seluler"
            className="relative bg-[#0f1520]/98 backdrop-blur-xl border-b border-white/12 shadow-2xl px-3 py-2 space-y-1"
          >
            {navItems.map((item) => {
              const isActive = overlay === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOverlay(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 min-h-[46px] rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-500/18 text-amber-300'
                      : 'text-slate-200 hover:bg-white/6'
                  }`}
                >
                  <span className={isActive ? 'text-amber-400' : 'text-slate-400'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                  {isActive ? (
                    <span className="ml-auto text-xs font-medium text-amber-300/90">Aktif</span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>
      ) : null}

      {/* High-Contrast Film Caption Scrim (Hidden during Intro Title Card & Outro Credits) */}
      {!(isPlaying || globalTime > 0.05) || cursor.phase === 'scene' ? (
        <div
          className={`fixed left-3 sm:left-5 z-20 pointer-events-none max-w-[calc(100vw-24px)] sm:max-w-md transition-all duration-200 ${
            dockCollapsed ? 'top-20 sm:top-24' : 'top-[68px] sm:top-16'
          }`}
        >
          <div className="inline-block rounded-xl bg-[#0b1018]/68 backdrop-blur-md border border-white/10 px-3.5 py-2 shadow-lg">
            <p className="font-display text-sm sm:text-base font-bold text-white leading-snug line-clamp-1">
              {project.title}
            </p>
            <p className="text-[11px] sm:text-xs text-slate-200/90 mt-0.5 leading-snug line-clamp-2 sm:line-clamp-1">
              {autoChapters.length > 1 && activeChapter ? `Bab ${activeChapter.index} · ` : ''}
              Adegan {cursor.sceneIndex + 1}/{project.scenes.length} · {activeScene?.title} ·{' '}
              {activeScene?.cast.length} karakter
              <span className="hidden sm:inline">
                {activeSceneCastNames ? ` (${activeSceneCastNames})` : ''}
              </span>
            </p>
          </div>
        </div>
      ) : null}

      {/* Live Error / Export Banner */}
      {toastError ? (
        <div className="fixed top-[68px] sm:top-16 left-3 right-3 sm:left-auto sm:right-5 z-30 sm:max-w-sm rounded-xl border border-rose-500/40 bg-[#1c1217]/95 backdrop-blur-md px-4 py-3 text-xs text-rose-100 flex items-start gap-3 shadow-xl">
          <span className="flex-1 leading-relaxed">{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="p-1 -m-1 text-rose-300 hover:text-white shrink-0"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {isExportingVideo ? (
        <div className="fixed top-[68px] sm:top-16 left-3 right-3 sm:left-auto sm:right-5 z-30 sm:max-w-sm rounded-xl border border-amber-400/40 bg-[#131924]/95 backdrop-blur-md px-4 py-3 text-xs text-amber-100 flex items-center gap-3 shadow-xl">
          <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">
              Merender {exportLabel} ({Math.round(exportProgress * 100)}%)
            </p>
            <p className="text-slate-400 truncate">Dialog multi-suara, musik, SFX &amp; balon...</p>
          </div>
          <button
            type="button"
            onClick={() => exportAbortRef.current?.()}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-medium shrink-0"
          >
            Batal
          </button>
        </div>
      ) : null}

      {/* Unified Collapsible Bottom Cinema Control Dock */}
      <div
        className={`fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[calc(100vw-20px)] sm:w-[min(1040px,95vw)] transition-transform duration-300 ease-out pb-[env(safe-area-inset-bottom)] ${
          dockCollapsed ? 'translate-y-[calc(100%+20px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-md bg-[#0e141e]/92 backdrop-blur-md border border-white/12 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span className="sm:hidden">Sembunyikan Kontrol</span>
            <span className="hidden sm:inline">Mode Sinema (H)</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#0e141e]/92 backdrop-blur-xl border border-white/12 p-3 sm:px-4 sm:py-3 shadow-2xl space-y-2.5 overflow-hidden">
          {/* Controls Row: Cleanly reflows into 2 compact rows on mobile, 1 row on desktop */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            {/* Transport + Timecode (+ mobile aspect toggle on right) */}
            <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 min-w-0">
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={isExportingVideo}
                  aria-label={isPlaying ? 'Jeda' : 'Putar'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 transition-all disabled:opacity-45 shrink-0"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => seekToTime(0)}
                  disabled={isExportingVideo}
                  aria-label="Ulang dari Awal"
                  title="Ulang dari Awal"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Aktifkan Suara' : 'Bisukan'}
                  title={muted ? 'Aktifkan Suara' : 'Bisukan'}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors shrink-0"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMusicEnabled((v) => !v)}
                  aria-label={musicEnabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
                  title={musicEnabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors shrink-0 ${
                    musicEnabled
                      ? 'bg-amber-500/18 text-amber-300 hover:bg-amber-500/25'
                      : 'bg-white/6 text-slate-500 hover:text-slate-200'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setMixerOpen((v) => !v)}
                  aria-label="Buka Mixer Audio"
                  title="Mixer Audio (Dialog / Musik / SFX / Suara Alam)"
                  aria-expanded={mixerOpen}
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors shrink-0 ${
                    mixerOpen
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/6 text-slate-300 hover:text-white hover:bg-white/12'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>

                <div className="pl-1 sm:pl-1.5 text-[11px] sm:text-xs text-slate-300 font-mono-tabular whitespace-nowrap shrink-0">
                  <span className="sm:hidden text-white font-medium">
                    {formatTimecode(cursor.globalTime).slice(0, 5)}
                  </span>
                  <span className="hidden sm:inline">
                    <span className="text-white font-medium">{formatTimecode(cursor.globalTime)}</span>
                    <span className="text-slate-500"> / {formatTimecode(cursor.totalDuration)}</span>
                    <span className="hidden xl:inline text-slate-500"> · F{cursor.frame}</span>
                  </span>
                </div>
              </div>

              {/* Mobile-only compact aspect toggle aligned to right of Row 1 */}
              <div className="flex sm:hidden items-center gap-0.5 p-0.5 rounded-lg bg-[#080c12] border border-white/10 shrink-0">
                {(['16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() =>
                      updateProjectAndSave((prev) => ({ ...prev, aspectRatio: ratio }))
                    }
                    className={`px-2 py-1.5 text-[10px] font-mono-tabular rounded-md transition-colors whitespace-nowrap ${
                      project.aspectRatio === ratio
                        ? 'bg-slate-700 text-white font-medium'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Right / Mobile Row 2: Aspect (desktop), Reset Camera (lg), Voices & Export */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-[#080c12] border border-white/10 shrink-0">
                {(['16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() =>
                      updateProjectAndSave((prev) => ({ ...prev, aspectRatio: ratio }))
                    }
                    className={`px-2 py-1 text-[11px] font-mono-tabular rounded-md transition-colors whitespace-nowrap ${
                      project.aspectRatio === ratio
                        ? 'bg-slate-700 text-white font-medium'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  const order: CaptionStyle[] = ['bubble', 'subtitle', 'both'];
                  const curStyle = project.captionStyle || 'bubble';
                  const nextStyle = order[(order.indexOf(curStyle) + 1) % order.length];
                  updateProjectAndSave((prev) => ({ ...prev, captionStyle: nextStyle }));
                }}
                title="Ganti gaya teks dialog (Balon / Subtitle / Keduanya)"
                className="hidden md:inline-flex px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {project.captionStyle === 'subtitle'
                  ? 'Sub'
                  : project.captionStyle === 'both'
                    ? 'Balon+Sub'
                    : 'Balon'}
              </button>

              <button
                type="button"
                onClick={() => stageRef.current?.resetCamera()}
                className="hidden xl:inline-flex px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Reset Kamera
              </button>

              <button
                type="button"
                disabled={isExportingVideo}
                onClick={() => generateVoicesForAllScenes(project, 'expressive')}
                title={isSynthesizingAll ? 'Klik untuk menghentikan pembuatan suara' : undefined}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-xl sm:rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {isSynthesizingAll ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                    <span className="truncate">{voiceProgressText || 'Membuat...'} (Stop)</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="sm:hidden">
                      Suara ({readyTurnsCount}/{totalTurnsCount})
                    </span>
                    <span className="hidden sm:inline">
                      {readyTurnsCount === totalTurnsCount && totalTurnsCount > 0
                        ? `Dialog Siap (${readyTurnsCount}/${totalTurnsCount})`
                        : `Suara Dialog (${readyTurnsCount}/${totalTurnsCount})`}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isExportingVideo}
                onClick={() => handleExportWebM()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-xl sm:rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-xs font-semibold transition-all disabled:opacity-45 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Unduh Film</span>
              </button>
            </div>
          </div>

          {/* Row 2/3: Multi-Scene Cinema Timeline (scrollable smoothly for long 2–5 min episodes) */}
          <div
            className={`relative h-11 sm:h-10 rounded-xl bg-[#080c12]/90 border border-white/10 ${
              isLongTimeline ? 'overflow-x-auto no-scrollbar' : 'overflow-hidden'
            }`}
          >
            <div
              role="slider"
              aria-label="Timeline Film"
              aria-valuemin={0}
              aria-valuemax={Math.round(cursor.totalDuration)}
              aria-valuenow={Math.round(cursor.globalTime)}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekToTime(ratio * cursor.totalDuration);
              }}
              style={
                isLongTimeline
                  ? { width: `${Math.max(100, project.scenes.length * 14)}%` }
                  : undefined
              }
              className="relative h-full w-full flex cursor-pointer"
            >
              {timelineOpts.includeCredits ? (
                <div
                  style={{
                    width: `${(MOVIE_INTRO_SEC / Math.max(0.1, cursor.totalDuration)) * 100}%`,
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    seekToTime(0.9);
                  }}
                  title="Intro Judul Film"
                  className={`relative h-full min-w-[26px] sm:min-w-[44px] px-1 sm:px-1.5 flex flex-col justify-between py-1.5 sm:py-1 border-r border-white/8 transition-colors overflow-hidden shrink-0 ${
                    globalTime > 0.05 && cursor.phase === 'intro'
                      ? 'bg-amber-500/28 text-amber-200'
                      : 'bg-white/[0.03] hover:bg-white/8 text-slate-400'
                  }`}
                >
                  <span className="text-[10px] font-semibold truncate text-center">
                    <span className="sm:hidden">In</span>
                    <span className="hidden sm:inline">Intro</span>
                  </span>
                  <div className="h-1.5 w-full rounded bg-amber-400/35" />
                </div>
              ) : null}

              {project.scenes.map((sc, idx) => {
                const dur = getSceneEffectiveDuration(sc);
                const widthPct = (dur / Math.max(0.1, cursor.totalDuration)) * 100;
                const isActive = cursor.phase === 'scene' && idx === cursor.sceneIndex;
                const windows = getSceneTurnWindows(sc);
                const scReady =
                  sc.dialogues.length > 0 && sc.dialogues.every((d) => Boolean(d.audioDataUrl));
                const chapStart =
                  autoChapters.length > 1
                    ? autoChapters.find((c) => c.startSceneIndex === idx)
                    : undefined;

                const chapRangeForCard =
                  timelineOpts.includeCredits && autoChapters.length > 1 && idx > 0
                    ? chapterRanges.find(
                        (r) => r.chapter.startSceneIndex === idx && r.cardStartSec !== null
                      ) ?? null
                    : null;

                return (
                  <React.Fragment key={sc.id}>
                    {chapRangeForCard && chapRangeForCard.cardStartSec !== null ? (
                      <div
                        style={{
                          width: `${(CHAPTER_CARD_SEC / Math.max(0.1, cursor.totalDuration)) * 100}%`,
                        }}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          seekToTime(chapRangeForCard.cardStartSec! + CHAPTER_CARD_SEC * 0.48);
                        }}
                        title={`Kartu Judul Bab ${chapRangeForCard.chapter.index}: ${chapRangeForCard.chapter.title}`}
                        className={`relative h-full min-w-[24px] sm:min-w-[38px] px-1 flex flex-col justify-between py-1.5 sm:py-1 border-r border-amber-400/35 transition-colors overflow-hidden shrink-0 ${
                          cursor.phase === 'chapter' &&
                          cursor.chapterIndex === chapRangeForCard.chapter.index
                            ? 'bg-amber-500/35 text-amber-100'
                            : 'bg-amber-500/12 hover:bg-amber-500/22 text-amber-300/90'
                        }`}
                      >
                        <span className="text-[10px] font-bold truncate text-center">
                          B{chapRangeForCard.chapter.index}
                        </span>
                        <div className="h-1.5 w-full rounded bg-amber-400/60" />
                      </div>
                    ) : null}
                    <div
                      style={{ width: `${widthPct}%` }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        seekToTime(getSceneStartOffset(project.scenes, idx, timelineOpts));
                      }}
                      title={`${chapStart ? `Bab ${chapStart.index} · ` : ''}${String(idx + 1).padStart(2, '0')}. ${sc.title}`}
                      className={`relative h-full px-1.5 sm:px-2.5 flex flex-col justify-between py-1.5 sm:py-1 border-r border-white/8 last:border-r-0 transition-colors overflow-hidden ${
                        isLongTimeline ? 'min-w-[68px] sm:min-w-[110px]' : ''
                      } ${
                        isActive
                          ? 'bg-amber-500/20 text-white'
                          : 'hover:bg-white/5 text-slate-400'
                      }`}
                    >
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] font-medium truncate">
                        <span className="sm:hidden font-mono-tabular">
                          {chapStart ? `B${chapStart.index}·` : ''}
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="hidden sm:inline">
                          {chapStart ? `B${chapStart.index} · ` : ''}
                          {String(idx + 1).padStart(2, '0')}. {sc.title}
                        </span>
                      </span>
                      <span className="flex items-center gap-0.5 sm:gap-1 shrink-0 text-[10px] font-mono-tabular text-slate-400">
                        {scReady ? <Check className="w-3 h-3 text-emerald-400" /> : null}
                        <span>{dur.toFixed(0)}s</span>
                      </span>
                    </div>

                    {/* Mini Dialogue Turn Bars */}
                    <div className="relative h-1.5 w-full rounded bg-white/8 overflow-hidden">
                      {windows.map((w) => {
                        const leftPct = (w.startSec / Math.max(0.1, dur)) * 100;
                        const wPct = (w.durationSec / Math.max(0.1, dur)) * 100;
                        const isTurnActive = isActive && cursor.activeTurnIndex === w.index;
                        return (
                          <div
                            key={w.turn.id}
                            style={{ left: `${leftPct}%`, width: `${Math.max(2, wPct)}%` }}
                            className={`absolute top-0 bottom-0 rounded-xs ${
                              isTurnActive
                                ? 'bg-amber-400'
                                : w.turn.audioDataUrl
                                  ? 'bg-emerald-400/75'
                                  : 'bg-slate-500/70'
                            }`}
                          />
                        );
                      })}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}

              {timelineOpts.includeCredits ? (
                <div
                  style={{
                    width: `${(MOVIE_OUTRO_SEC / Math.max(0.1, cursor.totalDuration)) * 100}%`,
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    seekToTime(Math.max(0, cursor.totalDuration - MOVIE_OUTRO_SEC * 0.55));
                  }}
                  title="Penutup & Kredit Film (Tamat)"
                  className={`relative h-full min-w-[30px] sm:min-w-[50px] px-1 sm:px-1.5 flex flex-col justify-between py-1.5 sm:py-1 transition-colors overflow-hidden shrink-0 ${
                    cursor.phase === 'outro'
                      ? 'bg-amber-500/28 text-amber-200'
                      : 'bg-white/[0.03] hover:bg-white/8 text-slate-400'
                  }`}
                >
                  <span className="text-[10px] font-semibold truncate text-center">
                    <span className="sm:hidden">End</span>
                    <span className="hidden sm:inline">Tamat</span>
                  </span>
                  <div className="h-1.5 w-full rounded bg-amber-400/35" />
                </div>
              ) : null}

              {/* Playhead Needle */}
              <div
                style={{
                  left: `${(cursor.globalTime / Math.max(0.1, cursor.totalDuration)) * 100}%`,
                }}
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Collapsed Mode Sinema Re-open Handle */}
      {dockCollapsed ? (
        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          className="fixed bottom-10 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0e141e]/94 backdrop-blur-md border border-white/15 text-xs font-medium text-slate-200 hover:text-white transition-colors shadow-xl whitespace-nowrap"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span className="sm:hidden">Tampilkan Kontrol</span>
          <span className="hidden sm:inline">Tampilkan Kontrol (H)</span>
        </button>
      ) : null}

      {/* Modals & Drawers */}
      <StoryCreatorModal
        isOpen={overlay === 'create'}
        isGenerating={isGeneratingStory}
        statusMessage={storyStatus}
        errorMessage={storyError}
        onClose={() => setOverlay('none')}
        onSubmit={handleCreateStory}
      />

      <CharacterGalleryModal
        isOpen={overlay === 'characters'}
        mode={galleryMode}
        activeScene={activeScene}
        characters={project.characters}
        replaceTargetCharacterId={replaceTargetCharacterId}
        onAddCharacterToScene={handleAddCharacterToScene}
        onReplaceCharacter={handleReplaceCharacter}
        onImportCharAIScript={handleImportCharAIScript}
        onClose={() => setOverlay('none')}
      />

      <ScriptEditorDrawer
        isOpen={overlay === 'script'}
        project={project}
        activeSceneIndex={cursor.sceneIndex}
        onSelectScene={(idx) => seekToTime(getSceneStartOffset(project.scenes, idx, timelineOpts))}
        onUpdateProject={(patch) => updateProjectAndSave((prev) => ({ ...prev, ...patch }))}
        onUpdateScene={handleUpdateScene}
        onUpdateCharacter={handleUpdateCharacter}
        onOpenAddCharacter={() => {
          setGalleryMode('add_to_scene');
          setReplaceTargetCharacterId(undefined);
          setOverlay('characters');
        }}
        onOpenReplaceCharacter={(characterId) => {
          setGalleryMode('replace');
          setReplaceTargetCharacterId(characterId);
          setOverlay('characters');
        }}
        onImportCharAIScript={handleImportCharAIScript}
        onGenerateTurnVoice={async (sceneIdx, turnId) => {
          await generateVoiceForTurn(project, sceneIdx, turnId, 'expressive');
        }}
        onGenerateSceneVoices={async (sceneIdx) => {
          await generateVoicesForScene(project, sceneIdx, 'expressive');
        }}
        onRefineSceneWithAI={handleRefineSceneWithAI}
        isExtendingChapter={isExtendingChapter}
        onExtendChapter={handleExtendChapter}
        onClose={() => setOverlay('none')}
      />

      <AudioMixerPopover
        isOpen={mixerOpen && !dockCollapsed && overlay === 'none'}
        levels={mixLevels}
        musicEnabled={musicEnabled}
        onChange={(patch) => setMixLevels((prev) => ({ ...prev, ...patch }))}
        onReset={() => setMixLevels({ ...DEFAULT_MIX_LEVELS })}
        onClose={() => setMixerOpen(false)}
      />

      <RemotionExportModal
        isOpen={overlay === 'remotion'}
        project={project}
        activeSceneIndex={cursor.sceneIndex}
        isExportingVideo={isExportingVideo}
        exportProgress={exportProgress}
        onExportWebM={() => handleExportWebM()}
        onExportChapterWebM={(chapterIdx) => handleExportWebM(chapterIdx)}
        onDownloadSrt={handleDownloadSrt}
        onClose={() => setOverlay('none')}
      />

      {/* Saved Library Modal */}
      {overlay === 'library' ? (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#06090f]/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setOverlay('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88dvh] sm:max-h-[80vh] rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#101620] text-slate-100 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10">
              <div className="min-w-0 pr-3">
                <h2 className="font-display text-lg font-bold text-white">
                  Koleksi Film Tersimpan
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pilih film untuk diputar kembali di panggung 2D CharAI &amp; 3D.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverlay('none')}
                aria-label="Tutup"
                className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/6 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/8">
              {library.map((item) => {
                const isCurrent = item.id === project.id;
                const castPreview = item.characters
                  .slice(0, 4)
                  .map((c) => c.name)
                  .join(', ');
                return (
                  <div
                    key={item.id}
                    className={`px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 transition-colors ${
                      isCurrent ? 'bg-amber-500/8' : 'hover:bg-white/4'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        audioRef.current?.stop();
                        setProject(normalizeStoryProject(item));
                        setGlobalTime(0);
                        globalTimeRef.current = 0;
                        setOverlay('none');
                      }}
                      className="text-left flex-1 min-w-0 py-1"
                    >
                      <p className="text-sm font-semibold text-white truncate">
                        {item.title}
                        {isCurrent ? (
                          <span className="ml-2 text-xs font-medium text-amber-400">Aktif</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {item.scenes.length} adegan · {item.aspectRatio} · {item.characters.length}{' '}
                        karakter ({castPreview}
                        {item.characters.length > 4 ? ` +${item.characters.length - 4}` : ''})
                      </p>
                    </button>

                    {library.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`Hapus film ${item.title}`}
                        onClick={() => {
                          setLibrary((prev) => {
                            const filtered = prev.filter((p) => p.id !== item.id);
                            persistProjects(filtered);
                            if (isCurrent && filtered[0]) {
                              setProject(normalizeStoryProject(filtered[0]));
                              setGlobalTime(0);
                            }
                            return filtered;
                          });
                        }}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
