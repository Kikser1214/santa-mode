/** A test page for humans: buttons for every track and effect, flight sliders, volumes, and a level meter report. */
import { audio } from './index';
import { SFX_NAMES } from './sfx';
import type { FlightAudioState, MusicTrack } from './types';

const TRACK_LIST: MusicTrack[] = ['title', 'planning', 'mailroom', 'night', 'reckoning', 'off'];

export function mountAudioTestPanel(container: HTMLElement): () => void {
  const root = document.createElement('div');
  root.style.cssText =
    'font:13px/1.4 system-ui,sans-serif;color:#dfe9f5;background:#0b1430;padding:16px;border-radius:10px;max-width:880px;display:grid;gap:14px';
  const css = document.createElement('style');
  css.textContent = `
    .sm-audio button{background:#1a2550;color:#dfe9f5;border:1px solid #2f3d78;border-radius:6px;padding:6px 10px;margin:3px;cursor:pointer;font:inherit}
    .sm-audio button:hover{background:#c2182b;border-color:#f2b441}
    .sm-audio h3{margin:0 0 6px;font-size:13px;color:#f2b441;text-transform:uppercase;letter-spacing:.08em}
    .sm-audio label{display:inline-flex;gap:6px;align-items:center;margin-right:14px}
    .sm-audio pre{background:#060b1c;padding:10px;border-radius:6px;overflow:auto;max-height:340px;font-size:11px}`;
  root.className = 'sm-audio';
  root.appendChild(css);
  const section = (title: string) => {
    const s = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = title;
    s.appendChild(h);
    root.appendChild(s);
    return s;
  };
  const button = (parent: HTMLElement, text: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => {
      audio.init();
      fn();
    };
    parent.appendChild(b);
    return b;
  };
  const slider = (parent: HTMLElement, text: string, value: number, fn: (v: number) => void) => {
    const l = document.createElement('label');
    l.textContent = text;
    const i = document.createElement('input');
    i.type = 'range';
    i.min = '0';
    i.max = '1';
    i.step = '0.01';
    i.value = String(value);
    i.oninput = () => {
      audio.init();
      fn(Number(i.value));
    };
    l.appendChild(i);
    parent.appendChild(l);
    return i;
  };

  const music = section('Music');
  for (const t of TRACK_LIST) button(music, t, () => audio.music(t));

  const fx = section('Effects');
  for (const n of SFX_NAMES) button(fx, n, () => audio.sfx(n));
  const panRow = document.createElement('div');
  fx.appendChild(panRow);
  button(panRow, 'cash hard left', () => audio.sfx('cash', { pan: -1 }));
  button(panRow, 'cash hard right', () => audio.sfx('cash', { pan: 1 }));
  button(panRow, 'click x5 (repeat variation)', () => {
    for (let k = 0; k < 5; k++) setTimeout(() => audio.sfx('click'), k * 120);
  });

  const fl = section('Flight bed');
  const state: FlightAudioState = { speed: 0.5, boost: false, urgency: 0 };
  let flying = false;
  const push = () => flying && audio.flight({ ...state });
  button(fl, 'start flight', () => {
    flying = true;
    push();
  });
  button(fl, 'stop flight', () => {
    flying = false;
    audio.flight(null);
  });
  slider(fl, 'speed', state.speed, (v) => {
    state.speed = v;
    push();
  });
  slider(fl, 'urgency', state.urgency, (v) => {
    state.urgency = v;
    push();
  });
  const bl = document.createElement('label');
  bl.textContent = 'boost';
  const bc = document.createElement('input');
  bc.type = 'checkbox';
  bc.onchange = () => {
    audio.init();
    state.boost = bc.checked;
    push();
  };
  bl.appendChild(bc);
  fl.appendChild(bl);

  const vol = section('Volume');
  slider(vol, 'master', 0.85, (v) => audio.setVolume('master', v));
  slider(vol, 'music', 0.7, (v) => audio.setVolume('music', v));
  slider(vol, 'sfx', 0.85, (v) => audio.setVolume('sfx', v));
  const ml = document.createElement('label');
  ml.textContent = 'mute';
  const mc = document.createElement('input');
  mc.type = 'checkbox';
  mc.onchange = () => audio.mute(mc.checked);
  ml.appendChild(mc);
  vol.appendChild(ml);

  const meas = section('Offline level check');
  const pre = document.createElement('pre');
  pre.textContent = 'Renders every effect and track offline through the master chain.';
  button(meas, 'measure', async () => {
    pre.textContent = 'rendering...';
    const m = await import('./measure');
    pre.textContent = m.formatReport(await m.measureAll());
  });
  meas.appendChild(pre);

  container.appendChild(root);
  return () => {
    audio.flight(null);
    root.remove();
  };
}
