import type { Character } from '../model/schema';
import { compute, part, type Computed, type Part } from './modifiers';

export const averageHitDie = (die: number): number => die / 2 + 1;

/**
 * Максимум хитов: 1-й уровень стартового класса — максимум кости,
 * далее записанные броски или среднее; + мод. Тел. за каждый уровень
 * (каждый уровень даёт минимум 1 хит).
 */
export function maxHp(c: Character, conMod: number, halved: boolean): Computed {
  if (c.hp.maxOverride !== undefined) {
    const v = halved ? Math.floor(c.hp.maxOverride / 2) : c.hp.maxOverride;
    return { value: v, calculated: v, parts: [part('part.manual', 'Вручную', c.hp.maxOverride)], overridden: true, modified: false };
  }
  let total = 0;
  let levels = 0;
  const parts: Part[] = [];
  c.classes.forEach((cl, ci) => {
    const dice: number[] = [];
    for (let lvl = 1; lvl <= cl.level; lvl++) {
      const isFirst = ci === 0 && lvl === 1;
      const roll = cl.hpRolls[lvl - 1];
      const die = isFirst ? cl.hitDie : (roll ?? averageHitDie(cl.hitDie));
      dice.push(die);
      total += Math.max(1, die + conMod);
      levels++;
    }
    // «Воин (d10): 10 + 6 + 6» — первый уровень максимум, дальше броски или среднее.
    if (dice.length) parts.push(part('part.hitDice', 'Кости хитов', dice.reduce((a, b) => a + b, 0), { name: { ...cl.entry.name }, params: { die: cl.hitDie, dice: dice.join(' + ') } }));
  });
  const diceSum = parts.reduce((s, p) => s + p.value, 0);
  // Тел. за каждый уровень (каждый уровень даёт минимум 1 хит — тогда слагаемое меньше).
  if (levels) parts.push(part('part.conPerLevel', 'Тел за уровни', total - diceSum, { params: { mod: conMod >= 0 ? `+${conMod}` : `−${-conMod}`, levels } }));
  const r = compute(c, parts, ['hp.max']);
  if (halved) {
    const half = Math.floor(r.value / 2);
    return { ...r, value: half, parts: [...r.parts, part('part.exhaustionHalf', 'Истощение (½)', half - r.value)] };
  }
  return r;
}

export interface HpState {
  current: number;
  temp: number;
  deathSaves: { successes: number; failures: number };
}

/** Урон: сначала временные хиты, потом текущие; не ниже 0. */
export function applyDamage(hp: HpState, amount: number): HpState {
  const dmg = Math.max(0, amount);
  const fromTemp = Math.min(hp.temp, dmg);
  return { ...hp, temp: hp.temp - fromTemp, current: Math.max(0, hp.current - (dmg - fromTemp)) };
}

/** Лечение до максимума; лечение с 0 хитов сбрасывает спасброски от смерти. */
export function applyHealing(hp: HpState, amount: number, max: number): HpState {
  const heal = Math.max(0, amount);
  const current = Math.min(max, hp.current + heal);
  const revived = hp.current === 0 && current > 0;
  return { ...hp, current, deathSaves: revived ? { successes: 0, failures: 0 } : hp.deathSaves };
}

/** Временные хиты не складываются: остаётся большее. */
export function applyTempHp(hp: HpState, amount: number): HpState {
  return { ...hp, temp: Math.max(hp.temp, Math.max(0, amount)) };
}

/** Кости хитов по размеру кости: всего и доступно. */
export function hitDice(c: Character): { die: number; total: number; available: number }[] {
  const totals = new Map<number, number>();
  for (const cl of c.classes) totals.set(cl.hitDie, (totals.get(cl.hitDie) ?? 0) + cl.level);
  return [...totals.entries()]
    .sort(([a], [b]) => b - a)
    .map(([die, total]) => ({
      die,
      total,
      available: Math.max(0, total - (c.hp.hitDiceUsed[String(die)] ?? 0)),
    }));
}
