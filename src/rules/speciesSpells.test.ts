import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import type { Character } from '../model/schema';
import { buildCharacter, newDraft, type CreationDraft } from './creation';
import { applyLevelUp, previewLevelUp, type LevelUpChoice } from './levelup';
import { subspeciesOfCharacter } from './speciesSpells';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const scores = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
const make = (edition: '2014' | '2024', p: Partial<CreationDraft>) =>
  buildCharacter({ ...newDraft(edition), scores: { ...scores }, cls: { kind: 'catalog', key: 'fighter' }, ...p }, edition === '2014' ? srd14 : srd24, 'ru');
const up = (c: Character, srd: typeof srd14): Character => {
  const choice: LevelUpChoice = { target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false };
  return applyLevelUp(c, choice, 'ru', srd);
};
const ids = (c: Character) => c.spells.map((s) => s.entry.ref?.id).sort();

describe('заклинания расы при повышении уровня', () => {
  it('тифлинг 2014: Адское возмездие на 3-м, Тьма на 5-м, по разу без ячейки', () => {
    let c = make('2014', { speciesId: 'tiefling', level: 2 });
    expect(ids(c)).toEqual(['thaumaturgy']);
    const choice: LevelUpChoice = { target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false };
    expect(previewLevelUp(c, choice, srd14).speciesSpells.map((x) => x.spell.id)).toEqual(['hellish-rebuke']);
    c = up(c, srd14);
    expect(c.spells.find((s) => s.entry.ref?.id === 'hellish-rebuke')).toMatchObject({ alwaysPrepared: true, freeUses: { max: '1', recharge: 'long', from: 'Тифлинг' } });
    c = up(c, srd14);
    expect(ids(c)).toEqual(['hellish-rebuke', 'thaumaturgy']);
    c = up(c, srd14);
    expect(ids(c)).toEqual(['darkness', 'hellish-rebuke', 'thaumaturgy']);
    expect(previewLevelUp(c, choice, srd14).speciesSpells).toEqual([]);
  });

  it('тифлинг 2024, инфернальное наследие: Огненный снаряд → Адское возмездие → Тьма', () => {
    let c = make('2024', { speciesId: 'tiefling', subspeciesId: 'fiendish-legacy-infernal', level: 2 });
    expect(c.info.subspecies?.ref?.id).toBe('fiendish-legacy-infernal');
    expect(ids(c)).toEqual(['fire-bolt', 'thaumaturgy']);
    c = up(c, srd24);
    expect(ids(c)).toEqual(['fire-bolt', 'hellish-rebuke', 'thaumaturgy']);
  });

  it('старый персонаж без сохранённой линии: линия угадывается по заклинаниям и чертам', () => {
    const made = make('2024', { speciesId: 'elf', subspeciesId: 'elven-lineage-drow', level: 2 });
    const old: Character = { ...made, info: { ...made.info, subspecies: undefined } };
    expect(subspeciesOfCharacter(old, srd24)?.id).toBe('elven-lineage-drow');
    expect(ids(up(old, srd24))).toContain('faerie-fire');
  });

  it('справочник другой редакции расы не применяется', () => {
    const c = make('2014', { speciesId: 'tiefling', level: 2 });
    expect(ids(up(c, srd24))).toEqual(['thaumaturgy']);
  });
});
