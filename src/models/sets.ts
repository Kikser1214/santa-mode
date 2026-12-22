/** Which models each part of the game needs. The town loads first; the Night loads behind it. */
import { MODELS as cast } from '../assets/cast';
import { MODELS as city } from '../assets/city';
import { MODELS as hero } from '../assets/hero';
import { MODELS as life } from '../assets/life';
import { MODELS as northpole } from '../assets/northpole';
import { MODELS as tycoon } from '../assets/tycoon';

export const TOWN_MODELS = [...hero, ...cast, ...northpole, ...tycoon, ...life];
export const NIGHT_MODELS = [...hero, ...cast, ...city];
