import { describe, expect, it } from 'vitest';
import { classCasterLevel, fullCasterSlots, spellSlots } from './spellcasting';
import { char, cls } from './testkit';

const full = (name: string, level: number, edition: '2014' | '2024' = '2024') =>
  cls(name, level, { edition, spellcasting: { ability: 'int', progression: 'full' } });
const half = (name: string, level: number, edition: '2014' | '2024') =>
  cls(name, level, { edition, spellcasting: { ability: 'cha', progression: 'half' } });
const third = (name: string, level: number) =>
  cls(name, level, { edition: '2014', spellcasting: { ability: 'int', progression: 'third' } });
const pact = (level: number) =>
  cls('warlock', level, { spellcasting: { ability: 'cha', progression: 'pact' } });

describe('таблица полного заклинателя', () => {
  it.each([
    [1, [2]], [3, [4, 2]], [5, [4, 3, 2]], [9, [4, 3, 3, 3, 1]],
    [11, [4, 3, 3, 3, 2, 1]], [17, [4, 3, 3, 3, 2, 1, 1, 1, 1]], [20, [4, 3, 3, 3, 3, 2, 2, 1, 1]],
  ])('уровень %i', (lvl, slots) => expect(fullCasterSlots(lvl)).toEqual(slots));
});

describe('полузаклинатели: зависит от редакции класса', () => {
  it('паладин 2014 1-го уровня без ячеек, 2024 — с двумя', () => {
    expect(spellSlots(char('2014', { classes: [half('paladin', 1, '2014')] })).slots).toEqual([]);
    expect(spellSlots(char('2024', { classes: [half('paladin', 1, '2024')] })).slots).toEqual([2]);
  });

  it('одиночный паладин 2014 5-го уровня: 4/2', () => {
    expect(spellSlots(char('2014', { classes: [half('paladin', 5, '2014')] })).slots).toEqual([4, 2]);
  });

  it('мультикласс: 2014 округляет вниз, 2024 вверх', () => {
    expect(classCasterLevel(half('paladin', 3, '2014'), true)).toBe(1);
    expect(classCasterLevel(half('paladin', 3, '2024'), true)).toBe(2);
  });

  it('волшебник 3 + паладин 2014 5 → уровень заклинателя 5', () => {
    const c = char('2014', { classes: [full('wizard', 3, '2014'), half('paladin', 5, '2014')] });
    expect(spellSlots(c)).toMatchObject({ casterLevel: 5, slots: [4, 3, 2] });
  });
});

describe('треть-заклинатели', () => {
  it('мистический рыцарь 3-го уровня один: 2 ячейки; 2-го — нет', () => {
    expect(spellSlots(char('2014', { classes: [third('fighter', 3)] })).slots).toEqual([2]);
    expect(spellSlots(char('2014', { classes: [third('fighter', 2)] })).slots).toEqual([]);
  });
  it('в мультиклассе — треть уровня вниз', () => {
    expect(classCasterLevel(third('fighter', 8), true)).toBe(2);
  });
});

describe('магия договора', () => {
  it.each([
    [1, 1, 1], [2, 2, 1], [3, 2, 2], [5, 2, 3], [9, 2, 5], [11, 3, 5], [17, 4, 5],
  ])('колдун %i: %i ячеек %i-го уровня', (lvl, count, level) => {
    expect(spellSlots(char('2024', { classes: [pact(lvl)] })).pact).toEqual({ count, level });
  });

  it('ячейки договора не смешиваются с обычными', () => {
    const c = char('2024', { classes: [full('cleric', 2), pact(3)] });
    expect(spellSlots(c)).toMatchObject({ casterLevel: 2, slots: [3], pact: { count: 2, level: 2 } });
  });
});
