import { describe, expect, it } from 'vitest';
import { abilityModifier, proficiencyBonus, ruleEdition } from './core';
import { compute, isSourceActive } from './modifiers';
import { char, item } from './testkit';

describe('abilityModifier', () => {
  it.each([
    [1, -5], [3, -4], [8, -1], [9, -1], [10, 0], [11, 0], [12, 1], [15, 2], [20, 5], [30, 10],
  ])('%i → %i', (score, mod) => expect(abilityModifier(score)).toBe(mod));
});

describe('proficiencyBonus', () => {
  it.each([[1, 2], [4, 2], [5, 3], [8, 3], [9, 4], [12, 4], [13, 5], [16, 5], [17, 6], [20, 6]])(
    'уровень %i → +%i',
    (lvl, pb) => expect(proficiencyBonus(lvl)).toBe(pb),
  );
});

describe('ruleEdition', () => {
  it('берёт базовую редакцию, если нет переопределения', () => {
    expect(ruleEdition(char('2014'), 'exhaustion')).toBe('2014');
  });
  it('переопределение механики побеждает базовую редакцию', () => {
    expect(ruleEdition(char('2014', { ruleOverrides: { exhaustion: '2024' } }), 'exhaustion')).toBe('2024');
  });
});

describe('модификаторы', () => {
  const ring = item('Кольцо защиты', { location: 'equipped', requiresAttunement: true, attuned: true });

  it('суммирует add-модификаторы и помечает значение как изменённое', () => {
    const c = char('2024', {
      modifiers: [{ id: 'm1', target: 'ac', kind: 'add', value: 1, label: 'Кольцо' }],
    });
    const r = compute(c, [{ label: 'База', value: 10 }], ['ac']);
    expect(r).toMatchObject({ value: 11, calculated: 11, modified: true, overridden: false });
  });

  it('set заменяет итог, но сохраняет расчётное значение', () => {
    const c = char('2024', {
      modifiers: [{ id: 'm1', target: 'ac', kind: 'set', value: 18, label: 'Вручную' }],
    });
    const r = compute(c, [{ label: 'База', value: 12 }], ['ac']);
    expect(r).toMatchObject({ value: 18, calculated: 12, overridden: true });
  });

  it('модификатор от предмета действует только пока он надет и настроен', () => {
    const mod = { id: 'm', target: 'ac', kind: 'add' as const, value: 1, label: 'Кольцо', sourceId: ring.id };
    expect(isSourceActive(char('2024', { inventory: [ring], modifiers: [mod] }), ring.id)).toBe(true);
    expect(isSourceActive(char('2024', { inventory: [{ ...ring, attuned: false }] }), ring.id)).toBe(false);
    expect(isSourceActive(char('2024', { inventory: [{ ...ring, location: 'pack' }] }), ring.id)).toBe(false);
    expect(isSourceActive(char('2024'), 'missing')).toBe(false);
  });
});
