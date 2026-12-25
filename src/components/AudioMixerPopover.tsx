import React from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { AudioMixerLevels } from '../types/story';
import { DEFAULT_MIX_LEVELS } from '../engine/audioPlayer';

interface AudioMixerPopoverProps {
  isOpen: boolean;
  levels: AudioMixerLevels;
  musicEnabled: boolean;
  onChange: (patch: Partial<AudioMixerLevels>) => void;
  onReset: () => void;
  onClose: () => void;
}

const CHANNELS: Array<{
  key: keyof AudioMixerLevels;
  label: string;
  max: number;
  hint: string;
}> = [
  { key: 'voice', label: 'Dialog', max: 1.5, hint: 'Suara karakter' },
  { key: 'music', label: 'Musik', max: 0.8, hint: 'Auto-duck saat dialog' },
  { key: 'sfx', label: 'SFX', max: 1.2, hint: 'Pop, whoosh, boing' },
  { key: 'ambience', label: 'Suara Alam', max: 0.8, hint: 'Angin, ombak, gua' },
];

export const AudioMixerPopover: React.FC<AudioMixerPopoverProps> = ({
  isOpen,
  levels,
  musicEnabled,
  onChange,
  onReset,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Mixer Audio"
      className="fixed bottom-[208px] sm:bottom-[152px] left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-28px)] max-w-[300px] rounded-2xl bg-[#111824] border border-white/14 shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <h3 className="text-xs font-semibold text-white">Mixer Audio</h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onReset}
            title="Reset volume ke standar"
            aria-label="Reset volume ke standar"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/6 hover:bg-white/12 text-[10px] text-slate-300 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup mixer"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/8"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {CHANNELS.map((ch) => {
          const val = levels[ch.key];
          const defaultVal = DEFAULT_MIX_LEVELS[ch.key];
          const pct = Math.round((val / defaultVal) * 100);
          const mutedByMusicToggle =
            !musicEnabled && (ch.key === 'music' || ch.key === 'ambience');

          return (
            <label key={ch.key} className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-200">
                  {ch.label}
                  {mutedByMusicToggle ? (
                    <span className="ml-1.5 text-[10px] text-slate-500">(Mati)</span>
                  ) : null}
                </span>
                <span className="font-mono-tabular text-amber-300/90">{pct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={ch.max}
                step={0.02}
                value={val}
                aria-label={`Volume ${ch.label}`}
                onChange={(e) => onChange({ [ch.key]: Number(e.target.value) })}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
};
