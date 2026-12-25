import React, { useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { STORY_IDEA_PRESETS } from '../data/presets';

import type { CaptionStyle } from '../types/story';
import { DURATION_PRESETS, type DurationPreset } from '../utils/duration';

export interface CreateStoryPayload {
  title: string;
  language: 'id' | 'en';
  sceneCount: number;
  turnsPerScene: number;
  targetMinutes: number;
  aspectRatio: '16:9' | '9:16';
  ttsMode: 'expressive' | 'fast';
  autoNarrate: boolean;
  captionStyle: CaptionStyle;
  includeCredits: boolean;
}

interface StoryCreatorModalProps {
  isOpen: boolean;
  isGenerating: boolean;
  statusMessage: string;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateStoryPayload) => void;
}

export const StoryCreatorModal: React.FC<StoryCreatorModalProps> = ({
  isOpen,
  isGenerating,
  statusMessage,
  errorMessage,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<'id' | 'en'>('id');
  const [durationId, setDurationId] = useState<DurationPreset['id']>('1m');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [ttsMode, setTtsMode] = useState<'expressive' | 'fast'>('expressive');
  const [autoNarrate, setAutoNarrate] = useState(true);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('bubble');
  const [includeCredits, setIncludeCredits] = useState(true);

  if (!isOpen) return null;

  const selectedPreset =
    DURATION_PRESETS.find((p) => p.id === durationId) ?? DURATION_PRESETS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isGenerating) return;
    onSubmit({
      title: title.trim(),
      language,
      sceneCount: selectedPreset.sceneCount,
      turnsPerScene: selectedPreset.turnsPerScene,
      targetMinutes: selectedPreset.targetMinutes,
      aspectRatio,
      ttsMode,
      autoNarrate,
      captionStyle,
      includeCredits,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#06090f]/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => {
        if (!isGenerating) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#101620] text-slate-100 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 shrink-0" />
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-white">
              Buat Film Animasi Baru
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Tanpa narator — AI menyusun dialog bersahut-sahutan karakter 2D CharAI, musik latar, dan SFX otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isGenerating}
            aria-label="Tutup"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/6 transition-colors disabled:opacity-40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div>
            <label htmlFor="story-title-input" className="block text-sm font-medium text-slate-200 mb-2">
              Judul Cerita
            </label>
            <input
              id="story-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isGenerating}
              placeholder="Contoh: Petualangan Tupai Kecil Mencari Bintang Jatuh"
              className="w-full rounded-xl border border-white/12 bg-[#0b1018] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 transition-colors"
              autoFocus
            />
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-400">
              <span>Inspirasi cepat:</span>
              {STORY_IDEA_PRESETS.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setTitle(preset.title);
                    setLanguage(preset.language);
                  }}
                  className="text-amber-300/90 hover:text-amber-200 underline underline-offset-2 transition-colors text-left"
                >
                  {preset.title}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-400 mb-2">Bahasa Cerita</span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0b1018] border border-white/8">
                  {(['id', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setLanguage(lang)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        language === lang
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'id' ? 'Indonesia' : 'English'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-400 mb-2">Format Video</span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0b1018] border border-white/8">
                  {(['16:9', '9:16'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setAspectRatio(ratio)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors font-mono-tabular whitespace-nowrap ${
                        aspectRatio === ratio
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-slate-400">
                  Durasi &amp; Bab Otomatis
                </span>
                <span className="text-[11px] text-amber-300/90 font-mono-tabular">
                  {selectedPreset.hint} · maks 5 menit
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#0b1018] border border-white/8">
                {DURATION_PRESETS.map((preset) => {
                  const active = durationId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => {
                        setDurationId(preset.id);
                        if (preset.targetMinutes >= 3) {
                          setTtsMode('fast');
                        }
                      }}
                      title={preset.hint}
                      className={`py-2 px-1 rounded-lg transition-colors text-center ${
                        active
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="block text-xs font-mono-tabular font-semibold leading-tight">
                        {preset.label}
                      </span>
                      <span
                        className={`block text-[10px] mt-0.5 leading-tight ${
                          active ? 'text-slate-900/80' : 'text-slate-500'
                        }`}
                      >
                        {preset.chapterCount} Bab
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/8">
            <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoNarrate}
                disabled={isGenerating}
                onChange={(e) => setAutoNarrate(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-500"
              />
              <span>Otomatis buat suara dialog tiap karakter (tanpa narator)</span>
            </label>

            {autoNarrate ? (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b1018] border border-white/8 shrink-0">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setTtsMode('expressive')}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    ttsMode === 'expressive'
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Ekspresif (Tawa/Kaget)
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setTtsMode('fast')}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    ttsMode === 'fast'
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Cepat & Ringan
                </button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/8">
            <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCredits}
                disabled={isGenerating}
                onChange={(e) => setIncludeCredits(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-500"
              />
              <span>Sertakan intro judul &amp; penutup &ldquo;Tamat&rdquo;</span>
            </label>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b1018] border border-white/8 shrink-0">
              {(
                [
                  { id: 'bubble', label: 'Balon' },
                  { id: 'subtitle', label: 'Subtitle' },
                  { id: 'both', label: 'Keduanya' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setCaptionStyle(opt.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    captionStyle === opt.id
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-400 text-center sm:text-left">
              {isGenerating ? statusMessage : 'Siap merangkai naskah, gerakan karakter, dan suara.'}
            </span>
            <button
              type="submit"
              disabled={!title.trim() || isGenerating}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 min-h-[44px] sm:min-h-0 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-sm font-semibold transition-all disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Membuat...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Buat Cerita</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
