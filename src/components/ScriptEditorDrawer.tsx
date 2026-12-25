import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { CHARAI_BY_ARCHETYPE, computeAutoStageLayout } from '../data/charaiCatalog';
import type {
  CameraPreset,
  CaptionStyle,
  CharacterAction,
  CharacterMood,
  DialogueEmotion,
  DialogueTurn,
  EnvironmentTheme,
  GeminiVoiceName,
  MusicMood,
  SceneActorState,
  SceneProp,
  SceneTransition,
  SceneWeather,
  SfxType,
  StoryCharacter,
  StoryProject,
  StoryScene,
  TimeOfDay,
} from '../types/story';
import { estimateTurnDuration, getTotalDuration } from '../utils/timeline';
import { buildAutoChapters, canExtendMovie, MAX_MOVIE_SCENES } from '../utils/duration';

interface ScriptEditorDrawerProps {
  isOpen: boolean;
  project: StoryProject;
  activeSceneIndex: number;
  onSelectScene: (index: number) => void;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onUpdateScene: (index: number, patch: Partial<StoryScene>) => void;
  onUpdateCharacter: (characterId: string, patch: Partial<StoryCharacter>) => void;
  onOpenAddCharacter: () => void;
  onOpenReplaceCharacter: (characterId: string) => void;
  onImportCharAIScript: (rawText: string) => number;
  onGenerateTurnVoice: (sceneIndex: number, turnId: string) => Promise<void>;
  onGenerateSceneVoices: (sceneIndex: number) => Promise<void>;
  onRefineSceneWithAI: (index: number, instruction: string) => Promise<void>;
  isExtendingChapter?: boolean;
  onExtendChapter?: () => Promise<void>;
  onClose: () => void;
}

const ACTIONS: CharacterAction[] = ['idle', 'walk', 'wave', 'jump', 'talk', 'dance', 'nod'];
const MOODS: CharacterMood[] = ['happy', 'curious', 'excited', 'surprised', 'sad', 'proud'];
const VOICES: GeminiVoiceName[] = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'];
const EMOTIONS: Array<{ value: DialogueEmotion; label: string }> = [
  { value: 'happy', label: 'Senang' },
  { value: 'excited', label: 'Semangat' },
  { value: 'laugh', label: 'Tertawa' },
  { value: 'surprised', label: 'Kaget' },
  { value: 'curious', label: 'Penasaran' },
  { value: 'proud', label: 'Bangga' },
  { value: 'whisper', label: 'Bisik' },
  { value: 'sad', label: 'Sedih' },
];
const SFX_OPTIONS: Array<{ value: SfxType; label: string }> = [
  { value: 'none', label: 'Tanpa SFX' },
  { value: 'pop', label: 'Pop Balon' },
  { value: 'whoosh', label: 'Whoosh' },
  { value: 'boing', label: 'Boing Lompat' },
  { value: 'gasp', label: 'Gasp Kaget' },
  { value: 'sparkle', label: 'Kilau Ajaib' },
  { value: 'chime', label: 'Lonceng' },
  { value: 'fanfare', label: 'Fanfare Finale' },
  { value: 'step', label: 'Langkah' },
];
const MUSIC_MOODS: Array<{ value: MusicMood; label: string }> = [
  { value: 'cheerful', label: 'Ceria (Desa)' },
  { value: 'adventure', label: 'Petualangan' },
  { value: 'mystery', label: 'Misteri' },
  { value: 'magical', label: 'Ajaib' },
  { value: 'celebration', label: 'Perayaan' },
];
const TRANSITIONS: Array<{ value: SceneTransition; label: string }> = [
  { value: 'iris', label: 'Iris Bulat' },
  { value: 'whip', label: 'Whip Geser' },
  { value: 'fade', label: 'Fade Gelap' },
  { value: 'cut', label: 'Potong Cepat' },
];
const ENVIRONMENTS: Array<{ value: EnvironmentTheme; label: string }> = [
  { value: 'village', label: 'Desa Kota 3D' },
  { value: 'forest', label: 'Hutan Dongeng' },
  { value: 'meadow', label: 'Ladang Kincir' },
  { value: 'night_sky', label: 'Kota Malam' },
  { value: 'beach', label: 'Pantai Mercusuar' },
  { value: 'house', label: 'Dalam Rumah' },
  { value: 'castle', label: 'Istana' },
  { value: 'classroom', label: 'Kelas / Sekolah' },
  { value: 'market', label: 'Pasar Tradisional' },
  { value: 'cave', label: 'Gua Kristal' },
];
const TIMES: Array<{ value: TimeOfDay; label: string }> = [
  { value: 'morning', label: 'Pagi' },
  { value: 'afternoon', label: 'Siang' },
  { value: 'sunset', label: 'Senja' },
  { value: 'night', label: 'Malam' },
];
const CAMERAS: Array<{ value: CameraPreset; label: string }> = [
  { value: 'establishing', label: 'Establishing' },
  { value: 'medium_two_shot', label: 'Medium Shot' },
  { value: 'closeup_left', label: 'Closeup Kiri' },
  { value: 'closeup_right', label: 'Closeup Kanan' },
  { value: 'orbit_gentle', label: 'Orbit Halus' },
  { value: 'low_hero', label: 'Low Hero' },
];
const PROPS: Array<{ value: SceneProp; label: string }> = [
  { value: 'none', label: 'Tanpa Properti' },
  { value: 'lantern', label: 'Lentera' },
  { value: 'book', label: 'Buku' },
  { value: 'flower', label: 'Bunga' },
  { value: 'star', label: 'Bintang' },
  { value: 'basket', label: 'Keranjang' },
  { value: 'crown', label: 'Mahkota' },
  { value: 'key', label: 'Kunci Emas' },
  { value: 'sword', label: 'Pedang Mainan' },
  { value: 'map', label: 'Peta Harta' },
  { value: 'cake', label: 'Kue Ulang Tahun' },
  { value: 'apple', label: 'Apel Merah' },
];

const WEATHER_OPTIONS: Array<{ value: SceneWeather; label: string }> = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'clear', label: 'Cerah' },
  { value: 'petals', label: 'Kelopak / Daun' },
  { value: 'fireflies', label: 'Kunang-kunang' },
  { value: 'rain', label: 'Hujan Lembut' },
];
const PAUSE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0d' },
  { value: 0.3, label: '0.3d' },
  { value: 0.6, label: '0.6d' },
  { value: 1.0, label: '1.0d' },
  { value: 1.5, label: '1.5d' },
];
const CAPTION_STYLES: Array<{ value: CaptionStyle; label: string }> = [
  { value: 'bubble', label: 'Balon' },
  { value: 'subtitle', label: 'Subtitle' },
  { value: 'both', label: 'Keduanya' },
];

export const ScriptEditorDrawer: React.FC<ScriptEditorDrawerProps> = ({
  isOpen,
  project,
  activeSceneIndex,
  onSelectScene,
  onUpdateProject,
  onUpdateScene,
  onUpdateCharacter,
  onOpenAddCharacter,
  onOpenReplaceCharacter,
  onImportCharAIScript,
  onGenerateTurnVoice,
  onGenerateSceneVoices,
  onRefineSceneWithAI,
  isExtendingChapter = false,
  onExtendChapter,
  onClose,
}) => {
  const [refinePrompt, setRefinePrompt] = useState('');
  const [refining, setRefining] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  if (!isOpen) return null;

  const scene = project.scenes[activeSceneIndex] ?? project.scenes[0];
  if (!scene) return null;

  const dialogues = scene.dialogues || [];
  const readyCount = dialogues.filter((d) => Boolean(d.audioDataUrl)).length;
  const chapters = buildAutoChapters(project.scenes);
  const totalDurSec = getTotalDuration(project.scenes, {
    includeCredits: project.includeCredits !== false,
  });
  const canExtend =
    Boolean(onExtendChapter) && canExtendMovie(project.scenes.length, totalDurSec);

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refinePrompt.trim() || refining) return;
    setRefining(true);
    try {
      await onRefineSceneWithAI(activeSceneIndex, refinePrompt.trim());
      setRefinePrompt('');
    } finally {
      setRefining(false);
    }
  };

  const updateTurn = (turnIdx: number, patch: Partial<DialogueTurn>) => {
    const nextDialogues = dialogues.map((t, i) => (i === turnIdx ? { ...t, ...patch } : t));
    onUpdateScene(activeSceneIndex, { dialogues: nextDialogues });
  };

  const addDialogueTurn = () => {
    const fallbackChar =
      project.characters[dialogues.length % Math.max(1, project.characters.length)] ??
      project.characters[0];
    if (!fallbackChar) return;
    const newTurn: DialogueTurn = {
      id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      characterId: fallbackChar.id,
      speakerName: fallbackChar.name,
      text: 'Wah, seru sekali!',
      emotion: 'excited',
      action: 'wave',
      sfx: 'pop',
      durationSec: 2.3,
      ttsStatus: 'idle',
    };
    onUpdateScene(activeSceneIndex, { dialogues: [...dialogues, newTurn] });
  };

  const moveTurn = (turnIdx: number, dir: -1 | 1) => {
    const target = turnIdx + dir;
    if (target < 0 || target >= dialogues.length) return;
    const next = [...dialogues];
    [next[turnIdx], next[target]] = [next[target], next[turnIdx]];
    onUpdateScene(activeSceneIndex, { dialogues: next });
  };

  const removeTurn = (turnIdx: number) => {
    onUpdateScene(activeSceneIndex, {
      dialogues: dialogues.filter((_, i) => i !== turnIdx),
    });
  };

  const updateActorAt = (actorIdx: number, patch: Partial<SceneActorState>) => {
    const nextCast = scene.cast.map((actor, idx) =>
      idx === actorIdx ? { ...actor, ...patch } : actor
    );
    onUpdateScene(activeSceneIndex, { cast: nextCast });
  };

  const removeActorAt = (actorIdx: number) => {
    const nextCast = scene.cast.filter((_, idx) => idx !== actorIdx);
    onUpdateScene(activeSceneIndex, { cast: nextCast });
  };

  const autoArrangeCast = () => {
    if (scene.cast.length === 0) return;
    const nextCast = scene.cast.map((actor, idx) => {
      const layout = computeAutoStageLayout(scene.cast.length, idx);
      return { ...actor, x: layout.x, z: layout.z, facing: layout.facing };
    });
    onUpdateScene(activeSceneIndex, { cast: nextCast });
  };

  const handleQuickImport = (e: React.FormEvent) => {
    e.preventDefault();
    const count = onImportCharAIScript(importText);
    if (count > 0) {
      setImportStatus({
        type: 'ok',
        text: `${count} karakter CharAI berhasil ditambahkan ke adegan ini.`,
      });
      setImportText('');
    } else {
      setImportStatus({
        type: 'err',
        text: 'Format tidak dikenali. Contoh: actor Bima = baker atau JSON skin.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#06090f]/72 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[100dvh] bg-[#101620] border-l border-white/12 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Editor Film, Dialog & Koreografi
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-lg">
              {project.title} · {dialogues.length} dialog bersahut-sahutan · {scene.cast.length}{' '}
              karakter
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Editor"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/6 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-Chapter Bar (shown when >1 chapter or user can extend story up to 5 min) */}
        <div className="px-4 sm:px-6 pt-2.5 pb-2 border-b border-white/6 bg-[#0a0f18] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
            {chapters.map((ch) => {
              const inChapter =
                activeSceneIndex >= ch.startSceneIndex &&
                activeSceneIndex < ch.startSceneIndex + ch.sceneCount;
              return (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => onSelectScene(ch.startSceneIndex)}
                  title={`Bab ${ch.index}: ${ch.title} (${ch.sceneCount} adegan)`}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    inChapter
                      ? 'bg-amber-500/22 text-amber-300 border border-amber-400/35'
                      : 'bg-white/5 text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Bab {ch.index}
                  <span className="hidden sm:inline font-normal text-slate-400">
                    {' '}
                    ({ch.startSceneIndex + 1}–{ch.startSceneIndex + ch.sceneCount})
                  </span>
                </button>
              );
            })}
            <span className="text-[10px] font-mono-tabular text-slate-500 pl-1 whitespace-nowrap shrink-0">
              {project.scenes.length}/{MAX_MOVIE_SCENES} adegan
            </span>
          </div>

          {canExtend && onExtendChapter ? (
            <button
              type="button"
              disabled={isExtendingChapter}
              onClick={onExtendChapter}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/18 hover:bg-amber-500/28 text-amber-300 text-[11px] font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isExtendingChapter ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Plus className="w-3 h-3" />
              )}
              <span>{isExtendingChapter ? 'Menulis...' : 'Lanjut Bab'}</span>
            </button>
          ) : null}
        </div>

        {/* Scene switcher strip */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 border-b border-white/8 overflow-x-auto no-scrollbar bg-[#0c121b] shrink-0">
          {project.scenes.map((sc, idx) => {
            const chapStart = chapters.find((c) => c.startSceneIndex === idx);
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScene(idx)}
                className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  idx === activeSceneIndex
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-[#161e2b] text-slate-300 hover:text-white'
                } ${chapStart && idx > 0 ? 'ml-1.5 border-l-2 border-amber-400/50' : ''}`}
              >
                {String(idx + 1).padStart(2, '0')}. {sc.title}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {/* AI Quick Refine Bar */}
          <form onSubmit={handleRefine} className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={refinePrompt}
              onChange={(e) => setRefinePrompt(e.target.value)}
              placeholder="Revisi adegan dengan AI (mis. bikin dialog lebih kocak)..."
              className="flex-1 rounded-xl border border-white/10 bg-[#080c12] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
            />
            <button
              type="submit"
              disabled={!refinePrompt.trim() || refining}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] sm:min-h-0 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {refining ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>Revisi AI</span>
            </button>
          </form>

          {/* Compact Film Settings (Caption Style & Intro/Outro Credits) */}
          <div className="rounded-xl bg-[#0b1018] border border-white/8 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                Gaya Teks
              </span>
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#141c28] border border-white/10">
                {CAPTION_STYLES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => onUpdateProject({ captionStyle: st.value })}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      (project.captionStyle || 'bubble') === st.value
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={project.includeCredits !== false}
                onChange={(e) => onUpdateProject({ includeCredits: e.target.checked })}
                className="w-4 h-4 rounded accent-amber-500"
              />
              <span>Intro Judul &amp; Penutup &ldquo;Tamat&rdquo;</span>
            </label>
          </div>

          {/* Dialog Turns Sequencer (Narrator-Free!) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Urutan Dialog Karakter Adegan {activeSceneIndex + 1} ({readyCount}/{dialogues.length}{' '}
                bersuara)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onGenerateSceneVoices(activeSceneIndex)}
                  disabled={dialogues.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Buat Semua Suara</span>
                </button>
                <button
                  type="button"
                  onClick={addDialogueTurn}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Dialog</span>
                </button>
              </div>
            </div>

            {dialogues.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#0b1018] p-4 text-center text-xs text-slate-400">
                Belum ada baris dialog. Klik “+ Dialog” untuk membuat percakapan karakter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {dialogues.map((turn, idx) => (
                  <div
                    key={turn.id}
                    className="rounded-xl bg-[#0b1018] border border-white/8 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[11px] font-mono-tabular text-slate-500 w-5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <select
                          value={turn.characterId}
                          onChange={(e) => {
                            const ch = project.characters.find((c) => c.id === e.target.value);
                            if (ch) {
                              updateTurn(idx, {
                                characterId: ch.id,
                                speakerName: ch.name,
                                audioDataUrl: undefined,
                                audioDurationSec: undefined,
                                ttsStatus: 'idle',
                              });
                            }
                          }}
                          className="rounded-lg bg-[#141c28] border border-white/10 px-2 py-1 text-xs font-semibold text-amber-300"
                        >
                          {project.characters.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name} ({ch.voice})
                            </option>
                          ))}
                        </select>
                        {scene.prop && scene.prop !== 'none' && turn.handoffPropToId ? (
                          <span
                            className="text-[11px] font-medium text-amber-300/90 truncate"
                            title="Properti dioper pada dialog ini"
                          >
                            →{' '}
                            {turn.handoffPropToId === 'stage'
                              ? 'Panggung'
                              : project.characters.find((c) => c.id === turn.handoffPropToId)
                                  ?.name || 'Karakter'}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={turn.ttsStatus === 'generating'}
                          onClick={() => onGenerateTurnVoice(activeSceneIndex, turn.id)}
                          title="Buat suara karakter untuk baris ini"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/6 hover:bg-white/14 text-[11px] text-slate-200 disabled:opacity-45"
                        >
                          {turn.ttsStatus === 'generating' ? (
                            <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                          ) : turn.audioDataUrl ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-amber-400" />
                          )}
                          <span>{turn.audioDataUrl ? 'Ulang' : 'Suara'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTurn(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Naik"
                          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/8 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTurn(idx, 1)}
                          disabled={idx === dialogues.length - 1}
                          aria-label="Turun"
                          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/8 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTurn(idx)}
                          aria-label="Hapus dialog"
                          className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={turn.text}
                      onChange={(e) =>
                        updateTurn(idx, {
                          text: e.target.value,
                          durationSec: estimateTurnDuration(e.target.value),
                          audioDataUrl: undefined,
                          audioDurationSec: undefined,
                          ttsStatus: 'idle',
                        })
                      }
                      className="w-full rounded-lg bg-[#141c28] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400/70"
                    />

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <select
                        value={turn.emotion}
                        onChange={(e) =>
                          updateTurn(idx, {
                            emotion: e.target.value as DialogueEmotion,
                            audioDataUrl: undefined,
                            audioDurationSec: undefined,
                            ttsStatus: 'idle',
                          })
                        }
                        aria-label="Emosi"
                        className="rounded-md bg-[#141c28] border border-white/8 px-2 py-1 text-[11px] text-slate-200"
                      >
                        {EMOTIONS.map((em) => (
                          <option key={em.value} value={em.value}>
                            Emosi: {em.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={turn.action || 'talk'}
                        onChange={(e) =>
                          updateTurn(idx, { action: e.target.value as CharacterAction })
                        }
                        aria-label="Aksi saat bicara"
                        className="rounded-md bg-[#141c28] border border-white/8 px-2 py-1 text-[11px] text-slate-200"
                      >
                        {ACTIONS.map((a) => (
                          <option key={a} value={a}>
                            Aksi: {a}
                          </option>
                        ))}
                      </select>

                      <select
                        value={turn.sfx || 'none'}
                        onChange={(e) => updateTurn(idx, { sfx: e.target.value as SfxType })}
                        aria-label="Efek suara"
                        className="rounded-md bg-[#141c28] border border-white/8 px-2 py-1 text-[11px] text-slate-200"
                      >
                        {SFX_OPTIONS.map((sf) => (
                          <option key={sf.value} value={sf.value}>
                            SFX: {sf.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={turn.pauseAfterSec ?? 0}
                        onChange={(e) =>
                          updateTurn(idx, { pauseAfterSec: Number(e.target.value) })
                        }
                        aria-label="Jeda dramatis"
                        className="rounded-md bg-[#141c28] border border-white/8 px-2 py-1 text-[11px] text-slate-200"
                      >
                        {PAUSE_OPTIONS.map((po) => (
                          <option key={po.value} value={po.value}>
                            Jeda: {po.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      className={`grid gap-2 ${
                        scene.prop && scene.prop !== 'none'
                          ? 'grid-cols-1 sm:grid-cols-2'
                          : 'grid-cols-1'
                      }`}
                    >
                      <select
                        value={turn.approachTargetId || 'auto'}
                        onChange={(e) =>
                          updateTurn(idx, {
                            approachTargetId:
                              e.target.value === 'auto' ? undefined : e.target.value,
                          })
                        }
                        aria-label="Jalan mendekat"
                        className="rounded-md bg-[#141c28] border border-white/8 px-2 py-1 text-[11px] text-slate-200"
                      >
                        <option value="auto">Jalan Mendekat: Otomatis</option>
                        <option value="stay">Jalan Mendekat: Tetap di Tempat</option>
                        {scene.cast
                          .filter((a) => a.characterId !== turn.characterId)
                          .map((a) => {
                            const ch = project.characters.find((c) => c.id === a.characterId);
                            return ch ? (
                              <option key={ch.id} value={ch.id}>
                                Dekati: {ch.name}
                              </option>
                            ) : null;
                          })}
                      </select>

                      {scene.prop && scene.prop !== 'none' ? (
                        <select
                          value={turn.handoffPropToId || ''}
                          onChange={(e) =>
                            updateTurn(idx, {
                              handoffPropToId: e.target.value || undefined,
                            })
                          }
                          aria-label="Oper properti"
                          className="rounded-md bg-[#141c28] border border-amber-500/25 px-2 py-1 text-[11px] text-amber-200"
                        >
                          <option value="">Oper Properti: Tidak Oper</option>
                          <option value="stage">Oper Properti: Taruh di Panggung</option>
                          {scene.cast.map((a) => {
                            const ch = project.characters.find((c) => c.id === a.characterId);
                            return ch ? (
                              <option key={ch.id} value={ch.id}>
                                Oper ke: {ch.name}
                              </option>
                            ) : null;
                          })}
                        </select>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Cinema Atmosphere: Music, Transition, Intro SFX, 3D World */}
          <section className="space-y-3 pt-3 border-t border-white/8">
            <h3 className="text-xs font-semibold text-slate-300">
              Suasana Film, Musik Latar, Transisi &amp; Panggung 3D
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Musik Latar</label>
                <select
                  value={scene.musicMood || 'cheerful'}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, { musicMood: e.target.value as MusicMood })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {MUSIC_MOODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Transisi Masuk</label>
                <select
                  value={scene.transition || 'iris'}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, {
                      transition: e.target.value as SceneTransition,
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {TRANSITIONS.map((tr) => (
                    <option key={tr.value} value={tr.value}>
                      {tr.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">SFX Pembuka</label>
                <select
                  value={scene.introSfx || 'whoosh'}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, { introSfx: e.target.value as SfxType })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {SFX_OPTIONS.map((sf) => (
                    <option key={sf.value} value={sf.value}>
                      {sf.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Cuaca / Atmosfer</label>
                <select
                  value={scene.weather || 'auto'}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, { weather: e.target.value as SceneWeather })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {WEATHER_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Latar 3D</label>
                <select
                  value={scene.environment}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, {
                      environment: e.target.value as EnvironmentTheme,
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {ENVIRONMENTS.map((env) => (
                    <option key={env.value} value={env.value}>
                      {env.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Waktu</label>
                <select
                  value={scene.timeOfDay}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, { timeOfDay: e.target.value as TimeOfDay })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {TIMES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Kamera Utama</label>
                <select
                  value={scene.camera}
                  onChange={(e) =>
                    onUpdateScene(activeSceneIndex, { camera: e.target.value as CameraPreset })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {CAMERAS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Properti</label>
                <select
                  value={scene.prop}
                  onChange={(e) => {
                    const nextProp = e.target.value as SceneProp;
                    onUpdateScene(activeSceneIndex, {
                      prop: nextProp,
                      propHolderId: nextProp === 'none' ? undefined : scene.propHolderId,
                    });
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  {PROPS.map((pr) => (
                    <option key={pr.value} value={pr.value}>
                      {pr.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {scene.prop && scene.prop !== 'none' ? (
              <div className="pt-1">
                <label className="block text-[11px] text-slate-500 mb-1">
                  Dipegang Oleh (Properti)
                </label>
                <select
                  aria-label="Dipegang Oleh"
                  value={
                    scene.propHolderId &&
                    scene.cast.some((a) => a.characterId === scene.propHolderId)
                      ? scene.propHolderId
                      : 'stage'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateScene(activeSceneIndex, {
                      propHolderId: val === 'stage' ? undefined : val,
                    });
                  }}
                  className="w-full sm:max-w-[260px] rounded-lg border border-white/10 bg-[#0b1018] px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="stage">Di Panggung 3D (Berdiri sendiri)</option>
                  {scene.cast.map((actor) => {
                    const ch = project.characters.find((c) => c.id === actor.characterId);
                    if (!ch) return null;
                    return (
                      <option key={actor.characterId} value={actor.characterId}>
                        Dipegang {ch.name}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : null}
          </section>

          {/* Dynamic Multi-Character Cast Section */}
          <section className="space-y-3 pt-3 border-t border-white/8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-300">
                Pemeran 2D di Adegan {activeSceneIndex + 1} ({scene.cast.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={autoArrangeCast}
                  disabled={scene.cast.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Susun Rapi</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAddCharacter}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Karakter</span>
                </button>
              </div>
            </div>

            {scene.cast.map((actor, actorIdx) => {
              const ch = project.characters.find((c) => c.id === actor.characterId);
              if (!ch) return null;
              const entry = CHARAI_BY_ARCHETYPE[ch.archetype];

              return (
                <div
                  key={`${actor.characterId}-${actorIdx}`}
                  className="p-3.5 rounded-xl bg-[#0b1018] border border-white/8 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <input
                        type="text"
                        value={ch.name}
                        onChange={(e) => onUpdateCharacter(ch.id, { name: e.target.value })}
                        className="bg-transparent text-sm font-semibold text-white border-b border-transparent focus:border-amber-400 focus:outline-none w-28"
                      />
                      <span className="text-[11px] text-slate-400 truncate">
                        {entry?.labelId ?? ch.archetype}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="color"
                        value={ch.primaryColor}
                        title="Warna Utama"
                        onChange={(e) => onUpdateCharacter(ch.id, { primaryColor: e.target.value })}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        type="color"
                        value={ch.accentColor}
                        title="Warna Aksen"
                        onChange={(e) => onUpdateCharacter(ch.id, { accentColor: e.target.value })}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                      <button
                        type="button"
                        onClick={() => onOpenReplaceCharacter(ch.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/6 hover:bg-white/12 text-[11px] text-slate-200"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Ganti</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeActorAt(actorIdx)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select
                      value={actor.action}
                      onChange={(e) =>
                        updateActorAt(actorIdx, { action: e.target.value as CharacterAction })
                      }
                      className="rounded-lg bg-[#141c28] border border-white/10 px-2 py-1 text-xs text-slate-100"
                    >
                      {ACTIONS.map((a) => (
                        <option key={a} value={a}>
                          Aksi: {a}
                        </option>
                      ))}
                    </select>
                    <select
                      value={actor.mood}
                      onChange={(e) =>
                        updateActorAt(actorIdx, { mood: e.target.value as CharacterMood })
                      }
                      className="rounded-lg bg-[#141c28] border border-white/10 px-2 py-1 text-xs text-slate-100"
                    >
                      {MOODS.map((m) => (
                        <option key={m} value={m}>
                          Mood: {m}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#141c28] border border-white/10">
                      <button
                        type="button"
                        onClick={() => updateActorAt(actorIdx, { facing: -1 })}
                        className={`py-0.5 text-[11px] rounded ${
                          actor.facing === -1 ? 'bg-slate-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        Kiri
                      </button>
                      <button
                        type="button"
                        onClick={() => updateActorAt(actorIdx, { facing: 1 })}
                        className={`py-0.5 text-[11px] rounded ${
                          actor.facing === 1 ? 'bg-slate-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        Kanan
                      </button>
                    </div>
                    <select
                      value={ch.voice}
                      onChange={(e) =>
                        onUpdateCharacter(ch.id, { voice: e.target.value as GeminiVoiceName })
                      }
                      className="rounded-lg bg-[#141c28] border border-white/10 px-2 py-1 text-xs text-slate-100"
                    >
                      {VOICES.map((v) => (
                        <option key={v} value={v}>
                          Suara: {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <label className="block">
                      <span className="flex justify-between text-[10px] text-slate-500 font-mono-tabular">
                        <span>X</span>
                        <span>{actor.x.toFixed(1)}</span>
                      </span>
                      <input
                        type="range"
                        min={-3.6}
                        max={3.6}
                        step={0.1}
                        value={actor.x}
                        onChange={(e) => updateActorAt(actorIdx, { x: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-[10px] text-slate-500 font-mono-tabular">
                        <span>Z</span>
                        <span>{actor.z.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={-0.4}
                        max={0.8}
                        step={0.05}
                        value={actor.z}
                        onChange={(e) => updateActorAt(actorIdx, { z: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-[10px] text-slate-500 font-mono-tabular">
                        <span>Skala</span>
                        <span>{actor.scale.toFixed(2)}x</span>
                      </span>
                      <input
                        type="range"
                        min={0.65}
                        max={1.35}
                        step={0.05}
                        value={actor.scale}
                        onChange={(e) => updateActorAt(actorIdx, { scale: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </label>
                  </div>
                </div>
              );
            })}

            {/* Collapsible Quick .char / JSON Importer */}
            <div className="rounded-xl border border-white/8 bg-[#0e141d]">
              <button
                type="button"
                onClick={() => setShowImport((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                  <span>Impor Skrip `.char` / JSON Skin CharAI</span>
                </span>
                {showImport ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {showImport ? (
                <form onSubmit={handleQuickImport} className="px-3.5 pb-3.5 space-y-2.5">
                  <textarea
                    rows={4}
                    value={importText}
                    onChange={(e) => {
                      setImportText(e.target.value);
                      setImportStatus(null);
                    }}
                    placeholder={'actor Bima = baker\nactor Moka = dog\nsay("Roti hangat siap!")'}
                    className="w-full rounded-lg bg-[#0a0f17] border border-white/10 p-2.5 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-500 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] ${importStatus?.type === 'err' ? 'text-rose-300' : 'text-emerald-300'}`}>
                      {importStatus?.text ?? 'Mendukung format actor Nama = archetype atau JSON skin.'}
                    </span>
                    <button
                      type="submit"
                      disabled={!importText.trim()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold disabled:opacity-45"
                    >
                      Impor
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
