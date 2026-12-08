import { describe, expect, it } from 'vitest';
import { newModifier } from '../../model/factory';
import { deriveSheet } from '../../rules';
import { char, cls, item } from '../../rules/testkit';
import { modifierTargets } from './ModifiersEditor';

const t = ((k: string) => k) as never;

describe('цели модификаторов в редакторе', () => {
  // Персонаж, у которого есть всё: заклинатель, оружие, все виды скорости.
  const base = char('2024', {
    classes: [cls('wizard', 3, { spellcasting: { ability: 'int', progression: 'full' } })],
    movement: { walk: 30, fly: 30, swim: 30, climb: 30, burrow: 30 },
    inventory: [item('Кинжал', { location: 'equipped', weapon: { category: 'simple', kind: 'melee', damage: '1d4', damageType: 'колющий' } })],
  });
  const snapshot = (c: typeof base) => JSON.stringify(deriveSheet(c), (_, v) => (typeof v === 'function' ? undefined : v));
  const before = snapshot(base);

  it.each(modifierTargets(t).map((x) => x.value))('«%s» меняет расчёт листа', (target) => {
    const after = snapshot({ ...base, modifiers: [{ ...newModifier(target, 'тест'), value: 2 }] });
    expect(after).not.toBe(before);
  });

  it('неизвестные цели из импорта не теряются', () => {
    expect(modifierTargets(t, ['attack.xyz']).at(-1)).toEqual({ value: 'attack.xyz', label: 'attack.xyz' });
  });
});
