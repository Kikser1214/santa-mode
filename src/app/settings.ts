/** Player settings (quality, invert pitch, volumes), kept in localStorage. */
import { audio, getAudioSettings } from '../audio';
import type { Graphics } from '../render';

const KEY = 'santa-mode:settings:v1';

export interface Settings {
  /** 'auto' finds out by itself what the machine can do. */
  graphics: Graphics;
  invertPitch: boolean;
  master: number;
  music: number;
  sfx: number;
}

function load(): Settings {
  let a = { master: 0.85, music: 0.7, sfx: 0.85 };
  try {
    a = { ...a, ...getAudioSettings() };
  } catch {
    /* audio optional */
  }
  const base: Settings = { graphics: 'auto', invertPitch: false, master: a.master, music: a.music, sfx: a.sfx };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  return base;
}

export const settings: Settings = load();

/** Called when the player picks other graphics. */
export const onGraphics = new Set<(g: Graphics) => void>();

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

export function applyVolumes() {
  try {
    audio.setVolume('master', settings.master);
    audio.setVolume('music', settings.music);
    audio.setVolume('sfx', settings.sfx);
  } catch {
    /* audio optional */
  }
}
