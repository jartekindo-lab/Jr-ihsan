import React, { useMemo, useState } from 'react';
import { Captions, Check, Copy, Download, Film, Loader2, X } from 'lucide-react';
import type { StoryProject } from '../types/story';
import { buildAutoChapters } from '../utils/duration';
import { formatTimecode, getChapterTimeRanges } from '../utils/timeline';
import {
  buildFullCharScript,
  buildRemotionCompositionCode,
  downloadTextFile,
} from '../utils/remotionExport';

interface RemotionExportModalProps {
  isOpen: boolean;
  project: StoryProject;
  activeSceneIndex: number;
  isExportingVideo: boolean;
  exportProgress: number;
  onExportWebM: () => void;
  onExportChapterWebM?: (chapterIndex: number) => void;
  onDownloadSrt: (chapterIndex?: number) => void;
  onClose: () => void;
}

export const RemotionExportModal: React.FC<RemotionExportModalProps> = ({
  isOpen,
  project,
  activeSceneIndex,
  isExportingVideo,
  exportProgress,
  onExportWebM,
  onExportChapterWebM,
  onDownloadSrt,
  onClose,
}) => {
  const [tab, setTab] = useState<'remotion' | 'char' | 'omni'>('remotion');
  const [copied, setCopied] = useState(false);

  const [omniGenerating, setOmniGenerating] = useState(false);
  const [omniError, setOmniError] = useState<string | null>(null);
  const [omniVideoUrl, setOmniVideoUrl] = useState<string | null>(project.aiVideoUrl ?? null);

  const remotionCode = useMemo(() => buildRemotionCompositionCode(project), [project]);
  const charCode = useMemo(() => buildFullCharScript(project), [project]);
  const chapterRanges = useMemo(
    () =>
      getChapterTimeRanges(project.scenes, {
        includeCredits: project.includeCredits !== false,
      }),
    [project.scenes, project.includeCredits]
  );
  const autoChapters = useMemo(() => buildAutoChapters(project.scenes), [project.scenes]);

  if (!isOpen) return null;

  const activeText = tab === 'remotion' ? remotionCode : charCode;
  const activeScene = project.scenes[activeSceneIndex] ?? project.scenes[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  const handleDownloadCode = () => {
    const slug = project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cerita-anak';
    if (tab === 'remotion') {
      downloadTextFile(`${slug}.remotion.tsx`, remotionCode, 'text/typescript;charset=utf-8');
    } else {
      downloadTextFile(`${slug}.char`, charCode, 'text/plain;charset=utf-8');
    }
  };

  const handleGenerateOmniClip = async () => {
    if (!activeScene || omniGenerating) return;
    setOmniGenerating(true);
    setOmniError(null);
    try {
      const castNames =
        activeScene.cast
          .map((a) => project.characters.find((c) => c.id === a.characterId))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => `${c.name} (${c.archetype})`)
          .join(', ') ||
        project.characters.map((c) => `${c.name} (${c.archetype})`).join(', ');
      const dialogueSummary = (activeScene.dialogues || [])
        .map((d) => `${d.speakerName}: "${d.text}"`)
        .join(' ');
      const prompt = `Charming hybrid 2D storybook cartoon movie on a warm 3D architectural stage for children. Setting: ${activeScene.environment} at ${activeScene.timeOfDay}. Characters: ${castNames}. Dialogue action: ${dialogueSummary}. Dynamic film camera motion, playful energy.`;
      const res = await fetch('/api/video/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          aspectRatio: project.aspectRatio,
          duration: '6s',
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Gagal membuat klip video (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setOmniVideoUrl(url);
    } catch (err) {
      setOmniError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat klip video AI. Pastikan API key berbayar aktif di Settings > Secrets.'
      );
    } finally {
      setOmniGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#06090f]/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] sm:max-h-[86vh] rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#101620] text-slate-100 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 shrink-0" />
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Ekspor Video Film, Remotion & Skrip CharAI
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Unduh film karakter 2D CharAI di panggung 3D lengkap dengan suara dialog, musik, SFX, balon dialog, &amp; transisi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/6 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Direct WebM & SRT Export Banner */}
        <div className="px-5 sm:px-6 py-4 bg-[#0c121b] border-b border-white/8 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">
                Render Film Langsung ({project.aspectRatio} · 30 FPS · Dialog + Musik + SFX)
              </p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Merekam seluruh adegan hybrid 2D+3D lengkap dengan kamera dinamis, kartu bab, transisi, dan balon dialog ke file .webm.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onDownloadSrt()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] sm:min-h-0 rounded-xl bg-white/8 hover:bg-white/14 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Captions className="w-4 h-4 text-amber-400" />
                <span>Unduh .SRT</span>
              </button>
              <button
                type="button"
                disabled={isExportingVideo}
                onClick={() => {
                  onClose();
                  onExportWebM();
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] sm:min-h-0 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Film className="w-4 h-4" />
                <span>
                  {isExportingVideo ? `Merender ${Math.round(exportProgress * 100)}%` : 'Render & Unduh Video'}
                </span>
              </button>
            </div>
          </div>

          {autoChapters.length >= 2 ? (
            <div className="pt-3 border-t border-white/8 space-y-2">
              <p className="text-[11px] font-semibold text-amber-300/90">
                Ekspor Per Bab (Cocok untuk Reels / TikTok / Shorts)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {chapterRanges.map((range) => (
                  <div
                    key={range.chapter.index}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/8"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        Bab {range.chapter.index}: {range.chapter.title}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono-tabular">
                        {range.chapter.sceneCount} adegan · {formatTimecode(range.durationSec).slice(0, 5)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadSrt(range.chapter.index)}
                        title={`Unduh subtitle Bab ${range.chapter.index} (.srt)`}
                        className="px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 transition-colors"
                      >
                        .SRT
                      </button>
                      {onExportChapterWebM ? (
                        <button
                          type="button"
                          disabled={isExportingVideo}
                          onClick={() => {
                            onClose();
                            onExportChapterWebM(range.chapter.index);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 text-[11px] font-semibold transition-colors disabled:opacity-45"
                        >
                          <Film className="w-3 h-3" />
                          <span>Bab {range.chapter.index}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Code / Omni Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-5 sm:px-6 py-3 border-b border-white/8 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080c12] border border-white/8 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setTab('remotion')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'remotion' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="sm:hidden">Remotion</span>
              <span className="hidden sm:inline">Remotion Composition (.tsx)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('char')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'char' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="sm:hidden">CharAI</span>
              <span className="hidden sm:inline">CharAI Script (.char)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('omni')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'omni' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="sm:hidden">AI B-Roll</span>
              <span className="hidden sm:inline">AI B-Roll (Omni Flash)</span>
            </button>
          </div>

          {tab !== 'omni' ? (
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCode}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh File</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#080c12]">
          {tab !== 'omni' ? (
            <pre className="text-xs leading-relaxed text-slate-300 font-mono-tabular whitespace-pre overflow-x-auto">
              {activeText}
            </pre>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#121822] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Klip Sinematik Adegan {activeSceneIndex + 1}: {activeScene?.title}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Opsional: hasilkan klip video generatif ({project.aspectRatio}, 720p) memakai Gemini Omni Flash (memerlukan API key berbayar di Settings &gt; Secrets).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={omniGenerating}
                  onClick={handleGenerateOmniClip}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {omniGenerating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Merender AI Clip...</span>
                    </>
                  ) : (
                    <>
                      <Film className="w-3.5 h-3.5" />
                      <span>Buat Klip AI (6 dtk)</span>
                    </>
                  )}
                </button>
              </div>

              {omniError ? (
                <div className="rounded-xl border border-rose-500/35 bg-rose-950/45 px-4 py-3 text-xs text-rose-200">
                  {omniError}
                </div>
              ) : null}

              {omniVideoUrl ? (
                <div className="space-y-3">
                  <video
                    src={omniVideoUrl}
                    controls
                    className="w-full max-h-[340px] rounded-xl border border-white/10 bg-black"
                  />
                  <a
                    href={omniVideoUrl}
                    download={`kisaframe-broll-scene-${activeSceneIndex + 1}.mp4`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Klip MP4</span>
                  </a>
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center py-8">
                  Belum ada klip AI B-Roll untuk adegan ini. Anda tetap dapat merender video penuh dari panggung 3D secara gratis dengan tombol Render & Unduh Video di atas.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
