import type { Ability, Character, Edition, Item, Localized } from '../model/schema';
import { abilityPart } from './core';
import { compute, part, type Computed, type Part } from './modifiers';

export interface WeaponAttack {
  itemId: string;
  name: Localized;
  ability: Ability;
  toHit: Computed;
  /** '1d8+3' */
  damage: string;
  /** Из чего бонус урона: модификатор и магия (кость — в damageDie). */
  damageDie: string;
  damageParts: Part[];
  versatileDamage?: string;
  damageType: string;
  mastery?: string;
}

const signed = (n: number) => (n === 0 ? '' : n > 0 ? `+${n}` : `${n}`);

/** Характеристика атаки: дальнобойное — Лов; фехтовальное — лучшая из Сил/Лов; иначе Сил. */
export function weaponAbility(item: Item, mods: Record<Ability, number>): Ability {
  const w = item.weapon!;
  if (w.properties.includes('finesse')) return mods.dex > mods.str ? 'dex' : 'str';
  return w.kind === 'ranged' ? 'dex' : 'str';
}

export function weaponAttacks(
  c: Character,
  mods: Record<Ability, number>,
  pb: number,
  d20Penalty: number,
): WeaponAttack[] {
  return c.inventory
    .filter((i) => i.weapon && i.location === 'equipped')
    .map((item) => {
      const w = item.weapon!;
      const ability = weaponAbility(item, mods);
      const mod = mods[ability];
      const toHit = compute(
        c,
        [
          abilityPart(ability, mod),
          ...(w.proficient ? [part('part.proficiency', 'Мастерство', pb)] : []),
          ...(w.magicBonus ? [part('part.magic', 'Магия', w.magicBonus)] : []),
          ...(d20Penalty ? [part('part.exhaustion', 'Истощение', d20Penalty)] : []),
        ],
        ['attack.all', `attack.${item.id}`],
      );
      const dmgBonus = mod + w.magicBonus;
      return {
        itemId: item.id,
        name: item.entry.name,
        ability,
        toHit,
        damage: `${w.damage}${signed(dmgBonus)}`,
        damageDie: w.damage,
        damageParts: [abilityPart(ability, mod), ...(w.magicBonus ? [part('part.magic', 'Магия', w.magicBonus)] : [])],
        versatileDamage: w.versatileDamage ? `${w.versatileDamage}${signed(dmgBonus)}` : undefined,
        damageType: w.damageType,
        mastery: w.mastery,
      };
    });
}

export interface UnarmedStrike {
  toHit: number;
  damage: number;
  /** 2024: Сл спасброска от захвата и толчка (8 + Сил + БМ). */
  grappleShoveDC?: number;
}

/** Безоружный удар (владение есть у всех). 1 + Сил дробящего в обеих редакциях. */
export function unarmedStrike(edition: Edition, strMod: number, pb: number, d20Penalty: number): UnarmedStrike {
  const base = { toHit: strMod + pb + d20Penalty, damage: Math.max(0, 1 + strMod) };
  return edition === '2024' ? { ...base, grappleShoveDC: 8 + strMod + pb } : base;
}
