import type { Ability, Character } from '../model/schema';
import { abilityPart } from './core';
import { compute, part, type Computed, type Part } from './modifiers';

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
    const armorName = { ...body.entry.name };
    const dexPart =
      a.category === 'light' ? dex : a.category === 'medium' ? Math.min(dex, 2) : 0;
    options.push([
      { label: name, value: a.baseAC, name: armorName },
      ...(a.category !== 'heavy' ? [{ ...abilityPart('dex', dexPart), ...(a.category === 'medium' && dex > 2 ? { params: { max: 2 } } : {}) }] : []),
    ]);
  } else {
    options.push([part('part.unarmored', 'Без доспеха', 10), abilityPart('dex', dex)]);
    for (const cl of c.classes) {
      if (cl.unarmoredDefense === 'barbarian') {
        options.push([part('part.unarmoredDefense', 'Защита без доспехов', 10), abilityPart('dex', dex), abilityPart('con', mods.con)]);
      }
      // Монах: защита без доспехов не работает со щитом.
      if (cl.unarmoredDefense === 'monk' && !shield) {
        options.push([part('part.unarmoredDefense', 'Защита без доспехов', 10), abilityPart('dex', dex), abilityPart('wis', mods.wis)]);
      }
    }
  }
  const sum = (p: Part[]) => p.reduce((s, x) => s + x.value, 0);
  const best = options.reduce((a, b) => (sum(b) > sum(a) ? b : a));
  const parts = [...best];
  if (shield) parts.push({ label: shield.entry.name.ru ?? shield.entry.name.en ?? 'Щит', value: shield.armor!.baseAC, name: { ...shield.entry.name } });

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
