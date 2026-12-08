import type { Character } from '../model/schema';
import { clamp, ruleEdition } from './core';

export interface ExhaustionEffects {
  level: number;
  /** Штраф ко всем броскам d20 (2024: −2 за уровень). */
  d20Penalty: number;
  /** Помеха на проверки характеристик (2014, ур. 1+). */
  checkDisadvantage: boolean;
  /** Помеха на атаки и спасброски (2014, ур. 3+). */
  attackSaveDisadvantage: boolean;
  /** Множитель скорости (2014: ½ на ур. 2+, 0 на ур. 5+). */
  speedMultiplier: number;
  /** Вычет из скорости в футах (2024: −5 за уровень). */
  speedPenalty: number;
  /** Максимум хитов уменьшен вдвое (2014, ур. 4+). */
  hpMaxHalved: boolean;
  dead: boolean;
}

export const exhaustionLevel = (c: Character): number =>
  clamp(c.conditions.find((x) => x.id === 'exhaustion')?.level ?? 0, 0, 6);

export function exhaustionEffects(c: Character): ExhaustionEffects {
  const level = exhaustionLevel(c);
  if (ruleEdition(c, 'exhaustion') === '2024') {
    return {
      level,
      d20Penalty: -2 * level,
      checkDisadvantage: false,
      attackSaveDisadvantage: false,
      speedMultiplier: 1,
      speedPenalty: 5 * level,
      hpMaxHalved: false,
      dead: level >= 6,
    };
  }
  return {
    level,
    d20Penalty: 0,
    checkDisadvantage: level >= 1,
    attackSaveDisadvantage: level >= 3,
    speedMultiplier: level >= 5 ? 0 : level >= 2 ? 0.5 : 1,
    speedPenalty: 0,
    hpMaxHalved: level >= 4,
    dead: level >= 6,
  };
}
