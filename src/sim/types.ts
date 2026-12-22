/**
 * Santa Mode rules engine: state and API types.
 * Everything in GameState is plain JSON (numbers, strings, booleans, arrays, objects).
 */
import type {
  Alignment,
  Archetype,
  BuildingKind,
  ElfRole,
  GiftCategory,
  NightResult,
  NightSetup,
} from '../core/types';

export const SIM_VERSION = 1;

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export const SLEIGH_UPGRADES = ['speed', 'handling', 'armor', 'coal', 'timeslow'] as const;
export type SleighUpgrade = (typeof SLEIGH_UPGRADES)[number];

/**
 * planning  January..November, actions + endMonth
 * event     an event card is waiting: resolveEvent before anything else
 * mailroom  December: investigate / decide / rush, then lockManifest
 * night     manifest locked, NightSetup ready: play the Night (or simulateNight), then applyNightResult
 * reckoning year results in state.reckoning; startNextYear to continue
 * gameover  state.gameOver says why
 * victory   five Christmases survived; state.ending says how
 */
export type Phase = 'planning' | 'event' | 'mailroom' | 'night' | 'reckoning' | 'gameover' | 'victory';

export type Counts<K extends string> = Record<K, number>;

// ------------------------------------------------------------------ actions

export type Action =
  | { type: 'hire'; role: ElfRole }
  | { type: 'fire'; role: ElfRole }
  | { type: 'build'; building: BuildingKind }
  | { type: 'overtime' }
  | { type: 'research' }
  | { type: 'buyReindeer' }
  | { type: 'trainReindeer' }
  | { type: 'upgradeSleigh'; upgrade: SleighUpgrade }
  | { type: 'job'; jobId: string }
  | { type: 'layLow' }
  | { type: 'party' }
  | { type: 'pepTalk' }
  | { type: 'launder' }
  /** Free (0 Focus). Weights per category, any non-negative numbers; normalised. All zero = idle. */
  | { type: 'setProduction'; plan: Partial<Record<GiftCategory, number>> };

export type ActionGroup = 'elves' | 'buildings' | 'sleigh' | 'forecast' | 'jobs' | 'workshop' | 'other';

export interface Cost {
  focus: number;
  bags: number;
  spirit: number;
}

/** One effect line for previews: e.g. { stat: 'heat', delta: 8, text: '+8 Heat' }. */
export interface EffectLine {
  stat: 'bags' | 'spirit' | 'heat' | 'morale' | 'intel' | 'focus' | 'stock' | 'elves' | 'reindeer' | 'training' | 'other';
  delta: number;
  text: string;
}

export interface ActionOption {
  /** Stable key for React lists, e.g. "hire:crafter", "job:m3-dirty-1". */
  key: string;
  action: Action;
  group: ActionGroup;
  label: string;
  description: string;
  cost: Cost;
  /** What happens, as lines ("+60 Bags", "+7 Heat"). Monthly effects say "/month". */
  effects: EffectLine[];
  enabled: boolean;
  /** Human-readable reason when disabled. */
  reason?: string;
}

// ------------------------------------------------------------------ jobs

export type JobKind = 'dirty' | 'clean' | 'legit';

export interface JobOffer {
  id: string;
  templateId: string;
  kind: JobKind;
  name: string;
  description: string;
  bags: number;
  spirit: number;
  heat: number;
  morale: number;
  requires?: { building: BuildingKind; level: number };
  taken: boolean;
}

// ------------------------------------------------------------------ events

export interface EventEffects {
  bags?: number;
  /** Fraction of current Bags (e.g. -0.1 = lose 10%), applied before `bags`. */
  bagsPct?: number;
  spirit?: number;
  heat?: number;
  morale?: number;
  intel?: number;
  training?: number;
  reindeer?: number;
  /** Focus change for the NEXT planning month. */
  focusNext?: number;
  elves?: Partial<Record<ElfRole, number>>;
  /** Positive adds stock; negative removes. 'random' removes from the fullest category. */
  stock?: Partial<Record<GiftCategory, number>>;
  stockLoss?: number;
  /** Extra UFOs this December. */
  ufos?: number;
  /** Counts as busting a union (badge). */
  unionBust?: boolean;
  /** A coin flip. */
  gamble?: { chance: number; win: EventEffects; lose: EventEffects; winText: string; loseText: string };
}

export interface EventChoiceView {
  label: string;
  description: string;
  effects: EffectLine[];
  enabled: boolean;
  reason?: string;
}

export interface PendingEvent {
  cardId: string;
  title: string;
  text: string;
  choices: [EventChoiceView, EventChoiceView];
}

// ------------------------------------------------------------------ forecast

export interface Range {
  low: number;
  high: number;
}

export interface Forecast {
  /** 0..1 how sharp the forecast is. */
  intel: number;
  /** 'Fog' | 'Hazy' | 'Clear' | 'Sharp' */
  clarity: string;
  letters: Range;
  /** Share of letters from naughty senders, 0..1 (disguised senders count as naughty). */
  naughtyShare: Range;
  /** Gift units December will ask for per category if you served every letter. */
  units: Record<GiftCategory, Range>;
  /** Your current stock for comparison. */
  stock: Record<GiftCategory, number>;
  /** One-liners from the quants. */
  notes: string[];
}

// ------------------------------------------------------------------ December

export type Decision = 'deliver' | 'coal' | 'ignore';

export interface LetterOffer {
  /** Bags tip paid at the Reckoning if delivered (naughty, openly). */
  bags: number;
  /** Spirit gained at the Reckoning if delivered (nice, or claims to be). */
  spirit: number;
  /** Heat gained if delivered. */
  heat: number;
}

/** A letter in the December inbox, as the UI may show it. Truth is in hidden.truth until revealed. */
export interface Letter {
  id: string;
  templateId: string;
  from: string;
  archetype: Archetype;
  text: string;
  wish: GiftCategory;
  tier: 1 | 2 | 3;
  /** Gift units of `wish` needed to deliver. */
  units: number;
  /** What the letter appears to be. Disguised naughty letters appear 'nice'. */
  apparent: Alignment;
  offer: LetterOffer;
  /** Snitch hours an investigation costs. */
  investigateCost: number;
  investigated: boolean;
  /** Set once investigated: the truth and the tells. */
  revealed?: { alignment: Alignment; disguised: boolean; tells: string[] };
}

export interface LetterTruth {
  alignment: Alignment;
  disguised: boolean;
  tells: string[];
}

export interface DecemberState {
  letters: Letter[];
  /** Letters that arrived but the Mailroom could not read (auto-ignored). */
  unread: number;
  snitchHours: number;
  snitchHoursMax: number;
  decisions: Record<string, Decision>;
  /** Sleigh slots: deliveries + coal. */
  capacity: number;
  /** Units rush-crafted this December. */
  rushed: number;
  /** Bags cost per unit of rush crafting, per category. */
  rushPrice: Record<GiftCategory, number>;
  /** Spirit cost per rush unit (miracles only). */
  rushSpiritPrice: number;
  setup: NightSetup | null;
  /** Spirit burned per unit of magic used on the Night. */
  spiritPerMagic: number;
}

export interface MailroomSummary {
  total: number;
  unread: number;
  capacity: number;
  slotsUsed: number;
  deliver: number;
  coal: number;
  ignore: number;
  undecided: number;
  /** Stock needed by current deliver decisions vs stock on hand. */
  needed: Record<GiftCategory, number>;
  stock: Record<GiftCategory, number>;
  /** Town games: one pool of gifts for every wish. Units in the sleigh and units promised so far. */
  gifts?: { have: number; need: number; rushPrice: number };
  /** Offer totals for current decisions (what the letters claim). */
  promisedBags: number;
  promisedSpirit: number;
  promisedHeat: number;
  snitchHours: number;
  /** Magic the sleigh would carry if locked now. */
  magic: number;
  canLock: boolean;
  reason?: string;
}

// ------------------------------------------------------------------ Reckoning

export type OutcomeKind =
  | 'delivered'
  | 'played' // delivered to a disguised naughty sender
  | 'broken' // accepted but not delivered (missed / stolen)
  | 'coal' // coal to a naughty sender
  | 'coal-wrong' // coal to a nice sender
  | 'coal-missed' // coal accepted but not dropped
  | 'ignored'
  | 'unread';

export interface LetterOutcome {
  letterId: string;
  from: string;
  wish: GiftCategory;
  tier: 1 | 2 | 3;
  alignment: Alignment;
  disguised: boolean;
  decision: Decision | 'unread';
  kind: OutcomeKind;
  bags: number;
  spirit: number;
  heat: number;
  points: number;
  note: string;
}

export interface LedgerLine {
  label: string;
  bags: number;
  spirit: number;
  heat: number;
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface Reckoning {
  year: number;
  outcomes: LetterOutcome[];
  delivered: { nice: number; naughty: number; played: number; coal: number; coalWrong: number };
  broken: number;
  ledger: LedgerLine[];
  deltas: { bags: number; spirit: number; heat: number };
  before: { bags: number; spirit: number; heat: number };
  after: { bags: number; spirit: number; heat: number };
  score: number;
  potential: number;
  ratio: number;
  grade: Grade;
  /** Badge ids earned this year (see BADGES). */
  badges: string[];
  /** Badge ids earned for the first time in the career. */
  newBadges: string[];
  title: string;
  blurb: string;
  night: NightResult;
  /** True when this Reckoning ended the run (indicted / bankrupt) or the campaign (year 5). */
  final: boolean;
}

export interface GameOver {
  reason: 'bankrupt' | 'indicted' | 'fired';
  year: number;
  month: number;
  title: string;
  blurb: string;
}

export interface Ending {
  id: 'saint' | 'kingpin' | 'balance' | 'survivor';
  title: string;
  blurb: string;
}

// ------------------------------------------------------------------ stats

export interface YearStats {
  dirtyJobs: number;
  cleanJobs: number;
  legitJobs: number;
  hired: number;
  fired: number;
  unionBusts: number;
  strikeMonths: number;
  parties: number;
  layLows: number;
  pepTalks: number;
  overtime: number;
  launders: number;
  researches: number;
  peakHeat: number;
  peakBags: number;
  lowBags: number;
  produced: number;
  rushUnits: number;
  eventsSeen: string[];
  investigations: number;
  exposed: number;
  extraUfos: number;
  raids: number;
  actions: Record<string, number>;
}

export interface CareerStats {
  christmases: number;
  niceDelivered: number;
  naughtyDelivered: number;
  played: number;
  coal: number;
  coalWrong: number;
  broken: number;
  totalScore: number;
  bestGrade: Grade | null;
  grades: Grade[];
  titles: string[];
  ufosDowned: number;
  tipsEarned: number;
  dirtyJobs: number;
  cleanJobs: number;
  /** badge id -> times earned and first year. */
  badges: Record<string, { count: number; firstYear: number }>;
}

// ------------------------------------------------------------------ state

export interface Hidden {
  /** December's full inbox, rolled at the start of the year. Do not show. */
  inbox: { letter: Letter; truth: LetterTruth }[];
  /** Forecast bias per quantity, -1..1 (fog offsets). */
  bias: { letters: number; naughty: number; units: Record<GiftCategory, number> };
}

/** The playable town (docs/TOWN.md). Present on every game started from the title screen. */
export interface TownState {
  /** Seconds into the planning year. */
  t: number;
  /** Bags already paid into each unfinished pad. */
  paid: Record<string, number>;
  /** Finished gifts on the Workshop bench. */
  bench: number;
  /** Gifts in Santa's arms. */
  carry: number;
  /** Gifts packed in the sleigh: December's whole stock. */
  sleigh: number;
  /** Sack upgrades bought (0..3). */
  sack: number;
  /** Fraction of the next gift. */
  prod: number;
  sold: number;
  stashed: number;
  /** Bags earned this run (not net). */
  earned: number;
  /** First-minute guide step; -1 once finished. */
  guide: number;
  /** What turns up and when (seconds), rolled at the start of the year. */
  schedule: { t: number; kind: TownTrouble }[];
  /** Seconds left in which the van pays double. */
  boom?: number;
}
/** Things that turn up. `boom` is the good one: the van pays double for a moment. */
export type TownTrouble = 'humbug' | 'ufo' | 'visitor' | 'boom' | 'stray';

export interface GameState {
  /** Set when the year is played live in the town instead of month by month. */
  town?: TownState;
  version: number;
  seed: number;
  /** RNG draw counter; every random draw advances it. */
  tick: number;
  /** 1-based Christmas number (campaign target 5). */
  year: number;
  /** 0 = January ... 10 = November, 11 = December. */
  month: number;
  phase: Phase;

  focus: number;
  focusMax: number;
  /** Focus change carried into next month (events, strikes). */
  focusNext: number;

  bags: number;
  spirit: number;
  heat: number;
  morale: number;
  /** Consecutive month-ends with Bags below zero. */
  negativeMonths: number;
  strike: boolean;

  elves: Counts<ElfRole>;
  buildings: Counts<BuildingKind>;
  /** Production weights per category (normalised when used). */
  production: Counts<GiftCategory>;
  /** Fractional production carried between months. */
  productionProgress: Counts<GiftCategory>;
  stock: Counts<GiftCategory>;
  reindeer: number;
  /** Reindeer training 0..100. */
  training: number;
  sleigh: Counts<SleighUpgrade>;

  /** 0..1 forecast sharpness. */
  intel: number;
  jobs: JobOffer[];
  /** Flags that reset each month. */
  monthFlags: { overtime: boolean; laidLow: boolean; partied: boolean; research: boolean; trained: boolean; pepTalk: boolean; laundered: boolean };

  pendingEvent: PendingEvent | null;
  december: DecemberState | null;
  reckoning: Reckoning | null;
  gameOver: GameOver | null;
  ending: Ending | null;

  yearStats: YearStats;
  career: CareerStats;
  /** Short log of what happened, newest last. The UI can show the tail as toasts. */
  log: { year: number; month: number; text: string }[];

  hidden: Hidden;
}

export type { NightSetup, NightResult };
