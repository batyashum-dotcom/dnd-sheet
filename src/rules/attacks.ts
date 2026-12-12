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
        ['attack.all', `attack.${w.kind}`, `attack.${item.id}`],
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
  ability: Ability;
  toHit: Computed;
  /** '1' или '1d6+3' (кость Боевых искусств монаха). */
  damage: string;
  damageDie?: string;
  damageParts: Part[];
  /** 2024: Сл спасброска от захвата и толчка (8 + Сил + БМ). */
  grappleShoveDC?: number;
}

/** Кость Боевых искусств монаха по уровню класса. */
export function martialArtsDie(edition: Edition, monkLevel: number): string | undefined {
  if (monkLevel < 1) return undefined;
  const dice = edition === '2024' ? [6, 8, 10, 12] : [4, 6, 8, 10];
  const tier = monkLevel >= 17 ? 3 : monkLevel >= 11 ? 2 : monkLevel >= 5 ? 1 : 0;
  return `1d${dice[tier]}`;
}

/**
 * Безоружный удар (владение есть у всех): 1 + Сил дробящего.
 * Монах (Боевые искусства): Сил или Лов на выбор (лучшая) и кость вместо 1.
 */
export function unarmedStrike(
  c: Character,
  edition: Edition,
  mods: Record<Ability, number>,
  pb: number,
  d20Penalty: number,
  monk?: { level: number; edition: Edition },
): UnarmedStrike {
  const die = monk ? martialArtsDie(monk.edition, monk.level) : undefined;
  const ability: Ability = die && mods.dex > mods.str ? 'dex' : 'str';
  const mod = mods[ability];
  const toHit = compute(
    c,
    [
      abilityPart(ability, mod),
      part('part.proficiency', 'Мастерство', pb),
      ...(d20Penalty ? [part('part.exhaustion', 'Истощение', d20Penalty)] : []),
    ],
    ['attack.all', 'attack.melee', 'attack.unarmed'],
  );
  const damage = die ? `${die}${signed(mod)}` : String(Math.max(0, 1 + mod));
  const damageParts = die ? [abilityPart(ability, mod)] : [part('part.base', 'Базовое', 1), abilityPart(ability, mod)];
  const base = { ability, toHit, damage, damageDie: die, damageParts };
  return edition === '2024' ? { ...base, grappleShoveDC: 8 + mods.str + pb } : base;
}
