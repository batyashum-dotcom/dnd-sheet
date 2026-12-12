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
const scores = { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 };
function make(ed: '2014' | '2024', key: ClassKey, level: number, srd: S, skip: string[] = []): Character {
  const d = { ...newDraft(ed), scores, level, cls: { kind: 'catalog' as const, key }, speciesId: 'human' };
  const spells: Record<string, string[]> = {};
  for (const p of spellChoices({ ...d, spells: {} }, srd, scores)) if (!skip.includes(p.key)) spells[p.key] = p.from.slice(0, p.choose);
  return buildCharacter({ ...d, spells }, srd, 'ru');
}
const ch = (c: Character, extra: Partial<LevelUpChoice> = {}): LevelUpChoice =>
  ({ target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false, ...extra });

describe('Таинственный арканум', () => {
  it('колдун 10 → 11: выбор заклинания 6 круга, раз за длинный отдых без ячейки', () => {
    const c = make('2014', 'warlock', 10, srd14);
    const pk = previewLevelUp(c, ch(c), srd14).spellPicks.find((p) => p.key === 'lvl:arcanum')!;
    expect(pk).toMatchObject({ choose: 1, exactLevel: 6, arcanum: true });
    expect(pk.from.every((id) => srd14.byId.spells.get(id)!.level === 6)).toBe(true);
    const next = applyLevelUp(c, ch(c, { spells: { 'lvl:arcanum': [pk.from[0]!] } }), 'ru', srd14);
    expect(next.spells.find((s) => s.entry.ref?.id === pk.from[0])).toMatchObject({
      level: 6, alwaysPrepared: true, freeUses: { max: '1', recharge: 'long', from: 'Таинственный арканум' },
    });
    // На 12-м уровне арканума нет; повторно 6-й круг не предлагается.
    expect(previewLevelUp(next, ch(next), srd14).spellPicks.some((p) => p.arcanum)).toBe(false);
  });

  it('создание колдуна 2024 17-м уровнем: четыре группы арканума (6–9 круг)', () => {
    const c = make('2024', 'warlock', 17, srd24);
    const ar = c.spells.filter((s) => s.freeUses?.from === 'Таинственный арканум').map((s) => s.level).sort();
    expect(ar).toEqual([6, 7, 8, 9]);
  });
});

describe('замена заклинания при повышении', () => {
  it('чародей 2014: убрать известное и взять новое, подготовленность сохраняется', () => {
    const c = make('2014', 'sorcerer', 3, srd14);
    const p = previewLevelUp(c, ch(c), srd14);
    expect(p.swaps.map((o) => o.kind)).toEqual(['spell']);
    const o = p.swaps[0]!;
    const out = o.known[0]!;
    const inId = o.from.find((id) => srd14.byId.spells.get(id)!.level === 2)!;
    const next = applyLevelUp(c, ch(c, { swaps: { spell: { remove: out.id, add: inId } } }), 'ru', srd14);
    expect(next.spells.some((s) => s.id === out.id)).toBe(false);
    expect(next.spells.find((s) => s.entry.ref?.id === inId)).toMatchObject({ prepared: true, classId: c.classes[0]!.id });
    expect(next.spells.length).toBe(c.spells.length);
  });

  it('2024: жрец меняет только заговор, бард — заговор и заклинание; волшебник — ничего', () => {
    const cleric = make('2024', 'cleric', 2, srd24);
    expect(previewLevelUp(cleric, ch(cleric), srd24).swaps.map((o) => o.kind)).toEqual(['cantrip']);
    const bard = make('2024', 'bard', 2, srd24);
    expect(previewLevelUp(bard, ch(bard), srd24).swaps.map((o) => o.kind)).toEqual(['cantrip', 'spell']);
    const wiz = make('2024', 'wizard', 2, srd24);
    expect(previewLevelUp(wiz, ch(wiz), srd24).swaps).toEqual([]);
  });

  it('нельзя взять то, что выбрано в новых заклинаниях этого же уровня', () => {
    const c = make('2014', 'bard', 2, srd14);
    const p = previewLevelUp(c, ch(c), srd14);
    const newId = p.spellPicks.find((x) => x.key === 'lvl:spells')!.from[0]!;
    const next = applyLevelUp(c, ch(c, { spells: { 'lvl:spells': [newId] }, swaps: { spell: { remove: p.swaps[0]!.known[0]!.id, add: newId } } }), 'ru', srd14);
    expect(next.spells.filter((s) => s.entry.ref?.id === newId)).toHaveLength(1);
    expect(next.spells.some((s) => s.id === p.swaps[0]!.known[0]!.id)).toBe(true);
  });
});
