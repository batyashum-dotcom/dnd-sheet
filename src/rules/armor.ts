import type { Ability, Character } from '../model/schema';
import { ABILITY_ABBR as ABBR } from './core';
import { compute, type Computed, type Part } from './modifiers';

export interface ArmorClassResult extends Computed {
  /** Есть надетый доспех, а владения им нет. */
  untrainedArmor: boolean;
  /** Сила ниже требования тяжёлого доспеха (−10 фт скорости). */
  strTooLow: boolean;
  stealthDisadvantage: boolean;
}

/**
 * КД: лучший из вариантов — доспех / без доспеха (10 + Лов) / безоружная защита
 * класса; плюс щит, плюс модификаторы 'ac'.
 */
export function armorClass(c: Character, mods: Record<Ability, number>, scores: Record<Ability, number>): ArmorClassResult {
  const equipped = c.inventory.filter((i) => i.location === 'equipped' && i.armor);
  const body = equipped.find((i) => i.armor!.category !== 'shield');
  const shield = equipped.find((i) => i.armor!.category === 'shield');
  const dex = mods.dex;

  const options: Part[][] = [];
  if (body) {
    const a = body.armor!;
    const name = body.entry.name.ru ?? body.entry.name.en ?? 'Доспех';
    const dexPart =
      a.category === 'light' ? dex : a.category === 'medium' ? Math.min(dex, 2) : 0;
    options.push([
      { label: name, value: a.baseAC },
      ...(a.category !== 'heavy' ? [{ label: ABBR.dex, value: dexPart }] : []),
    ]);
  } else {
    options.push([{ label: 'Без доспеха', value: 10 }, { label: ABBR.dex, value: dex }]);
    for (const cl of c.classes) {
      if (cl.unarmoredDefense === 'barbarian') {
        options.push([{ label: 'Защита без доспехов', value: 10 }, { label: ABBR.dex, value: dex }, { label: ABBR.con, value: mods.con }]);
      }
      // Монах: защита без доспехов не работает со щитом.
      if (cl.unarmoredDefense === 'monk' && !shield) {
        options.push([{ label: 'Защита без доспехов', value: 10 }, { label: ABBR.dex, value: dex }, { label: ABBR.wis, value: mods.wis }]);
      }
    }
  }
  const sum = (p: Part[]) => p.reduce((s, x) => s + x.value, 0);
  const best = options.reduce((a, b) => (sum(b) > sum(a) ? b : a));
  const parts = [...best];
  if (shield) parts.push({ label: shield.entry.name.ru ?? shield.entry.name.en ?? 'Щит', value: shield.armor!.baseAC });

  const profs = c.proficiencies.armor.map((s) => s.toLowerCase());
  const untrained = equipped.some((i) => !profs.includes(i.armor!.category));
  const req = body?.armor?.strRequirement;

  return {
    ...compute(c, parts, ['ac']),
    untrainedArmor: untrained,
    strTooLow: req !== undefined && scores.str < req,
    stealthDisadvantage: equipped.some((i) => i.armor!.stealthDisadvantage),
  };
}
