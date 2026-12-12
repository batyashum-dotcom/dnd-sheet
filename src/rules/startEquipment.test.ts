import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import type { ClassKey } from '../content/classes';
import { buildCharacter, newDraft, type CreationDraft } from './creation';
import { deriveSheet } from './derive';
import { missingStartPicks, startGroups } from './startEquipment';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const scores = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
const draft = (ed: '2014' | '2024', key: ClassKey, bg: string, extra: Partial<CreationDraft> = {}): CreationDraft =>
  ({ ...newDraft(ed), scores, cls: { kind: 'catalog', key }, speciesId: 'human', backgroundId: bg, ...extra });
const inv = (c: ReturnType<typeof buildCharacter>) => c.inventory.map((i) => `${i.quantity}×${i.entry.ref?.id}${i.location === 'equipped' ? '*' : ''}`);

describe('стартовое снаряжение', () => {
  it('у всех классов обеих редакций есть наборы, все предметы в справочнике', () => {
    for (const srd of [srd14, srd24]) {
      const keys = Object.keys(srd.startEquip.classes);
      expect(keys).toHaveLength(12);
      for (const k of keys) for (const g of startGroups(srd, 'classes', k)) for (const o of g.options) for (const e of o.items) {
        if ('id' in e) expect(srd.byId.items.has(e.id), `${srd.edition} ${k} ${e.id}`).toBe(true);
        else expect(e.of.length, `${srd.edition} ${k} ${e.cat}`).toBeGreaterThan(0);
      }
    }
  });

  it('2024 воин, вариант A и Прислужник: доспех надет, КД 16, золото сложено', () => {
    const d = draft('2024', 'fighter', 'acolyte', { equipment: { clsKey: 'fighter', cls: { 0: { opt: 0 } }, bgKey: 'acolyte', bg: { 0: { opt: 0, picks: { 2: ['amulet'] } } } } });
    const c = buildCharacter(d, srd24, 'ru');
    expect(inv(c)).toEqual(expect.arrayContaining(['1×chain-mail*', '1×greatsword*', '8×javelin*', '1×dungeoneer-pack', '1×amulet', '10×parchment']));
    expect(c.currency.gp).toBe(4 + 8);
    expect(deriveSheet(c).armorClass.value).toBe(16);
  });

  it('2024 вариант «только золото»', () => {
    const c = buildCharacter(draft('2024', 'fighter', 'acolyte', { equipment: { clsKey: 'fighter', cls: { 0: { opt: 2 } }, bgKey: 'acolyte', bg: { 0: { opt: 1 } } } }), srd24, 'ru');
    expect(c.inventory).toEqual([]);
    expect(c.currency.gp).toBe(155 + 50);
  });

  it('2014 воин: выбор воинского оружия, щит надет; по умолчанию — первые варианты', () => {
    const d = draft('2014', 'fighter', 'acolyte', { equipment: { clsKey: 'fighter', cls: { 1: { opt: 0, picks: { 0: ['longsword'] } } } } });
    const c = buildCharacter(d, srd14, 'ru');
    expect(inv(c)).toEqual(expect.arrayContaining(['1×chain-mail*', '1×longsword*', '1×shield*', '1×crossbow-light*', '20×crossbow-bolt', '1×dungeoneers-pack', '1×clothes-common']));
    expect(deriveSheet(c).armorClass.value).toBe(18);
    expect(c.currency.gp).toBe(15);
    // Не выбран святой символ Прислужника.
    expect(missingStartPicks(startGroups(srd14, 'backgrounds', 'acolyte'), {})).toBe(1);
  });

  it('2014: золото вместо набора класса; выборы другого класса не применяются', () => {
    const c = buildCharacter(draft('2014', 'wizard', 'acolyte', { equipment: { clsKey: 'wizard', classGold: 80 } }), srd14, 'ru');
    expect(c.inventory.map((i) => i.entry.ref?.id)).toEqual(['clothes-common', 'pouch']);
    expect(c.currency.gp).toBe(80 + 15);
    const other = buildCharacter(draft('2014', 'rogue', 'acolyte', { equipment: { clsKey: 'wizard', classGold: 80 } }), srd14, 'ru');
    expect(other.inventory.some((i) => i.entry.ref?.id === 'rapier')).toBe(true);
  });

  it('«Ничего не добавлять» — инвентарь пуст', () => {
    const c = buildCharacter(draft('2024', 'fighter', 'acolyte', { equipment: undefined }), srd24, 'ru');
    expect(c.inventory).toEqual([]);
    expect(c.currency.gp).toBe(0);
  });
});
