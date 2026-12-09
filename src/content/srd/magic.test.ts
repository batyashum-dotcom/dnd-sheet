import { describe, expect, it } from 'vitest';
import { deriveSheet } from '../../rules';
import { char, cls } from '../../rules/testkit';
import type { Character, Item, Modifier } from '../../model/schema';
import raw14 from './data/2014.json';
import ru14 from './data/2014.ru.json';
import raw24 from './data/2024.json';
import ru24 from './data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from './index';
import { buildMagicItem, magicPlan, needsSetup } from './magic';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const get = (srd: typeof srd14, id: string) => srd.byId.items.get(`magic-${id}`)!;
const names = (xs: { name: { en?: string } }[]) => xs.map((x) => x.name.en).sort();

/** Персонаж с предметом, надетым и настроенным. */
function wearing(base: Partial<Character>, built: { item: Item; modifiers: Modifier[] }, opts: { attuned?: boolean; location?: Item['location'] } = {}) {
  const item = { ...built.item, location: opts.location ?? 'equipped', attuned: opts.attuned ?? true };
  return char('2024', { classes: [cls('fighter', 1)], ...base, inventory: [...(base.inventory ?? []), item], modifiers: built.modifiers });
}

describe('магические предметы', () => {
  it('Плащ защиты: +1 к КД и спасброскам, только надетый и настроенный', () => {
    const b = buildMagicItem(srd24, get(srd24, 'cloak-of-protection'), 'ru');
    expect(b.item.requiresAttunement).toBe(true);
    const on = deriveSheet(wearing({}, b));
    expect(on.armorClass.value).toBe(11);
    expect(on.saves.wis.value).toBe(1);
    expect(deriveSheet(wearing({}, b, { attuned: false })).armorClass.value).toBe(10);
    expect(deriveSheet(wearing({}, b, { location: 'pack' })).saves.wis.value).toBe(0);
  });

  it('Перчатки мощи огра: Сила не меньше 19, выше — без эффекта', () => {
    const b = buildMagicItem(srd14, get(srd14, 'gauntlets-of-ogre-power'), 'ru');
    const low = deriveSheet(wearing({ abilities: { ...char('2024').abilities, str: { base: 12 } } }, b));
    expect(low.abilities.str.value).toBe(19);
    expect(low.abilities.str.modifier).toBe(4);
    expect(low.abilities.str.parts.at(-1)).toMatchObject({ key: 'part.atLeast', value: 7 });
    const high = deriveSheet(wearing({ abilities: { ...char('2024').abilities, str: { base: 20 } } }, b));
    expect(high.abilities.str.value).toBe(20);
  });

  it('Пояс силы великана 2024: разновидность выбирается', () => {
    const i = get(srd24, 'belt-of-giant-strength');
    expect(needsSetup(magicPlan(srd24, i))).toBe(true);
    const b = buildMagicItem(srd24, i, 'ru', { variantId: 'fire' });
    expect(deriveSheet(wearing({}, b)).abilities.str.value).toBe(25);
    expect(b.item.entry.name.ru).toContain('огненного');
  });

  it('Камень Йоун: +2, но не выше 20', () => {
    const b = buildMagicItem(srd14, get(srd14, 'ioun-stone-of-agility'), 'ru');
    const s = deriveSheet(wearing({ abilities: { ...char('2024').abilities, dex: { base: 19 } } }, b));
    expect(s.abilities.dex.value).toBe(20);
  });

  it('Наручи защиты: только без доспеха и щита', () => {
    const b = buildMagicItem(srd24, get(srd24, 'bracers-of-defense'), 'ru');
    expect(deriveSheet(wearing({}, b)).armorClass.value).toBe(12);
    const shield = buildMagicItem(srd24, get(srd24, 'shield-1'), 'ru').item;
    const s = deriveSheet(wearing({ inventory: [{ ...shield, location: 'equipped' }] }, b));
    expect(s.armorClass.value).toBe(10 + 3);
  });

  it('Кольцо плавания даёт скорость плавания, которой не было', () => {
    const b = buildMagicItem(srd24, get(srd24, 'ring-of-swimming'), 'ru');
    expect(deriveSheet(wearing({}, b)).speed.swim?.value).toBe(40);
    expect(deriveSheet(char('2024', { classes: [cls('fighter', 1)] })).speed.swim).toBeNull();
  });

  it('Оружие +1: основа из справочника, бонус в атаку и урон', () => {
    const i = get(srd24, 'weapon-1');
    const plan = magicPlan(srd24, i);
    expect(plan.base).toBe('weapon');
    expect(plan.bonus).toBe(1);
    const b = buildMagicItem(srd24, i, 'en', { baseId: srd24.items.find((x) => x.name.en === 'Longsword')!.id });
    expect(b.item.entry.name.en).toBe('Longsword +1');
    expect(b.item.weapon).toMatchObject({ damage: '1d8', magicBonus: 1 });
    expect(b.modifiers).toEqual([]);
  });

  it('Основы именных предметов подбираются по тексту', () => {
    expect(names(magicPlan(srd14, get(srd14, 'dwarven-plate')).bases)).toEqual(['Plate Armor']);
    expect(names(magicPlan(srd24, get(srd24, 'dwarven-plate')).bases)).toEqual(['Half Plate Armor', 'Plate Armor']);
    expect(names(magicPlan(srd24, get(srd24, 'energy-bow')).bases)).toEqual(['Longbow', 'Shortbow']);
    expect(names(magicPlan(srd14, get(srd14, 'berserker-axe')).bases)).toEqual(['Battleaxe', 'Greataxe', 'Handaxe']);
    const adamantine = names(magicPlan(srd24, get(srd24, 'adamantine-armor')).bases);
    expect(adamantine).not.toContain('Hide Armor');
    expect(adamantine).toContain('Plate Armor');
    expect(adamantine).not.toContain('Leather Armor');
    expect(magicPlan(srd14, get(srd14, 'sword-of-sharpness')).bases.every((x) => x.weapon!.damageType === 'slashing')).toBe(true);
    expect(magicPlan(srd14, get(srd14, 'ammunition-1')).base).toBeNull();
  });

  it('Доспех +2 и Щит +1 добавляют бонус к КД основы', () => {
    const plate = buildMagicItem(srd14, get(srd14, 'armor-2'), 'en', { baseId: srd14.items.find((x) => x.name.en === 'Plate Armor')!.id });
    expect(plate.item.armor?.baseAC).toBe(20);
    const shield = buildMagicItem(srd24, get(srd24, 'shield-1'), 'en');
    expect(shield.item.armor).toMatchObject({ category: 'shield', baseAC: 3 });
    expect(magicPlan(srd24, get(srd24, 'arrow-catching-shield')).bonus).toBe(0);
  });

  it('Посох силы: боевой посох +2, КД, спасброски и атака заклинаниями +2', () => {
    const b = buildMagicItem(srd14, get(srd14, 'staff-of-power'), 'en');
    expect(b.item.weapon).toMatchObject({ magicBonus: 2 });
    expect(b.modifiers.map((m) => [m.target, m.value]).sort()).toEqual([['ac', 2], ['save.all', 2], ['spell.attack', 2]]);
  });
});
