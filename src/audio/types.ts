export type MusicTrack = 'title' | 'planning' | 'mailroom' | 'night' | 'reckoning' | 'off';

export type Sfx =
  | 'click' | 'hover' | 'deny'
  | 'cash' | 'spirit' | 'heat'
  | 'build' | 'hire' | 'month' | 'event'
  | 'letter-open' | 'stamp-nice' | 'stamp-naughty' | 'investigate'
  | 'drop' | 'deliver' | 'miss' | 'boost' | 'time-slow' | 'hit' | 'crash'
  | 'coal-throw' | 'ufo-beam' | 'ufo-down' | 'turret-fire' | 'alarm' | 'bell'
  | 'badge' | 'win' | 'fail'
  /** The town: gifts hopping, coins pouring, snowballs. */
  | 'pop' | 'coin' | 'throw' | 'splat'
  /** A rocket bursting overhead; the dog; the toy train. */
  | 'firework' | 'bark' | 'whistle';

export interface FlightAudioState {
  /** 0..1 of top speed. */
  speed: number;
  boost: boolean;
  /** 0..1, how close to sunrise: music tension rises. */
  urgency: number;
}

export interface GameAudio {
  /** Call from the first user gesture (browsers block audio before that). Safe to call repeatedly. */
  init(): void;
  music(track: MusicTrack): void;
  /** `semis` shifts the pitch (gifts hopping onto a stack climb the scale). */
  sfx(name: Sfx, opts?: { volume?: number; pan?: number; semis?: number }): void;
  /** Continuous wind/bells/engine bed during The Night. Pass null to stop it. */
  flight(state: FlightAudioState | null): void;
  setVolume(kind: 'master' | 'music' | 'sfx', value: number): void;
  mute(on: boolean): void;
}
