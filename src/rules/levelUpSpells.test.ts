import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import type { ClassKey } from '../content/classes';
import type { Character } from '../model/schema';
import { buildCharacter, newDraft } from './creation';
import { spellChoices } from './creationSpells';
import { applyLevelUp, previewLevelUp, type LevelUpChoice } from './levelup';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
type S = typeof srd14;

/** Персонаж с полностью выбранными при создании заклинаниями (первые по списку). */
function make(edition: '2014' | '2024', key: ClassKey, level: number, scores = { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }): Character {
  const srd = edition === '2014' ? srd14 : srd24;
  const d = { ...newDraft(edition), scores, level, cls: { kind: 'catalog' as const, key }, speciesId: 'human' };
  const spells: Record<string, string[]> = {};
  for (const p of spellChoices({ ...d, spells: {} }, srd, scores)) spells[p.key] = p.from.slice(0, p.choose);
  return buildCharacter({ ...d, spells }, srd, 'ru');
}
const choiceFor = (c: Character, spells?: Record<string, string[]>): LevelUpChoice =>
  ({ target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false, ...(spells ? { spells } : {}) });
const picks = (c: Character, srd: S) => previewLevelUp(c, choiceFor(c), srd).spellPicks.map((p) => [p.key, p.choose, p.maxLevel]);

describe('новые заклинания при повышении уровня', () => {
  it('чародей 2014, 3 → 4: заговор и заклинание до 2-го круга', () => {
    expect(picks(make('2014', 'sorcerer', 3), srd14)).toEqual([['lvl:cantrips', 1, 0], ['lvl:spells', 1, 2]]);
  });

  it('волшебник 2014, 1 → 2: два заклинания в книгу, подготовлено по Инт + уровень', () => {
    const c = make('2014', 'wizard', 1);
    const [p] = previewLevelUp(c, choiceFor(c), srd14).spellPicks;
    expect(p).toMatchObject({ key: 'lvl:spells', choose: 2, maxLevel: 1, prepared: 5 });
    // Уже в книге — не предлагаются.
    expect(p!.from.some((id) => c.spells.some((s) => s.entry.ref?.id === id))).toBe(false);
    const next = applyLevelUp(c, choiceFor(c, { 'lvl:spells': p!.from.slice(0, 2) }), 'ru', srd14);
    const book = next.spells.filter((s) => s.level > 0);
    expect(book).toHaveLength(8);
    expect(book.filter((s) => s.prepared)).toHaveLength(5);
    expect(book.every((s) => s.classId === c.classes[0]!.id)).toBe(true);
  });

  it('жрец 2024, 3 → 4: заговор и подготовленное заклинание; выбор добавляется в лист', () => {
    const c = make('2024', 'cleric', 3);
    const pk = previewLevelUp(c, choiceFor(c), srd24).spellPicks;
    expect(pk.map((p) => [p.key, p.choose])).toEqual([['lvl:cantrips', 1], ['lvl:spells', 1]]);
    const chosen = { 'lvl:cantrips': [pk[0]!.from[0]!], 'lvl:spells': [pk[1]!.from.at(-1)!] };
    const next = applyLevelUp(c, choiceFor(c, chosen), 'ru', srd24);
    expect(next.spells.length).toBe(c.spells.length + 2);
    expect(next.spells.at(-1)).toMatchObject({ prepared: true, level: 2 });
  });

  it('воин без заклинаний и уровень без прибавки — ничего не предлагается', () => {
    expect(picks(make('2024', 'fighter', 2), srd24)).toEqual([]);
    // Колдун 2014, 10 → 11: заговоров и известных не прибавляется.
    expect(picks(make('2014', 'warlock', 10, { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }), srd14)).toEqual([['lvl:spells', 1, 5], ['lvl:arcanum', 1, 6]]);
  });

  it('не выбрано — ничего не добавляется', () => {
    const c = make('2014', 'bard', 2);
    expect(applyLevelUp(c, choiceFor(c), 'ru', srd14).spells.length).toBe(c.spells.length);
  });
});
