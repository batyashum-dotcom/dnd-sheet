import { describe, expect, it } from 'vitest';
import raw14 from './data/2014.json';
import ru14 from './data/2014.ru.json';
import raw24 from './data/2024.json';
import ru24 from './data/2024.ru.json';
import { buildSrd, extraSourceOf, subclassesOf, subclassFeaturesUpTo, type RawSrd, type RawSrdRu } from '.';
import { buildCharacter, newDraft } from '../../rules/creation';
import { applyLevelUp } from '../../rules/levelup';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);

describe('дополнительные источники (OGL)', () => {
  it('2014: у каждого класса есть подклассы Tome of Heroes; 2024 — только SRD', () => {
    for (const cls of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard']) {
      expect(subclassesOf(srd14, cls, true).filter((s) => s.src === 'toh').length, cls).toBeGreaterThanOrEqual(6);
      expect(subclassesOf(srd14, cls, false).every((s) => !s.src)).toBe(true);
    }
    expect(subclassesOf(srd14, 'warlock', true)).toHaveLength(9);
    expect(srd24.subclasses.some((s) => s.src)).toBe(false);
  });

  it('у подклассов есть описание и умения по уровням', () => {
    const wood = srd14.subclasses.find((s) => s.id === 'toh_old-wood')!;
    expect(wood.text?.en).toMatch(/forest/i);
    const f = subclassFeaturesUpTo(srd14, 'toh_old-wood', 20).map((x) => [x.level, x.name.en]);
    expect(f).toContainEqual([1, 'Sap Magic']);
    expect(f).toContainEqual([14, 'Avatar of the Wood']);
    // Без уровня (расширенный список заклинаний) — на уровне выбора подкласса.
    expect(f).toContainEqual([1, 'Expanded Spell List']);
    expect(extraSourceOf('toh_old-wood_sap-magic')).toBe('toh');
    expect(extraSourceOf('fiend')).toBeUndefined();
  });

  it('создание колдуна 2014 с покровителем «Старый лес» и повышение до 6-го', () => {
    const scores = { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 };
    const c = buildCharacter({ ...newDraft('2014'), scores, level: 5, cls: { kind: 'catalog', key: 'warlock' }, subclassId: 'toh_old-wood', speciesId: 'human' }, srd14, 'ru');
    expect(c.classes[0]!.subclass?.name.en).toBe('Old Wood');
    const names = c.features.map((f) => f.entry.name.en);
    expect(names).toEqual(expect.arrayContaining(['Sap Magic', "Forest's Defender"]));
    expect(names).not.toContain('Predatory Grace');
    const up = applyLevelUp(c, { target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false }, 'ru', srd14);
    expect(up.features.map((f) => f.entry.name.en)).toContain('Predatory Grace');
    expect(up.features.find((f) => f.entry.name.en === 'Predatory Grace')?.origin).toBe('subclass');
  });
});
