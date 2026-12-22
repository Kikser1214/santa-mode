/**
 * Every balance number lives here. tools/balance.ts tunes against these.
 */
import type { BuildingKind, ElfRole, GiftCategory } from '../core/types';
import type { SleighUpgrade } from './types';

export const BAL = {
  campaignYears: 5,
  start: {
    bags: 160,
    spirit: 35,
    heat: 8,
    morale: 65,
    focus: 3,
    reindeer: 4,
    elves: { crafter: 3, quant: 0, snitch: 1, handler: 0, fixer: 0, accountant: 0 } as Record<ElfRole, number>,
    buildings: { workshop: 1, mailroom: 1, stable: 1, lab: 0, backroom: 0, barracks: 1, lounge: 0, vault: 0 } as Record<BuildingKind, number>,
    stock: { toys: 4, tech: 1, luxury: 0, copium: 2, contraband: 0, miracles: 0 } as Record<GiftCategory, number>,
  },

  // ---------------------------------------------------------------- elves
  wages: { crafter: 9, quant: 11, snitch: 10, handler: 10, fixer: 14, accountant: 12 } as Record<ElfRole, number>,
  /** Wages grow each year by this fraction. */
  wageGrowth: 0.05,
  hireFee: 15,
  /** Firing pays one month's wage as severance and costs morale. */
  fireMorale: 7,
  barracksCap: [0, 6, 10, 15],
  /** Royalties from Santa mugs: passive income per month. */
  royalties: 15,
  reindeerUpkeep: 3,

  // ---------------------------------------------------------------- morale
  moraleBase: 55,
  moralePerLounge: 8,
  moraleDrift: 0.15,
  moraleSpiritPivot: 40,
  moralePerSpirit: 0.25,
  moraleSpiritMaxPenalty: 15,
  moraleSpiritMaxBonus: 10,
  strikeBelow: 25,
  strikeEndAbove: 35,
  unpaidMorale: 22,
  overtimeMorale: 10,
  overtimeMult: 1.6,
  partyCost: 35,
  partyMorale: 22,
  partyMoralePerLounge: 6,
  pepTalkSpirit: 8,
  pepTalkMorale: 14,

  // ---------------------------------------------------------------- buildings
  /** Cost to reach level 1, 2, 3. */
  buildCost: {
    workshop: [0, 120, 150, 280],
    mailroom: [0, 60, 130, 250],
    stable: [0, 70, 140, 270],
    lab: [0, 120, 220, 380],
    backroom: [0, 90, 180, 320],
    barracks: [0, 60, 130, 250],
    lounge: [0, 70, 140, 260],
    vault: [0, 100, 200, 340],
  } as Record<BuildingKind, number[]>,
  workshopCrafterCap: [0, 4, 7, 11],
  workshopMult: [0, 1, 1.3, 1.6],
  stableCap: [0, 6, 9, 12],
  mailroomRead: [0, 22, 32, 46],
  vaultRate: 0.02,
  vaultCapPerLevel: 12,
  backroomHeatPerUnit: [0, 0.6, 0.45, 0.3],
  labSpiritPerUnit: [0, 3, 2.2, 1.5],

  // ---------------------------------------------------------------- production
  unitsPerCrafter: 1.3,
  material: { toys: 3, tech: 9, luxury: 20, copium: 4, contraband: 10, miracles: 6 } as Record<GiftCategory, number>,
  materialGrowth: 0.06,
  stockCarry: 0.6,

  // ---------------------------------------------------------------- heat
  heatDrift: 1.5,
  heatPerFixer: 4,
  heatCarry: 0.6,
  layLowHeatPerFocus: 5,
  layLowFocus: 2,
  launderCost: 60,
  launderHeat: 8,
  launderHeatPerVault: 3,
  raidHeatFrom: 50,
  raidChanceMax: 0.6,
  raidBagsPct: 0.1,
  raidHeatRelief: 6,
  raidMorale: 8,
  skimHeatAbove: 40,
  skimMoraleBelow: 35,
  skimPct: 0.05,
  skimCutPerAccountant: 0.35,
  wageCutPerAccountant: 0.06,
  wageCutMax: 0.3,

  // ---------------------------------------------------------------- forecast
  intelBasePerMailroom: 0.08,
  intelPerMonth: 0.045,
  intelPerQuant: 0.05,
  intelQuantMailroomBonus: 0.15,
  researchCost: 15,
  researchIntel: 0.12,
  intelCap: 0.95,
  fogLetters: 9,
  fogNaughty: 0.25,
  fogUnits: 0.9, // fraction of the true value at zero intel

  // ---------------------------------------------------------------- reindeer & sleigh
  reindeerCost: 55,
  trainCost: 20,
  trainAmount: 15,
  trainPerHandler: 8,
  trainingCarry: 0.8,
  sleighCost: [0, 70, 150, 260],
  slotsBase: 4,
  slotsPerReindeer: 3,

  // ---------------------------------------------------------------- jobs
  jobsDirtyPerMonth: 2,
  jobsCleanPerMonth: 2,
  jobsLegitPerMonth: 2,
  jobBagsGrowth: 0.15,
  jobHeatGrowth: 0.08,
  jobHeatMult: 1.6,
  dirtyBagsMult: 1.25,

  // ---------------------------------------------------------------- events
  eventChance: 0.6,
  eventBagsGrowth: 0.15,

  // ---------------------------------------------------------------- December
  lettersBase: 20,
  lettersPerYear: 6,
  lettersJitter: 2,
  naughtyShareMin: 0.4,
  naughtyShareMax: 0.62,
  disguisedShare: 0.14,
  disguisedPerYear: 0.03,
  tierWeights: [0.5, 0.35, 0.15],
  tierWeightsShift: 0.03, // per year, from tier 1 to tier 3
  units: [0, 1, 2, 4],
  tierMult: [0, 1, 2, 3.5],
  tip: { toys: 12, tech: 24, luxury: 45, copium: 12, contraband: 38, miracles: 40 } as Record<GiftCategory, number>,
  tipGrowth: 0.1,
  spiritOffer: { toys: 3, tech: 4, luxury: 5, copium: 4, contraband: 0, miracles: 7 } as Record<GiftCategory, number>,
  naughtyHeatPerTier: 2,
  naughtyHeatBase: 1,
  contrabandHeat: 2,
  snitchHoursBase: 2,
  snitchHoursPerSnitch: 3,
  snitchHoursPerMailroom: 1,
  rushMult: 3,

  // ---------------------------------------------------------------- night
  durationSec: 300,
  spiritPerMagic: 2,
  timeslowMagicBonus: 0.2,
  ufosBase: 1,
  ufosPerYear: 1.2,
  turretsBase: 2,
  turretsPerYear: 1.5,
  dronesHeatFrom: 30,
  dronesPerHeat: 1 / 8,
  dronesYearGrowth: 0.2,
  droneHeat: 4,

  // ---------------------------------------------------------------- reckoning
  coalSpiritPerTier: 2,
  coalHeat: 1,
  coalWrongSpiritPerTier: 6,
  playedSpiritPerTier: 3,
  playedHeatPerTier: 1,
  brokenNiceSpiritPerTier: 3,
  brokenNaughtyHeatPerTier: 4,
  boardBonusPerPoint: 1.2,
  points: { nice: 10, naughty: 7, played: 2, coal: 4, coalWrong: -12, broken: -8, wrongDrop: -3, ufo: 2 },
  grades: [
    ['S', 0.88],
    ['A', 0.7],
    ['B', 0.5],
    ['C', 0.35],
    ['D', 0.2],
  ] as [string, number][],

  caps: { spirit: 250, heat: 100, morale: 100 },
} as const;

/** Numbers for the live town (docs/TOWN.md, src/sim/town.ts). Seconds are real seconds. */
export const TOWN = {
  monthSec: 21,
  /** January to November. December is the letters. */
  months: 11,
  start: { spirit: 30, heat: 5, morale: 70, reindeer: 2 },
  firstCash: 60,

  // production
  secPerGift: 2.9,
  crafterCap: [0, 4, 8, 12],
  speedMult: [0, 1, 1.35, 1.75],
  benchCap: [0, 18, 32, 50],
  loungeSpeed: 0.1,

  // carrying
  carry: [8, 13, 20, 30],
  sackCost: [35, 120, 260],
  /** Gifts a hauler elf moves per second, bench to sleigh. */
  haulPerSec: 0.2,
  haulerMax: 3,
  haulerCost: [25, 90, 170],

  // where gifts go
  price: 5,
  pricePerYear: 0.6,
  backroomPrice: 0.3,
  sellHeat: 0.34,
  stashSpirit: 0.15,
  /** Gifts per wish size, times the base 1 / 2 / 4. */
  unitMul: 2,
  /** Tips bring this much of the listed Heat. */
  tipHeat: 0.55,

  // buying things
  build: {
    workshop: [25, 130, 420],
    barracks: [40, 140, 320],
    stable: [45, 150, 320],
    mailroom: [50, 160, 320],
    lounge: [70, 180, 340],
    backroom: [80, 200, 380],
    vault: [90, 220, 400],
    lab: [110, 260, 440],
  } as Record<BuildingKind, number[]>,
  elfCost: 10,
  elfCostStep: 6,
  elfCap: [3, 7, 12, 18],
  reindeerCost: 28,
  reindeerCostStep: 12,
  reindeerCap: [2, 5, 8, 12],
  snitchCost: [40, 90, 150],
  sleighCost: [70, 180, 340],
  priceGrowth: 0.12,

  // the monthly bill
  wage: 2,
  vaultRate: 0.06,
  vaultCap: 22,
  vaultGuard: 0.5,
  unpaidMood: 28,
  moodBase: 62,
  moodPerLounge: 10,
  moodDrift: 0.25,
  candyCost: 30,
  candyMood: 60,

  // heat
  coolPerSec: 0.05,
  bribeFrom: 40,
  bribeCost: 45,
  bribeHeat: 25,
  raidFrom: 50,
  raidBags: 0.22,

  // trouble
  /** The van pays double for this many seconds. */
  boomSec: 16,
  /** Santa alone at the bench, when nobody else will work: seconds per gift. */
  ownHandsSec: 1.5,
  /** The first gifts of the first game come this much faster: nobody should stand and wait in the first half minute. */
  firstGiftsRush: 2.6,
  /** Spirit for bringing a runaway reindeer home. */
  straySpirit: 5,
  /** The longest Night, seconds. The late rounds have over thirty houses. */
  nightMax: 340,
  /** One last-minute gift in December. Far more than the van ever pays: packing early has to win. */
  rushPrice: 20,
  humbugGrab: [4, 6, 8, 10, 12],
  humbugReward: 12,
  ufoReward: 25,
  lettersByHand: 12,
  /** The Night is easier on Heat than in the month-by-month rules: searchlights and broken promises to naughty senders. */
  nightHeat: 0.5,
  /** Share of Heat that follows you into January. */
  heatCarry: 0.45,
  /** Share of leftover packed gifts that survive to next year. */
  carryOver: 0.6,
} as const;

export const SLEIGH_LABELS: Record<SleighUpgrade, { name: string; desc: string }> = {
  speed: { name: 'Runner Polish', desc: 'Faster cruise speed.' },
  handling: { name: 'Power Steering', desc: 'Tighter turns between chimneys.' },
  armor: { name: 'Gingerbread Plating', desc: 'More hits before a crash costs cargo.' },
  coal: { name: 'Coal Launcher', desc: 'More coal lumps to throw at saucers.' },
  timeslow: { name: 'Chrono-Bauble', desc: 'Magic goes further. Needs the Lab at the same level.' },
};

export const ROLE_LABELS: Record<ElfRole, { name: string; desc: string }> = {
  crafter: { name: 'Crafter', desc: 'Turns Bags into gift stock.' },
  quant: { name: 'Quant', desc: "Forecasts December's demand. Sharpens the fog every month." },
  snitch: { name: 'Snitch', desc: 'Investigates letters in December (+3 snitch hours).' },
  handler: { name: 'Handler', desc: 'Trains reindeer every month.' },
  fixer: { name: 'Fixer', desc: 'Makes Heat go away, a little every month.' },
  accountant: { name: 'Accountant', desc: 'Trims wages and catches elves skimming.' },
};

export const BUILDING_LABELS: Record<BuildingKind, { name: string; levels: string[] }> = {
  workshop: { name: 'Workshop', levels: ['', 'Up to 4 crafters on the line.', 'Up to 7 crafters, 30% faster.', 'Up to 11 crafters, 60% faster.'] },
  mailroom: { name: 'Mailroom', levels: ['', 'Reads 22 letters. Basic forecasts.', 'Reads 32 letters. Sharper forecasts, +1 snitch hour.', 'Reads 46 letters. Sharpest forecasts, +1 snitch hour.'] },
  stable: { name: 'Stable', levels: ['', 'Room for 6 reindeer.', 'Room for 9 reindeer.', 'Room for 12 reindeer.'] },
  lab: { name: 'Lab', levels: ['', 'Unlocks miracles (3 Spirit per unit) and Chrono-Bauble I.', 'Miracles cost 2.2 Spirit. Chrono-Bauble II.', 'Miracles cost 1.5 Spirit. Chrono-Bauble III.'] },
  backroom: { name: 'Backroom', levels: ['', 'Unlocks contraband and bigger dirty contracts.', 'Contraband runs cooler. Unlocks the worst contracts.', 'Contraband barely registers.'] },
  barracks: { name: 'Barracks', levels: ['', 'Houses 6 elves.', 'Houses 10 elves.', 'Houses 15 elves.'] },
  lounge: { name: 'Lounge', levels: ['', 'Morale settles higher. Better parties.', 'Morale settles even higher.', 'The elves have a hot tub. They are unbearable.'] },
  vault: { name: 'Vault', levels: ['', '2% monthly interest (max 12). Unlocks laundering.', '4% interest (max 24). Laundering cools more.', '6% interest (max 36). Laundering cools most.'] },
};

export const CATEGORY_LABELS: Record<GiftCategory, string> = {
  toys: 'Toys',
  tech: 'Tech',
  luxury: 'Luxury',
  copium: 'Copium',
  contraband: 'Contraband',
  miracles: 'Miracles',
};
