import type { Character, Localized } from '../model/schema';
import { deriveSheet } from './derive';
import { exhaustionLevel } from './exhaustion';
import { ruleEdition } from './core';
import { hitDice } from './hp';

/**
 * Отдых возвращает НОВОГО персонажа (без мутаций), чтобы его можно было
 * показать в мастере отдыха как предпросмотр и положить в историю отмены.
 */

/** Короткий отдых: восстанавливаются ячейки договора и ресурсы с перезарядкой 'short'. */
export function shortRest(c: Character, hitDiceSpent: Record<number, number> = {}, hpGained = 0, maxHp = Infinity): Character {
  const used = { ...c.hp.hitDiceUsed };
  for (const { die, available } of hitDice(c)) {
    const spend = Math.min(available, hitDiceSpent[die] ?? 0);
    if (spend > 0) used[String(die)] = (used[String(die)] ?? 0) + spend;
  }
  return {
    ...c,
    hp: { ...c.hp, hitDiceUsed: used, current: Math.min(maxHp, c.hp.current + Math.max(0, hpGained)) },
    pactSlotsUsed: 0,
    resources: c.resources.map((r) => (r.recharge === 'short' ? { ...r, used: 0 } : r)),
    spells: c.spells.map((x) => (x.freeUses?.recharge === 'short' && x.freeUses.used ? { ...x, freeUses: { ...x.freeUses, used: 0 } } : x)),
  };
}

/**
 * Длинный отдых: полные хиты, временные хиты пропадают, все ячейки и ресурсы
 * восстанавливаются (кроме ручных; заряды предметов — вручную), истощение −1, спасброски от смерти сбрасываются.
 * Кости хитов: 2014 — половина от общего числа (мин. 1), 2024 — все.
 */
export function longRest(c: Character, maxHp: number): Character {
  const all = ruleEdition(c, 'longRestHitDice') === '2024';
  const used: Record<string, number> = {};
  if (!all) {
    let toRecover = Math.max(1, Math.floor(c.classes.reduce((s, cl) => s + cl.level, 0) / 2));
    // Сначала восстанавливаем крупные кости.
    for (const { die, total, available } of hitDice(c)) {
      const spent = total - available;
      const back = Math.min(spent, toRecover);
      toRecover -= back;
      if (spent - back > 0) used[String(die)] = spent - back;
    }
  }
  const conditions = c.conditions
    .map((x) => (x.id === 'exhaustion' ? { ...x, level: (x.level ?? 1) - 1 } : x))
    .filter((x) => x.id !== 'exhaustion' || (x.level ?? 0) > 0);

  return {
    ...c,
    hp: { ...c.hp, current: maxHp, temp: 0, hitDiceUsed: used, deathSaves: { successes: 0, failures: 0 } },
    conditions,
    slotsUsed: {},
    pactSlotsUsed: 0,
    resources: c.resources.map((r) => (r.recharge === 'manual' ? r : { ...r, used: 0 })),
    spells: c.spells.map((x) => (x.freeUses && x.freeUses.recharge !== 'manual' && x.freeUses.used ? { ...x, freeUses: { ...x.freeUses, used: 0 } } : x)),
  };
}

// ——— Мастер отдыха (§4.5) ———

/**
 * Лечение от потраченных Костей хитов: за каждую кость — бросок + мод. Телосложения,
 * но не меньше 0 (отрицательный модификатор не отнимает хиты).
 */
export function hitDiceHealing(rolls: number[], conMod: number): number {
  return rolls.reduce((sum, r) => sum + Math.max(0, r + conMod), 0);
}

/** Броски кости «5 3 8» или «5, 3»: числа 1…die. error — если что-то не так. */
export function parseRolls(text: string, die: number): { rolls: number[]; error: boolean } {
  const parts = text.split(/[\s,;+]+/).filter(Boolean);
  const rolls = parts.map(Number);
  return { rolls, error: rolls.some((r) => !Number.isInteger(r) || r < 1 || r > die) };
}

/** Короткий отдых с бросками Костей хитов по размерам кости: { 10: [7, 4], 6: [3] }. */
export function shortRestWithRolls(c: Character, rolls: Record<number, number[]>): Character {
  const s = deriveSheet(c);
  const spent: Record<number, number> = {};
  const used: number[] = [];
  for (const { die, available } of hitDice(c)) {
    const r = (rolls[die] ?? []).slice(0, available);
    spent[die] = r.length;
    used.push(...r);
  }
  return shortRest(c, spent, hitDiceHealing(used, s.abilities.con.modifier), s.hp.max.value);
}

/** Длинный отдых: максимум считаем ПОСЛЕ отдыха — снятие истощения 2014 (ур. 4) возвращает половину хитов. */
/**
 * Восполнить заряды предметов (на рассвете — после длинного отдыха): itemId → сколько вернуть
 * (число с кубика) или 'all'. Кубики физические, поэтому число вводит игрок.
 */
export function regainItemCharges(c: Character, regain: Record<string, number | 'all'> = {}): Character {
  if (!Object.keys(regain).length) return c;
  return {
    ...c,
    inventory: c.inventory.map((i) => {
      const n = regain[i.id];
      if (!i.charges || n === undefined) return i;
      const used = n === 'all' ? 0 : Math.max(0, i.charges.used - Math.max(0, Math.floor(n)));
      return used === i.charges.used ? i : { ...i, charges: { ...i.charges, used } };
    }),
  };
}

export function longRestFull(c: Character, regain?: Record<string, number | 'all'>): Character {
  const rested = longRest(regainItemCharges(c, regain), 0);
  return { ...rested, hp: { ...rested.hp, current: deriveSheet(rested).hp.max.value } };
}

export interface RestSummary {
  hp: [number, number];
  tempLost: number;
  hitDice: { die: number; before: number; after: number; total: number }[];
  slotsRestored: number;
  pactRestored: number;
  resources: Localized[];
  exhaustion: [number, number];
  deathSavesReset: boolean;
  /** Заряды предметов: было → стало из максимума. */
  charges: { name: Localized; before: number; after: number; max: number }[];
}

const withSuffix = (n: Localized): Localized => ({
  ...(n.ru || n.en ? { ru: `${n.ru ?? n.en} (без ячейки)` } : {}),
  ...(n.en || n.ru ? { en: `${n.en ?? n.ru} (no slot)` } : {}),
});

/** Что изменится при отдыхе: сравнение персонажа до и после (для предпросмотра). */
export function restSummary(before: Character, after: Character): RestSummary {
  const hdAfter = new Map(hitDice(after).map((h) => [h.die, h.available]));
  const sumUsed = (x: Record<string, number>) => Object.values(x).reduce((a, b) => a + b, 0);
  const ds = before.hp.deathSaves;
  return {
    hp: [before.hp.current, after.hp.current],
    tempLost: before.hp.temp - after.hp.temp,
    hitDice: hitDice(before).map((h) => ({ die: h.die, before: h.available, after: hdAfter.get(h.die) ?? h.available, total: h.total })),
    slotsRestored: sumUsed(before.slotsUsed) - sumUsed(after.slotsUsed),
    pactRestored: before.pactSlotsUsed - after.pactSlotsUsed,
    resources: before.resources
      .filter((r) => r.used > (after.resources.find((x) => x.id === r.id)?.used ?? r.used))
      .map((r) => r.name)
      // Заклинания без ячейки: «Огненный снаряд (без ячейки)».
      .concat(before.spells
        .filter((x) => (x.freeUses?.used ?? 0) > (after.spells.find((y) => y.id === x.id)?.freeUses?.used ?? 0))
        .map((x) => withSuffix(x.entry.name))),
    exhaustion: [exhaustionLevel(before), exhaustionLevel(after)],
    deathSavesReset: (ds.successes > 0 || ds.failures > 0) && after.hp.deathSaves.successes === 0 && after.hp.deathSaves.failures === 0,
    charges: before.inventory.flatMap((i) => {
      const a = after.inventory.find((x) => x.id === i.id)?.charges;
      if (!i.charges || !a || a.used >= i.charges.used) return [];
      return [{ name: i.entry.name, before: i.charges.max - i.charges.used, after: a.max - a.used, max: a.max }];
    }),
  };
}
