import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, spellFromSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import type { ClassKey } from '../content/classes';
import { SUBCLASS_EXPANDED, SUBCLASS_SPELLS } from '../content/subclassSpells';
import type { Character } from '../model/schema';
import { buildCharacter, newDraft } from './creation';
import { applyLevelUp, previewLevelUp, type LevelUpChoice } from './levelup';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const scores = { str: 14, dex: 10, con: 13, int: 8, wis: 15, cha: 12 };
const make = (ed: '2014' | '2024', key: ClassKey, level: number, subclassId?: string) =>
  buildCharacter({ ...newDraft(ed), scores, level, cls: { kind: 'catalog', key }, speciesId: 'human', ...(subclassId ? { subclassId } : {}) }, ed === '2014' ? srd14 : srd24, 'ru');
const choice = (c: Character, subclassId?: string): LevelUpChoice =>
  ({ target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false, ...(subclassId ? { subclassId } : {}) });
const always = (c: Character) => c.spells.filter((s) => s.alwaysPrepared).map((s) => s.entry.ref?.id).sort();

describe('заклинания подкласса', () => {
  it('все id есть в справочнике редакции подкласса', () => {
    for (const [sub, table] of Object.entries(SUBCLASS_SPELLS)) {
      const srd = srd14.subclasses.some((s) => s.id === sub) ? srd14 : srd24;
      expect(srd.subclasses.some((s) => s.id === sub), sub).toBe(true);
      for (const id of Object.values(table).flat()) expect(srd.byId.spells.has(id), `${sub}: ${id}`).toBe(true);
    }
    for (const id of SUBCLASS_EXPANDED.fiend!) expect(srd14.byId.spells.has(id), id).toBe(true);
  });

  it('паладин 2024, 2 → 3 с клятвой Преданности: два заклинания всегда подготовлены', () => {
    const c = make('2024', 'paladin', 2);
    const p = previewLevelUp(c, choice(c, 'oath-of-devotion'), srd24);
    expect(p.subclassSpells.map((s) => s.id)).toEqual(['protection-from-evil-and-good', 'shield-of-faith']);
    const next = applyLevelUp(c, choice(c, 'oath-of-devotion'), 'ru', srd24);
    expect(always(next)).toEqual(['protection-from-evil-and-good', 'shield-of-faith']);
    expect(next.spells.find((s) => s.entry.ref?.id === 'shield-of-faith')).toMatchObject({ prepared: true, classId: c.classes[0]!.id });
    // 4 → 5: Помощь и Область истины.
    let x = applyLevelUp(next, choice(next), 'ru', srd24);
    x = applyLevelUp(x, choice(x), 'ru', srd24);
    expect(always(x)).toContain('zone-of-truth');
  });

  it('жрец 2014, домен Жизни при создании 5-м уровнем: 6 заклинаний домена', () => {
    const c = make('2014', 'cleric', 5, 'life');
    expect(always(c)).toEqual(['beacon-of-hope', 'bless', 'cure-wounds', 'lesser-restoration', 'revivify', 'spiritual-weapon']);
  });

  it('заклинание, уже выбранное как обычное, становится «всегда подготовленным» без дубля', () => {
    const c = make('2024', 'cleric', 2);
    const bless = { ...spellFromSrd(srd24, srd24.byId.spells.get('bless')!, c.classes[0]!.id), prepared: true };
    const withBless: Character = { ...c, spells: [...c.spells, bless] };
    const next = applyLevelUp(withBless, choice(withBless, 'life-domain'), 'ru', srd24);
    expect(next.spells.filter((s) => s.entry.ref?.id === 'bless')).toHaveLength(1);
    expect(next.spells.find((s) => s.entry.ref?.id === 'bless')!.alwaysPrepared).toBe(true);
  });

  it('колдун 2014 с Исчадием: расширенный список в выборе заклинаний', () => {
    const c = make('2014', 'warlock', 2, 'fiend');
    const pick = previewLevelUp(c, choice(c), srd14).spellPicks.find((p) => p.key === 'lvl:spells')!;
    expect(pick.from).toContain('burning-hands');
    expect(pick.from).toContain('scorching-ray');
    expect(pick.from).not.toContain('fireball');
  });
});
