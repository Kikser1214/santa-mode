/**
 * Shared domain types. Owned by the lead session. Every module imports these;
 * nobody else edits this file (ask the lead in your final report instead).
 */

export type Alignment = 'nice' | 'naughty';

/** What the workshop can stockpile and what letters ask for. */
export const GIFT_CATEGORIES = ['toys', 'tech', 'luxury', 'copium', 'contraband', 'miracles'] as const;
export type GiftCategory = (typeof GIFT_CATEGORIES)[number];
// toys       classic gifts, cheap, low reward
// tech       hardware wallets, rigs, phones, monitors
// luxury     lambos, watches, penthouses
// copium     emotional support: plushies, therapy, a hug, "it's going to be ok"
// contraband naughty-only: bundler bots, insider alpha, fake volume. Made in the Backroom, raises Heat
// miracles   the unrealistic wishes: bags made whole, a time machine. Needs the Lab and costs Spirit

export const ELF_ROLES = ['crafter', 'quant', 'snitch', 'handler', 'fixer', 'accountant'] as const;
export type ElfRole = (typeof ELF_ROLES)[number];
// crafter    makes gift stock
// quant      forecasts what December will ask for
// snitch     investigates letters (who is lying)
// handler    trains reindeer (sleigh speed, handling)
// fixer      lowers Heat, handles "problems"
// accountant cuts wage waste, catches skimming

export const BUILDING_KINDS = [
  'workshop', // production lines
  'mailroom', // letter capacity + forecasts
  'stable', // reindeer
  'lab', // miracles + sleigh R&D
  'backroom', // contraband, dirty contracts
  'barracks', // elf housing cap
  'lounge', // morale
  'vault', // Bags storage, interest, laundering
] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];

export type Archetype =
  // nice
  | 'holder' | 'rugged' | 'honest-dev' | 'degen' | 'normie'
  // naughty
  | 'cabal' | 'bundler' | 'rugger' | 'sniper' | 'kol' | 'insider';

/** A written letter. Rewards are NOT here: the sim derives them from alignment + tier. */
export interface LetterTemplate {
  id: string;
  /** Handle shown on the envelope, e.g. "xX_BundleKing_Xx". Fictional, never a real person. */
  from: string;
  archetype: Archetype;
  /** The truth. */
  alignment: Alignment;
  /** True when a naughty sender is posing as nice. The letter reads innocent; `tells` expose it. */
  disguised?: boolean;
  /** The letter body, 1-5 sentences, in the sender's voice. */
  text: string;
  wish: GiftCategory;
  /** 1 small, 2 big, 3 absurd. */
  tier: 1 | 2 | 3;
  /** Clues an investigation reveals, short one-liners. Required when `disguised`. */
  tells?: string[];
  /** First year this can show up (default 1). */
  minYear?: number;
}

// ---------------------------------------------------------------- The Night

export interface NightDelivery {
  id: string;
  letterId: string;
  from: string;
  alignment: Alignment;
  /** Gift for an accepted wish, coal for someone you chose to punish. */
  payload: 'gift' | 'coal';
  category: GiftCategory;
  tier: 1 | 2 | 3;
}

export interface SleighStats {
  /** Cruise speed in m/s (about 35 slow, 60 fast). */
  topSpeed: number;
  /** 0..1, how tight it turns. */
  handling: number;
  /** Hits it can take before a crash costs cargo. */
  armor: number;
  /** Coal lumps you can throw at enemies. */
  coalAmmo: number;
}

export interface NightThreats {
  /** Alien saucers that chase the sleigh and beam gifts out of it. */
  ufos: number;
  /** The Humbug's rooftop snowball cannons. */
  turrets: number;
  /** Searchlight drones, present when Heat is high. Being lit up costs time/Heat. */
  drones: number;
}

/** Produced by the sim when the manifest is locked, consumed by src/night. */
export interface NightSetup {
  seed: number;
  year: number;
  deliveries: NightDelivery[];
  sleigh: SleighStats;
  threats: NightThreats;
  /** Real seconds until sunrise. */
  durationSec: number;
  /** Magic in the tank, from Spirit. Boost and time-slow drain it (about 1 unit per second). */
  magic: number;
  reindeer: number;
  /** Use the Bad Santa look (high Heat / mostly naughty manifest). */
  badSanta: boolean;
}

/** Produced by src/night when the night ends, consumed by the sim. */
export interface NightResult {
  delivered: string[]; // NightDelivery ids
  missed: string[];
  /** Taken by UFOs or lost in crashes. */
  stolen: string[];
  /** Gifts dropped where nobody ordered them. */
  wrongDrops: number;
  hitsTaken: number;
  ufosDowned: number;
  timeLeftSec: number;
  magicUsed: number;
  /** Player quit or the sleigh went down. */
  aborted: boolean;
  /**
   * Searchlight drones that actually caught the sleigh (each drone counts once). Optional: when it
   * is missing (the abstract simulation), the Reckoning assumes every drone did.
   */
  spotted?: number;
}
