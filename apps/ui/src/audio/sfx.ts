/**
 * Console UI sound effects: a tiny WebAudio synthesizer (zero audio assets,
 * all tones generated programmatically). Sounds are subtle by design —
 * navigation ticks, confirm/back chirps, an error buzz and a boot pad.
 *
 * The AudioContext is created lazily on the first play call, which always
 * happens after a user gesture (gamepad/keyboard input), satisfying the
 * browser autoplay policy without a permission prompt.
 */

const STORAGE_KEY = "megabox.sfx";

interface SfxSettings {
  enabled: boolean;
  volume: number; // 0..1
}

let settings: SfxSettings = loadSettings();
let ctx: AudioContext | null = null;

function loadSettings(): SfxSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SfxSettings>;
      return {
        enabled: parsed.enabled ?? true,
        volume: clampVolume(parsed.volume ?? 0.5),
      };
    }
  } catch {
    // corrupted settings fall through to defaults
  }
  return { enabled: true, volume: 0.5 };
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0.5;
  return Math.max(0, Math.min(1, volume));
}

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable — settings stay session-only
  }
}

export function getSfxSettings(): SfxSettings {
  return { ...settings };
}

export function setSfxEnabled(enabled: boolean): void {
  settings.enabled = enabled;
  persist();
}

export function setSfxVolume(volume: number): void {
  settings.volume = clampVolume(volume);
  persist();
}

function audioContext(): AudioContext | null {
  if (!settings.enabled) return null;
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Tone {
  freq: number;
  /** Relative start time in seconds. */
  at: number;
  /** Duration in seconds. */
  dur: number;
  type: OscillatorType;
  /** Peak gain 0..1 (scaled by master volume). */
  gain: number;
  /** Optional end frequency for chirps. */
  endFreq?: number;
}

function play(tones: Tone[]): void {
  const audio = audioContext();
  if (!audio) return;
  const now = audio.currentTime;
  const master = settings.volume * 0.6;
  for (const tone of tones) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = tone.type;
    const start = now + tone.at;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(tone.endFreq, start + tone.dur);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(tone.gain * master, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + tone.dur + 0.02);
  }
}

/** Soft tick for directional navigation. */
export function playNav(): void {
  play([{ freq: 1250, at: 0, dur: 0.045, type: "triangle", gain: 0.32 }]);
}

/** Rising two-tone chirp for confirm / selection. */
export function playConfirm(): void {
  play([
    { freq: 740, at: 0, dur: 0.07, type: "triangle", gain: 0.4 },
    { freq: 1120, at: 0.055, dur: 0.09, type: "triangle", gain: 0.42 },
  ]);
}

/** Falling two-tone chirp for back / dismiss. */
export function playBack(): void {
  play([
    { freq: 880, at: 0, dur: 0.07, type: "triangle", gain: 0.34 },
    { freq: 560, at: 0.055, dur: 0.09, type: "triangle", gain: 0.32 },
  ]);
}

/** Low double-buzz for errors. */
export function playError(): void {
  play([
    { freq: 196, at: 0, dur: 0.11, type: "square", gain: 0.2 },
    { freq: 174, at: 0.13, dur: 0.14, type: "square", gain: 0.2 },
  ]);
}

/** Soft rising pad for app boot. */
export function playBoot(): void {
  play([
    { freq: 392, at: 0, dur: 0.5, type: "sine", gain: 0.16 },
    { freq: 523.25, at: 0.1, dur: 0.5, type: "sine", gain: 0.16 },
    { freq: 659.25, at: 0.2, dur: 0.6, type: "sine", gain: 0.18, endFreq: 783.99 },
  ]);
}
