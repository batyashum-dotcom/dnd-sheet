import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import { buildCharacter, finalScores, missingChoices, newDraft, type CreationDraft } from './creation';
import { deriveSheet } from './derive';
import { classSpellCounts, maxSpellLevel, pickedSpells, spellChoices } from './creationSpells';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const standard = { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 };

const draft14 = (p: Partial<CreationDraft>): CreationDraft => ({ ...newDraft('2014'), scores: { ...standard }, ...p });
const draft24 = (p: Partial<CreationDraft>): CreationDraft => ({ ...newDraft('2024'), scores: { ...standard }, ...p });
const picks = (d: CreationDraft, srd = d.edition === '2014' ? srd14 : srd24) => spellChoices(d, srd, finalScores(d, srd));

describe('таблицы заклинаний классов', () => {
  it('наивысший круг: полный, полу- и договор', () => {
    expect(maxSpellLevel('wizard', '2014', 5)).toBe(3);
    expect(maxSpellLevel('paladin', '2014', 1)).toBe(0);
    expect(maxSpellLevel('paladin', '2024', 1)).toBe(1);
    expect(maxSpellLevel('paladin', '2024', 5)).toBe(2);
    expect(maxSpellLevel('warlock', '2024', 9)).toBe(5);
  });
  it('количества: известные 2014, подготовленные 2024, книга волшебника', () => {
    const sc = { str: 10, dex: 10, con: 10, int: 16, wis: 16, cha: 10 };
    expect(classSpellCounts('bard', '2014', 1, sc)).toEqual({ cantrips: 2, spells: 4 });
    expect(classSpellCounts('cleric', '2014', 3, sc)).toEqual({ cantrips: 3, spells: 6 }); // Мдр +3 + 3
    expect(classSpellCounts('wizard', '2014', 5, sc)).toEqual({ cantrips: 4, spells: 14, prepared: 8 });
    expect(classSpellCounts('wizard', '2024', 1, sc)).toEqual({ cantrips: 3, spells: 6, prepared: 4 });
    expect(classSpellCounts('ranger', '2014', 1, sc)).toEqual({ cantrips: 0, spells: 0 });
    expect(classSpellCounts('ranger', '2024', 1, sc)).toEqual({ cantrips: 0, spells: 2 });
  });
});

describe('выбор при создании', () => {
  it('волшебник 2014, высший эльф: заговоры класса, книга, заговор расы', () => {
    const d = draft14({ cls: { kind: 'catalog', key: 'wizard' }, speciesId: 'elf', subspeciesId: 'high-elf' });
    const p = picks(d);
    expect(p.map((x) => [x.key, x.choose])).toEqual([['class:cantrips', 3], ['class:spells', 6], ['trait:high-elf-cantrip', 1]]);
    expect(p[1]!.prepared).toBe(4); // Инт 15 + 1 (высший эльф) = 16 → +3, + уровень 1
    expect(p[1]!.from.every((id) => srd14.byId.spells.get(id)!.level === 1)).toBe(true);
    expect(missingChoices(d, srd14).spells).toHaveLength(3);
  });

  it('выбранное попадает в лист: книга — подготовлены первые, остальные нет', () => {
    const base = draft14({ cls: { kind: 'catalog', key: 'wizard' }, speciesId: 'elf', subspeciesId: 'high-elf' });
    const p = picks(base);
    const book = p[1]!.from.slice(0, 6);
    const d: CreationDraft = { ...base, spells: { 'class:cantrips': ['fire-bolt', 'light', 'mage-hand'], 'class:spells': book, 'trait:high-elf-cantrip': ['prestidigitation'] } };
    expect(missingChoices(d, srd14).spells).toEqual([]);
    const c = buildCharacter(d, srd14, 'ru');
    const ids = c.spells.map((s) => s.entry.ref?.id);
    expect(ids).toEqual(expect.arrayContaining(['fire-bolt', 'light', 'mage-hand', 'prestidigitation', ...book]));
    expect(c.spells.filter((s) => s.level === 1 && s.prepared)).toHaveLength(4);
    expect(c.spells.find((s) => s.entry.ref?.id === 'fire-bolt')!.classId).toBe(c.classes[0]!.id);
    expect(pickedSpells({ ...d, spells: { 'class:cantrips': ['fireball'] } }, p[0]!)).toEqual([]); // не заговор — отброшено
  });

  it('2024 мудрец: «Посвящённый в магию (Волшебник)» — 2 заговора и заклинание 1 круга', () => {
    const d = draft24({ cls: { kind: 'catalog', key: 'fighter' }, backgroundId: 'sage' });
    const p = picks(d);
    expect(p.map((x) => [x.key, x.choose, x.lists])).toEqual([['feat:bg:cantrips', 2, ['wizard']], ['feat:bg:spells', 1, ['wizard']]]);
    const c = buildCharacter({ ...d, spells: { 'feat:bg:cantrips': ['fire-bolt', 'light'], 'feat:bg:spells': ['shield'] } }, srd24, 'ru');
    expect(c.spells.find((s) => s.entry.ref?.id === 'shield')).toMatchObject({ prepared: true, alwaysPrepared: true, freeUses: { max: '1', used: 0, recharge: 'long' } });
    expect(c.spells.find((s) => s.entry.ref?.id === 'fire-bolt')!.freeUses).toBeUndefined();
  });

  it('2024 человек с «Посвящённым в магию» через Универсальность: сначала список', () => {
    const d = draft24({ speciesId: 'human', backgroundId: 'soldier', choices: { 'trait:versatile': ['magic-initiate'] } });
    let p = picks(d);
    expect(p[0]).toMatchObject({ key: 'feat:versatile:cantrips', lists: [], from: [] });
    expect(missingChoices(d, srd24).spells).toContain('feat:versatile:cantrips');
    p = picks({ ...d, spells: { 'feat:versatile:list': ['druid'] } });
    expect(p[0]!.lists).toEqual(['druid']);
    expect(p[0]!.from).toContain('druidcraft');
  });

  it('паладин 2014 первого уровня ничего не выбирает; тифлинг знает Чудотворство', () => {
    const d = draft14({ cls: { kind: 'catalog', key: 'paladin' }, speciesId: 'tiefling' });
    expect(picks(d)).toEqual([]);
    const c = buildCharacter(d, srd14, 'ru');
    expect(c.spells.map((s) => s.entry.ref?.id)).toContain('thaumaturgy');
  });

  it('заклинания рас без ячейки: тифлинг 2014 на 5-м, лесной гном 2024 — БМ раз', () => {
    const tief = buildCharacter(draft14({ speciesId: 'tiefling', level: 5, cls: { kind: 'catalog', key: 'fighter' } }), srd14, 'ru');
    expect(tief.spells.filter((s) => s.freeUses).map((s) => s.entry.ref?.id).sort()).toEqual(['darkness', 'hellish-rebuke']);
    const gnome = buildCharacter(draft24({ speciesId: 'gnome', subspeciesId: 'gnomish-lineage-forest-gnome', level: 5, cls: { kind: 'catalog', key: 'fighter' } }), srd24, 'ru');
    const swa = gnome.spells.find((s) => s.entry.ref?.id === 'speak-with-animals')!;
    expect(swa.freeUses).toMatchObject({ max: 'PB', recharge: 'long' });
    expect(deriveSheet(gnome).spellUses[swa.id]!.max).toBe(3);
    expect(gnome.spells.find((s) => s.entry.ref?.id === 'minor-illusion')!.freeUses).toBeUndefined();
  });
});
