/** Continuous flight bed: wind that rises with speed, harness bells whose rate follows speed, boost shimmer. */
import type { Chain } from './chain';
import type { FlightAudioState } from './types';
import { filter, gain, noise, osc, rng, sleigh, type Rng } from './synth';

export class FlightBed {
  private out: GainNode;
  private windBp: BiquadFilterNode;
  private windG: GainNode;
  private rumbleG: GainNode;
  private shimG: GainNode;
  private sparkG: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  private speed = 0;
  private boost = false;
  private nextBell = 0;
  private lastSet = -1;
  private r: Rng;
  stopped = false;

  constructor(private chain: Chain, now: number, seed = 9) {
    const ctx = chain.ctx;
    this.r = rng(seed);
    const far = now + 36000; // sources run until stop()
    this.out = gain(ctx, 0, chain.sfx);
    this.out.gain.setTargetAtTime(0.6, now, 0.3);

    // wind: band-passed noise; a slow gust LFO wobbles its level and centre
    this.windG = gain(ctx, 0, this.out);
    this.windBp = filter(ctx, 'bandpass', 400, 0.8, this.windG);
    const wsrc = noise(ctx, now, far - now, this.windBp, this.r);
    const gust = gain(ctx, 0.035, this.windG.gain);
    const gustF = gain(ctx, 140, this.windBp.frequency);
    const lfo = osc(ctx, 'sine', 0.13, now, far);
    lfo.connect(gust);
    lfo.connect(gustF);
    const lfo2 = osc(ctx, 'sine', 0.31, now, far, gain(ctx, 0.02, this.windG.gain));

    // low rumble of air
    this.rumbleG = gain(ctx, 0, this.out);
    const rsrc = noise(ctx, now, far - now, filter(ctx, 'lowpass', 150, 0.7, this.rumbleG), this.r);

    // boost shimmer: detuned high sines with a fast tremolo, plus sparkle noise, through the reverb
    this.shimG = gain(ctx, 0, this.out);
    this.shimG.connect(chain.sfxSend);
    const hp = filter(ctx, 'highpass', 1200, 0.7, this.shimG);
    const shimOsc: OscillatorNode[] = [];
    for (const [f, d] of [[1318.5, 0], [1975.5, 7], [1661.2, -6], [2637, 4]] as const) shimOsc.push(osc(ctx, 'sine', f, now, far, gain(ctx, 0.25, hp), d));
    const trem = gain(ctx, 0, this.shimG.gain);
    this.sparkG = gain(ctx, 0, this.out);
    this.sparkG.connect(chain.sfxSend);
    const ssrc = noise(ctx, now, far - now, filter(ctx, 'highpass', 7000, 0.7, this.sparkG), this.r);
    const tremOsc = osc(ctx, 'sine', 9, now, far, trem);
    this.trem = trem;
    this.sources.push(wsrc, rsrc, lfo, lfo2, ssrc, tremOsc, ...shimOsc);
    this.nextBell = now + 0.1;
  }
  private trem: GainNode;

  set(s: FlightAudioState, now: number) {
    const sp = Math.max(0, Math.min(1, Number(s.speed) || 0));
    const boost = !!s.boost;
    // flight() is called every frame: only re-automate when something actually changed
    if (Math.abs(sp - this.speed) < 0.01 && boost === this.boost && now - this.lastSet < 0.25) return;
    this.speed = sp;
    this.boost = boost;
    this.lastSet = now;
    const k = boost ? 1.25 : 1;
    this.windG.gain.setTargetAtTime((0.05 + sp * 0.3) * k, now, 0.25);
    this.windBp.frequency.setTargetAtTime(260 + sp * 1500 * k, now, 0.3);
    this.rumbleG.gain.setTargetAtTime(0.04 + sp * 0.3, now, 0.3);
    this.shimG.gain.setTargetAtTime(boost ? 0.05 : 0, now, boost ? 0.08 : 0.35);
    this.trem.gain.setTargetAtTime(boost ? 0.035 : 0, now, 0.1);
    this.sparkG.gain.setTargetAtTime(boost ? 0.05 : 0, now, boost ? 0.08 : 0.35);
  }

  /** Schedule harness bells up to `until`. */
  tick(until: number, now: number) {
    if (this.stopped) return;
    if (this.nextBell < now) this.nextBell = now + 0.02;
    if (this.speed < 0.04) {
      this.nextBell = Math.max(this.nextBell, until);
      return;
    }
    while (this.nextBell < until) {
      const sp = this.speed;
      const open = this.r() < 0.3;
      sleigh(this.chain.ctx, this.out, this.nextBell, 0.07 + 0.13 * sp, this.r, open, 3 + Math.floor(this.r() * 3), 0.03);
      const interval = (0.55 - 0.42 * sp) * (0.85 + this.r() * 0.3);
      this.nextBell += interval;
    }
  }

  stop(now: number) {
    if (this.stopped) return;
    this.stopped = true;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(0, now, 0.25);
    for (const s of this.sources) {
      try {
        s.stop(now + 1.6);
      } catch {
        /* already stopped */
      }
    }
    const out = this.out;
    setTimeout(() => {
      try {
        out.disconnect();
      } catch {
        /* gone */
      }
    }, 2000);
  }
}
