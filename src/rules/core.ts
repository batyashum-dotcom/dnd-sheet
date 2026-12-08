import type { Ability, Character, Edition, RuleKey } from '../model/schema';

export const ABILITY_ABBR: Record<Ability, string> = {
  str: 'Сил', dex: 'Лов', con: 'Тел', int: 'Инт', wis: 'Мдр', cha: 'Хар',
};

/** Слагаемое «модификатор характеристики». */
export const abilityPart = (a: Ability, value: number) => ({ label: ABILITY_ABBR[a], value, key: `ability.${a}` });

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

/** Порог опыта для уровней 1–20 (одинаков в 2014 и 2024). */
export const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
] as const;

/** Уровень, который даёт этот опыт (1–20). */
export function levelForXp(xp: number): number {
  let lvl = 1;
  for (let i = 1; i < XP_THRESHOLDS.length; i++) if (xp >= XP_THRESHOLDS[i]!) lvl = i + 1;
  return lvl;
}

/** Опыт для следующего уровня после level; undefined на 20-м. */
export const xpForNextLevel = (level: number): number | undefined => XP_THRESHOLDS[Math.max(1, level)];
