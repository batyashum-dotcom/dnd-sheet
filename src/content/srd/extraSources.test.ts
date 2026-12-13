import { describe, expect, it } from 'vitest';
import raw14 from './data/2014.json';
import ru14 from './data/2014.ru.json';
import raw24 from './data/2024.json';
import ru24 from './data/2024.ru.json';
import { buildSrd, extraSourceOf, subclassesOf, subclassFeaturesUpTo, type RawSrd, type RawSrdRu } from '.';
import { buildCharacter, newDraft } from '../../rules/creation';
import { applyLevelUp } from '../../rules/levelup';
import { featOptions } from '../../rules/classChoices';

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

describe('расы, предыстории и черты дополнительных источников', () => {
  const o = srd14.origins;
  it('разбор: бонусы, выборы, языки, скорость, размер', () => {
    const alseid = o.species.find((s) => s.id === 'toh_alseid')!;
    expect(alseid).toMatchObject({ speed: 40, sizes: ['medium'], bonuses: { dex: 2, wis: 1 }, languages: ['common', 'elvish'] });
    expect(o.species.find((s) => s.id === 'toh_drow')).toMatchObject({ languages: ['elvish'], languageChoice: 1 });
    expect(o.subspecies.find((s) => s.id === 'toh_delver')!.bonusChoice).toEqual({ choose: 1, amount: 1, from: ['str', 'dex'] });
    expect(o.species.find((s) => s.id === 'halfling')!.subs).toContain('open5e_stoor-halfling');
    expect(o.species.some((s) => s.id === 'toh_shade')).toBe(false);
    const inn = o.backgrounds.find((b) => b.id === 'toh_innkeeper')!;
    expect(inn).toMatchObject({ skills: ['insight'], skillChoice: { kind: 'skill', choose: 1, from: ['intimidation', 'persuasion'] }, languageChoice: 2 });
    expect(o.backgrounds.find((b) => b.id === 'toh_forest-dweller')).toMatchObject({ tools: ['woodcarvers-tools', 'herbalism-kit'], languages: ['sylvan'] });
    expect(o.feats.find((f) => f.id === 'toh_diehard')!.text.en).toMatch(/Prerequisite: Constitution 13/);
  });

  it('создание: делвер (подраса с выбором бонуса) и трактирщик (выбор навыка, языки)', () => {
    const scores = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
    const c = buildCharacter({
      ...newDraft('2014'), scores, cls: { kind: 'catalog', key: 'fighter' },
      speciesId: 'toh_drow', subspeciesId: 'toh_delver', speciesBonusPicks: ['str'],
      backgroundId: 'toh_innkeeper', choices: { 'skill:background': ['persuasion'] },
    }, srd14, 'ru');
    expect(c.abilities.str.base + (c.modifiers.filter((m) => m.target === 'ability.str').reduce((a, m) => a + m.value, 0))).toBe(16);
    expect(c.proficiencies.skills.insight).toBe(1);
    expect(c.proficiencies.skills.persuasion).toBe(1);
    expect(c.info.species?.name.en).toBe('Delver');
    expect(c.features.some((f) => extraSourceOf(f.entry.ref?.id) === 'toh')).toBe(true);
  });
});

it('черты Tome of Heroes предлагаются вместо увеличения характеристик (2014)', () => {
  const ids = featOptions(srd14, '2014', 'fighter', false).map((f) => f.id);
  expect(ids).toEqual(expect.arrayContaining(['grappler', 'toh_diehard', 'toh_stunning-sniper']));
  expect(extraSourceOf('feat:toh_diehard')).toBe('toh');
});

it('у всех записей дополнительных источников есть русские названия', () => {
  const o = srd14.origins;
  const named = [
    ...srd14.subclasses, ...srd14.features, ...o.species, ...o.subspecies, ...o.backgrounds, ...o.feats,
    ...Object.entries(o.traits).map(([id, t]) => ({ id, name: t.name })),
  ].filter((e) => extraSourceOf(e.id));
  expect(named.length).toBeGreaterThan(700);
  const untranslated = named.filter((e) => !e.name.ru || e.name.ru === e.name.en).map((e) => e.id);
  expect(untranslated).toEqual([]);
  expect(o.backgrounds.find((b) => b.id === 'toh_innkeeper')!.feature!.name.ru).toBe('У меня есть знакомый');
  expect(srd14.subclasses.find((s) => s.id.includes('smuggler'))).toBeTruthy();
  expect(srd14.features.some((f) => (f.name.en ?? '').includes('-s '))).toBe(false);
});
