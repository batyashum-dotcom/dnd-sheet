import {
  Character, CharacterClass, CURRENT_SCHEMA_VERSION, Item, Modifier, Resource,
  type CharacterInput, type Edition, type Localized,
} from './schema';

export const newId = (): string => crypto.randomUUID();

/** Новый пустой персонаж: все характеристики 10, без классов. */
export function createCharacter(
  edition: Edition,
  name = '',
  overrides: Partial<CharacterInput> = {},
): Character {
  const now = new Date().toISOString();
  const input: CharacterInput = {
    id: newId(),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    baseEdition: edition,
    info: { name },
    abilities: {
      str: { base: 10 }, dex: { base: 10 }, con: { base: 10 },
      int: { base: 10 }, wis: { base: 10 }, cha: { base: 10 },
    },
    proficiencies: {},
    hp: { current: 0 },
    ...overrides,
  };
  return Character.parse(input);
}

// --- Новые элементы листа (значения по умолчанию для редактора) ---

export function newClass(edition: Edition, name: Localized = {}): CharacterClass {
  return CharacterClass.parse({ id: newId(), entry: { edition, name }, level: 1, hitDie: 8 });
}

export type ItemKind = 'gear' | 'armor' | 'weapon';

export function newItem(edition: Edition, kind: ItemKind = 'gear', name: Localized = {}): Item {
  return Item.parse({
    id: newId(),
    entry: { edition, name },
    ...(kind === 'armor' ? { armor: { category: 'light', baseAC: 11 }, location: 'carried' } : {}),
    ...(kind === 'weapon'
      ? { weapon: { category: 'simple', kind: 'melee', damage: '1d6', damageType: '' } }
      : {}),
  });
}

export function newResource(name: Localized = {}): Resource {
  return Resource.parse({ id: newId(), name, max: '1', recharge: 'long' });
}

export function newModifier(target = 'ac', label = ''): Modifier {
  return Modifier.parse({ id: newId(), target, kind: 'add', value: 1, label });
}

/** Тип предмета для редактора: доспех и оружие взаимоисключающие. */
export const itemKind = (i: Item): ItemKind => (i.armor ? 'armor' : i.weapon ? 'weapon' : 'gear');
