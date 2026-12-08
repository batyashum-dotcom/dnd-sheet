import { createCharacter } from '../model/factory';
import {
  CharacterClass, Item, type Character, type CharacterInput, type Edition,
} from '../model/schema';
import type { z } from 'zod';

/** Хелперы для тестов: компактное создание персонажей, классов и предметов. */

export function char(edition: Edition = '2024', patch: Partial<CharacterInput> = {}): Character {
  return createCharacter(edition, 'Тест', patch);
}

export function cls(
  name: string,
  level: number,
  opts: Partial<z.input<typeof CharacterClass>> & { edition?: Edition } = {},
): CharacterClass {
  const { edition = '2024', ...rest } = opts;
  return CharacterClass.parse({
    id: name,
    entry: { edition, name: { en: name } },
    level,
    hitDie: 8,
    ...rest,
  });
}

export function item(name: string, patch: Partial<z.input<typeof Item>> = {}): Item {
  return Item.parse({ id: name, entry: { edition: '2024', name: { ru: name } }, ...patch });
}

export const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({
  str: { base: str }, dex: { base: dex }, con: { base: con },
  int: { base: int }, wis: { base: wis }, cha: { base: cha },
});
