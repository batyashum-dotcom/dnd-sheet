import { describe, expect, it } from 'vitest';
import { createCharacter } from './factory';
import { CharacterImportError, parseCharacter } from './migrate';

describe('parseCharacter', () => {
  it('JSON round-trip без потерь', () => {
    const c = createCharacter('2024', 'Арвен');
    expect(parseCharacter(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
  it('отклоняет мусор и файлы из будущей версии', () => {
    expect(() => parseCharacter(null)).toThrow(CharacterImportError);
    expect(() => parseCharacter({ schemaVersion: 1, id: 'x' })).toThrow(CharacterImportError);
    expect(() => parseCharacter({ ...createCharacter('2014'), schemaVersion: 99 })).toThrow(/более новой/);
  });
});
