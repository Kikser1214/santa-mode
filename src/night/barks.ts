/**
 * Santa's one-liners. The writers' SANTA_BARKS (src/data/flavor.ts) is loaded if it exists;
 * otherwise a small built-in set keeps the Night talking.
 */
export type BarkKey =
  | 'start' | 'deliveredNice' | 'deliveredNaughty' | 'coalDelivered' | 'missed' | 'ufoSpotted' | 'stolen'
  | 'hit' | 'crash' | 'ufoDown' | 'spotted' | 'lowTime' | 'boost' | 'allDone' | 'sackEmpty' | 'sunrise' | 'outOfMagic' | 'turretFire';

/** Our keys that the writers named differently in SANTA_BARKS. */
const ALIASES: Partial<Record<BarkKey, string>> = { spotted: 'droneSpotted', outOfMagic: 'lowMagic', allDone: 'finished' };

const FALLBACK: Record<BarkKey, string[]> = {
  start: ['Fourteen chimneys before sunrise. Let us not make this a whole thing.', 'Right. Same as every year, but the customers are worse.'],
  deliveredNice: ['Merry Christmas. Hold the line.', 'Down the chimney. You are welcome.', 'One honest wallet made whole.'],
  deliveredNaughty: ['Paid in full. Not proud of it.', 'Tip received. Conscience pending.'],
  coalDelivered: ['Coal. Like your chart.', 'That is for the rug, pal.'],
  missed: ['That was a lawn. Not a chimney.', 'Somebody just got a gift in a hedge.', 'Rooftops are hard. Write it down.'],
  ufoSpotted: ['Saucer at six. Here we go again.', 'Aliens. Every year with the aliens.'],
  stolen: ['They beamed a present. Unbelievable.', 'Grand theft sleigh. Lovely.'],
  hit: ['Snowball. Real mature, Humbug.', 'Ow. That was the good coat.'],
  crash: ['Lost one in the crash. Elves will hear about this.'],
  ufoDown: ['Saucer down. Coal works on everyone.', 'Go home, little green men.'],
  spotted: ['Searchlight. Smile for the auditors.', 'Lit up like a tree. Move.'],
  lowTime: ['Sun is coming. Faster.', 'Thirty seconds of night left. Thirty.'],
  boost: ['Hold on to the beard.'],
  allDone: ['Every chimney. Every one. Somebody write that down.'],
  sackEmpty: ['Sack is empty. Some of it even landed.', 'That is all of it. Home, before anyone does the maths.', 'Nothing left to drop. Except the subject.'],
  sunrise: ['Sunrise. Whatever is left is a broken promise.'],
  outOfMagic: ['Tank is dry. We do this the slow way.'],
  turretFire: ['Incoming! The Humbug has artillery now.'],
};

export class Barks {
  private lines: Record<string, string[]> = { ...FALLBACK };
  private last = -99;
  private used = new Map<string, number>();
  private onLine: (text: string) => void;

  constructor(onLine: (text: string) => void) {
    this.onLine = onLine;
    void this.load();
  }

  private async load() {
    try {
      const mods = import.meta.glob('../data/flavor.ts');
      const loader = mods['../data/flavor.ts'];
      if (!loader) return;
      const mod = (await loader()) as Record<string, unknown>;
      const src = mod.SANTA_BARKS as Record<string, unknown> | undefined;
      if (!src || typeof src !== 'object') return;
      for (const [k, v] of Object.entries(src)) {
        const arr = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : typeof v === 'string' ? [v] : [];
        if (arr.length) this.lines[k] = arr as string[];
      }
    } catch {
      /* keep the fallback lines */
    }
  }

  /** Say something if Santa has not just spoken (priority lines interrupt). */
  say(key: BarkKey, now: number, priority = false) {
    if (!priority && now - this.last < 5) return;
    const alias = ALIASES[key];
    const list = (alias && this.lines[alias]) || this.lines[key] || FALLBACK[key];
    if (!list?.length) return;
    const n = this.used.get(key) ?? 0;
    this.used.set(key, n + 1);
    this.last = now;
    this.onLine(list[(n + key.length) % list.length]);
  }
}
