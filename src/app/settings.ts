/** Player settings (quality, invert pitch, volumes), kept in localStorage. */
import { audio, getAudioSettings } from '../audio';
import type { Quality } from '../render';

const KEY = 'santa-mode:settings:v1';

export interface Settings {
  quality: Quality;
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
  const base: Settings = { quality: 'high', invertPitch: false, master: a.master, music: a.music, sfx: a.sfx };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  return base;
}

export const settings: Settings = load();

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
