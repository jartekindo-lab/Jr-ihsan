import type { AudioMixerLevels, MusicMood, SfxType } from '../types/story';

export const DEFAULT_MIX_LEVELS: AudioMixerLevels = {
  voice: 1.0,
  music: 0.24,
  sfx: 0.48,
  ambience: 0.16,
};

/**
 * Unified Web Audio API Cinema Mixer:
 * - Dialogue TTS playback with real-time RMS speech amplitude for 2D CharAI lip-sync
 * - Procedural background music synthesizer (5 moods, zero external assets)
 * - Auto-ducking (music drops softly during character dialogue)
 * - Action & transition SFX generator (pop, whoosh, boing, sparkle, chime, fanfare, gasp, step)
 * - Routes BOTH preview output AND MediaStreamDestination for WebM video export
 */
export class StorybookAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  private activeSource: AudioBufferSourceNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceChirpTimer: number | null = null;
  private ambienceKey = '';
  private bufferCache = new Map<string, AudioBuffer>();
  private timeData = new Uint8Array(256);
  private muted = false;
  private musicEnabled = true;
  private activeKey: string | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentMood: MusicMood = 'cheerful';
  private isMusicPlaying = false;
  private isDucking = false;
  private mixLevels: AudioMixerLevels = { ...DEFAULT_MIX_LEVELS };
  private ambienceBaseScale = 1.0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;

      this.recordDest = this.ctx.createMediaStreamDestination();

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this.mixLevels.voice;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.isDucking
        ? this.mixLevels.music * 0.42
        : this.mixLevels.music;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.mixLevels.sfx;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.mixLevels.ambience * this.ambienceBaseScale;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.58;

      // Voice -> Analyser -> VoiceGain -> Master & Record
      this.voiceGain.connect(this.masterGain);
      this.voiceGain.connect(this.recordDest);
      this.analyser.connect(this.voiceGain);

      // Music, Ambience & SFX -> Master & Record
      this.musicGain.connect(this.masterGain);
      this.musicGain.connect(this.recordDest);

      this.ambienceGain.connect(this.masterGain);
      this.ambienceGain.connect(this.recordDest);

      this.sfxGain.connect(this.masterGain);
      this.sfxGain.connect(this.recordDest);

      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
      this.stopAmbience();
    } else if (this.isMusicPlaying) {
      this.scheduleMusicLoop();
    }
  }

  public setDucking(ducking: boolean): void {
    this.isDucking = ducking;
    if (this.musicGain && this.ctx) {
      const target = ducking ? this.mixLevels.music * 0.42 : this.mixLevels.music;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
  }

  public setMixLevels(levels: Partial<AudioMixerLevels>): void {
    this.mixLevels = {
      voice: Math.max(0, Math.min(1.5, levels.voice ?? this.mixLevels.voice)),
      music: Math.max(0, Math.min(1.0, levels.music ?? this.mixLevels.music)),
      sfx: Math.max(0, Math.min(1.2, levels.sfx ?? this.mixLevels.sfx)),
      ambience: Math.max(0, Math.min(1.0, levels.ambience ?? this.mixLevels.ambience)),
    };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.voiceGain?.gain.setTargetAtTime(this.mixLevels.voice, now, 0.05);
    this.musicGain?.gain.setTargetAtTime(
      this.isDucking ? this.mixLevels.music * 0.42 : this.mixLevels.music,
      now,
      0.08
    );
    this.sfxGain?.gain.setTargetAtTime(this.mixLevels.sfx, now, 0.05);
    this.ambienceGain?.gain.setTargetAtTime(
      this.mixLevels.ambience * this.ambienceBaseScale,
      now,
      0.08
    );
  }

  public getMixLevels(): AudioMixerLevels {
    return { ...this.mixLevels };
  }

  public getRecordingAudioStream(): MediaStream {
    this.ensureContext();
    return this.recordDest!.stream;
  }

  public async decodeDataUrl(cacheKey: string, dataUrl: string): Promise<AudioBuffer> {
    const existing = this.bufferCache.get(cacheKey);
    if (existing) return existing;

    const ctx = this.ensureContext();
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    this.bufferCache.set(cacheKey, decoded);
    return decoded;
  }

  public async playSceneAudio(
    cacheKey: string,
    dataUrl: string,
    offsetSec = 0
  ): Promise<void> {
    this.stopVoice();
    try {
      const ctx = this.ensureContext();
      const buffer = await this.decodeDataUrl(cacheKey, dataUrl);
      if (offsetSec >= buffer.duration - 0.05) return;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.analyser!);
      source.start(0, Math.max(0, offsetSec));
      this.activeSource = source;
      this.activeKey = cacheKey;
      this.setDucking(true);

      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null;
          this.activeKey = null;
          this.setDucking(false);
        }
      };
    } catch {
      // Ignore autoplay blocks until user interacts
    }
  }

  public stopVoice(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
      this.activeKey = null;
    }
    this.setDucking(false);
  }

  public stop(): void {
    this.stopVoice();
    this.stopMusic();
    this.stopAmbience();
  }

  public startAmbience(env: string, timeOfDay: string, weather: string): void {
    const key = `${env}|${timeOfDay}|${weather}`;
    if (key === this.ambienceKey && this.ambienceSource) return;
    this.stopAmbience();
    this.ambienceKey = key;
    if (!this.musicEnabled) return;

    try {
      const ctx = this.ensureContext();
      if (!this.ambienceGain) return;

      // Looping soft filtered pink-ish noise bed (ocean waves, gentle breeze, or rain hiss)
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 1.4));
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      if (weather === 'rain') {
        filter.type = 'highpass';
        filter.frequency.value = 950;
        this.ambienceBaseScale = 1.15;
      } else if (env === 'beach') {
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        this.ambienceBaseScale = 1.3;
      } else if (env === 'cave') {
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        this.ambienceBaseScale = 1.05;
      } else if (env === 'house' || env === 'classroom') {
        filter.type = 'lowpass';
        filter.frequency.value = 340;
        this.ambienceBaseScale = 0.28;
      } else if (env === 'castle') {
        filter.type = 'bandpass';
        filter.frequency.value = 300;
        filter.Q.value = 0.85;
        this.ambienceBaseScale = 0.55;
      } else if (env === 'market') {
        filter.type = 'bandpass';
        filter.frequency.value = 680;
        filter.Q.value = 0.55;
        this.ambienceBaseScale = 0.85;
      } else {
        filter.type = 'bandpass';
        filter.frequency.value = timeOfDay === 'night' ? 320 : 520;
        filter.Q.value = 0.6;
        this.ambienceBaseScale = 0.68;
      }
      this.ambienceGain.gain.setTargetAtTime(
        this.mixLevels.ambience * this.ambienceBaseScale,
        ctx.currentTime,
        0.25
      );

      src.connect(filter);
      filter.connect(this.ambienceGain);
      src.start();
      this.ambienceSource = src;
      this.ambienceFilter = filter;

      // Occasional environmental cues (cave water drops, night crickets, or outdoor morning birds)
      if (weather !== 'rain' && env !== 'beach' && env !== 'house' && env !== 'classroom') {
        const isNight = timeOfDay === 'night' || env === 'night_sky';
        const isCave = env === 'cave';
        this.ambienceChirpTimer = window.setInterval(() => {
          if (!this.ctx || !this.ambienceGain || !this.musicEnabled || this.muted) return;
          if (Math.random() > (isNight || isCave ? 0.55 : 0.4)) return;
          if (isCave) {
            // Soft echoing crystal cavern water drop
            const drop = 1100 + Math.random() * 520;
            this.playTone(drop, 0.14, 'sine', 0.08, this.ambienceGain, 0.008, drop * 0.62);
          } else if (isNight) {
            // Soft cricket pulse
            this.playTone(3850 + Math.random() * 240, 0.06, 'sine', 0.04, this.ambienceGain, 0.01);
            window.setTimeout(() => {
              if (this.ambienceGain) {
                this.playTone(3920, 0.06, 'sine', 0.035, this.ambienceGain, 0.01);
              }
            }, 90);
          } else if (env === 'forest' || env === 'meadow' || timeOfDay === 'morning') {
            // Distant bird chirp
            const base = 1850 + Math.random() * 550;
            this.playTone(base, 0.12, 'sine', 0.06, this.ambienceGain, 0.02, base * 1.28);
          }
        }, 2100);
      }
    } catch {
      // Ignore audio errors prior to gesture
    }
  }

  public stopAmbience(): void {
    this.ambienceKey = '';
    if (this.ambienceChirpTimer !== null) {
      window.clearInterval(this.ambienceChirpTimer);
      this.ambienceChirpTimer = null;
    }
    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // Already stopped
      }
      this.ambienceSource = null;
    }
    if (this.ambienceFilter) {
      try {
        this.ambienceFilter.disconnect();
      } catch {
        // Ignore
      }
      this.ambienceFilter = null;
    }
  }

  public startMusic(mood: MusicMood): void {
    this.currentMood = mood;
    this.isMusicPlaying = true;
    if (!this.musicEnabled) return;
    try {
      this.ensureContext();
      if (this.musicTimer === null) {
        this.musicStep = 0;
        this.scheduleMusicLoop();
      }
    } catch {
      // Wait for user interaction
    }
  }

  public setMusicMood(mood: MusicMood): void {
    if (this.currentMood !== mood) {
      this.currentMood = mood;
      this.musicStep = 0;
    }
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    dest: AudioNode,
    attack = 0.015,
    slideToFreq?: number
  ): void {
    if (!this.ctx || freq <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private scheduleMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
    }

    // Playful cartoon movie loops per mood (Hz frequencies)
    const patterns: Record<
      MusicMood,
      { bpmMs: number; melody: number[]; bass: number[]; wave: OscillatorType; bassWave: OscillatorType }
    > = {
      cheerful: {
        bpmMs: 255,
        melody: [523.25, 0, 659.25, 587.33, 783.99, 0, 659.25, 523.25, 587.33, 0, 698.46, 659.25, 587.33, 493.88, 523.25, 0],
        bass: [130.81, 0, 196.0, 0, 164.81, 0, 196.0, 0, 174.61, 0, 196.0, 0, 146.83, 0, 196.0, 0],
        wave: 'triangle',
        bassWave: 'sine',
      },
      adventure: {
        bpmMs: 215,
        melody: [392.0, 493.88, 587.33, 0, 659.25, 587.33, 493.88, 587.33, 783.99, 0, 659.25, 587.33, 523.25, 493.88, 392.0, 0],
        bass: [196.0, 0, 196.0, 246.94, 164.81, 0, 164.81, 196.0, 130.81, 0, 146.83, 0, 196.0, 146.83, 196.0, 0],
        wave: 'triangle',
        bassWave: 'triangle',
      },
      mystery: {
        bpmMs: 310,
        melody: [440.0, 0, 523.25, 0, 659.25, 622.25, 587.33, 0, 392.0, 0, 493.88, 0, 523.25, 0, 329.63, 0],
        bass: [110.0, 0, 0, 0, 130.81, 0, 0, 0, 98.0, 0, 0, 0, 110.0, 0, 0, 0],
        wave: 'sine',
        bassWave: 'sine',
      },
      magical: {
        bpmMs: 280,
        melody: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 739.99, 880.0, 739.99, 587.33, 0, 659.25, 783.99, 1046.5, 0],
        bass: [130.81, 0, 0, 196.0, 146.83, 0, 0, 220.0, 164.81, 0, 0, 246.94, 130.81, 0, 0, 0],
        wave: 'sine',
        bassWave: 'triangle',
      },
      celebration: {
        bpmMs: 195,
        melody: [523.25, 659.25, 783.99, 1046.5, 0, 783.99, 880.0, 1046.5, 987.77, 880.0, 783.99, 659.25, 783.99, 0, 1046.5, 0],
        bass: [130.81, 196.0, 130.81, 196.0, 174.61, 220.0, 174.61, 220.0, 196.0, 246.94, 196.0, 246.94, 130.81, 196.0, 130.81, 0],
        wave: 'triangle',
        bassWave: 'square',
      },
    };

    const tick = () => {
      if (!this.isMusicPlaying || !this.musicEnabled || !this.musicGain || !this.ctx) return;
      const p = patterns[this.currentMood];
      const idx = this.musicStep % p.melody.length;
      const note = p.melody[idx];
      const bassNote = p.bass[idx];

      if (note > 0) {
        this.playTone(note, (p.bpmMs / 1000) * 1.35, p.wave, this.isDucking ? 0.14 : 0.22, this.musicGain, 0.015);
      }
      if (bassNote > 0) {
        const bVol = p.bassWave === 'square' ? 0.055 : 0.18;
        this.playTone(bassNote, (p.bpmMs / 1000) * 1.6, p.bassWave, bVol, this.musicGain, 0.02);
      }
      this.musicStep++;
    };

    tick();
    const initialMs = patterns[this.currentMood].bpmMs;
    this.musicTimer = window.setInterval(tick, initialMs);
  }

  public playSfx(sfx: SfxType): void {
    if (sfx === 'none') return;
    try {
      const ctx = this.ensureContext();
      if (!this.sfxGain) return;
      const dest = this.sfxGain;
      const now = ctx.currentTime;

      switch (sfx) {
        case 'pop':
          this.playTone(420, 0.11, 'sine', 0.42, dest, 0.008, 880);
          break;
        case 'boing':
          this.playTone(190, 0.28, 'triangle', 0.45, dest, 0.01, 560);
          window.setTimeout(() => this.playTone(420, 0.14, 'sine', 0.24, dest, 0.01, 290), 90);
          break;
        case 'gasp':
          this.playTone(540, 0.18, 'triangle', 0.34, dest, 0.01, 980);
          break;
        case 'whoosh': {
          const bufSize = Math.floor(ctx.sampleRate * 0.24);
          const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
          }
          const noise = ctx.createBufferSource();
          noise.buffer = buf;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(320, now);
          filter.frequency.exponentialRampToValueAtTime(1900, now + 0.18);
          filter.Q.value = 1.4;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.55, now + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          noise.connect(filter);
          filter.connect(g);
          g.connect(dest);
          noise.start(now);
          break;
        }
        case 'sparkle':
        case 'chime': {
          const notes = [880, 1174.66, 1396.91, 1760];
          notes.forEach((n, idx) => {
            window.setTimeout(() => this.playTone(n, 0.26, 'sine', 0.22, dest, 0.01), idx * 55);
          });
          break;
        }
        case 'fanfare': {
          const chord = [523.25, 659.25, 783.99, 1046.5];
          chord.forEach((n, idx) => {
            window.setTimeout(() => this.playTone(n, 0.55, 'triangle', 0.28, dest, 0.02), idx * 65);
          });
          break;
        }
        case 'step':
          this.playTone(135, 0.08, 'sine', 0.3, dest, 0.005, 62);
          break;
      }
    } catch {
      // Ignore audio errors prior to user gesture
    }
  }

  public getActiveKey(): string | null {
    return this.activeKey;
  }

  /**
   * Returns instantaneous normalized speech amplitude (0..1) for real-time 2D mouth lip-sync.
   */
  public sampleSpeechEnergy(): number {
    if (!this.analyser || !this.activeSource) return 0;
    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const norm = (this.timeData[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    return Math.min(1, rms * 3.8);
  }

  public dispose(): void {
    this.stop();
    this.bufferCache.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
