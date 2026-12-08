import { describe, expect, it } from 'vitest';
import { createCharacter, itemKind, newClass, newItem, newModifier, newResource } from './factory';
import { Character } from './schema';

describe('фабрики новых элементов', () => {
  it('персонаж с новыми элементами проходит схему', () => {
    const c = createCharacter('2024', 'Тест');
    const withAll = {
      ...c,
      classes: [newClass('2014')],
      inventory: [newItem('2024'), newItem('2024', 'armor'), newItem('2024', 'weapon')],
      resources: [newResource()],
      modifiers: [newModifier()],
    };
    expect(Character.safeParse(withAll).success).toBe(true);
  });

  it('тип предмета', () => {
    expect(['gear', 'armor', 'weapon'].map((k) => itemKind(newItem('2024', k as never)))).toEqual(['gear', 'armor', 'weapon']);
  });

  it('новый доспех не надет сразу — не меняет КД без ведома игрока', () => {
    expect(newItem('2024', 'armor').location).toBe('carried');
  });

  it('у каждого элемента уникальный id', () => {
    expect(newClass('2024').id).not.toBe(newClass('2024').id);
  });
});
