import type { Ability, Character, Edition, RuleKey } from '../model/schema';

export const ABILITY_ABBR: Record<Ability, string> = {
  str: 'Сил', dex: 'Лов', con: 'Тел', int: 'Инт', wis: 'Мдр', cha: 'Хар',
};

export const abilityModifier = (score: number): number => Math.floor((score - 10) / 2);

/** Бонус мастерства по общему уровню: 1–4 → +2 … 17–20 → +6. */
export const proficiencyBonus = (totalLevel: number): number =>
  2 + Math.floor((Math.max(1, Math.min(20, totalLevel)) - 1) / 4);

export const totalLevel = (c: Character): number =>
  c.classes.reduce((sum, cl) => sum + cl.level, 0);

/** Редакция, по правилам которой считается механика: переопределение или базовая. */
export const ruleEdition = (c: Character, key: RuleKey): Edition =>
  c.ruleOverrides[key] ?? c.baseEdition;

export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));
