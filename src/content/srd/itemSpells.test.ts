import { describe, expect, it } from 'vitest';
import raw14 from './data/2014.json';
import ru14 from './data/2014.ru.json';
import raw24 from './data/2024.json';
import ru24 from './data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from './index';
import { ITEM_SPELLS, itemSpellDef } from './itemSpells';
import { buildMagicItem } from './magic';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const get = (srd: typeof srd14, id: string) => srd.byId.items.get(`magic-${id}`)!;

describe('заклинания магических предметов', () => {
  it('все заклинания таблицы есть в справочниках своей редакции', () => {
    for (const [key, def] of Object.entries(ITEM_SPELLS)) {
      for (const srd of [srd14, srd24]) {
        if (!srd.byId.items.has(`magic-${key}`)) continue;
        for (const d of def.spells.filter((x) => !x.ed || x.ed === srd.edition)) {
          expect(srd.byId.spells.has(d.id), `${srd.edition} ${key}: ${d.id}`).toBe(true);
        }
      }
    }
  });

  it('жезл огненных шаров: заряды 7, Огненный шар за 1 заряд, Сл 15', () => {
    const r = buildMagicItem(srd24, get(srd24, 'wand-of-fireballs'), 'ru');
    expect(r.item.charges).toEqual({ max: 7, used: 0, regain: '1d6+1' });
    expect(r.spells).toHaveLength(1);
    expect(r.spells[0]).toMatchObject({ entry: { ref: { id: 'fireball' } }, alwaysPrepared: true, item: { id: r.item.id, cost: 1, dc: 15 } });
    expect(r.spells[0]!.freeUses).toBeUndefined();
  });

  it('обруч взрывов: раз до рассвета (без ячейки) и бонус атаки +5', () => {
    const r = buildMagicItem(srd14, get(srd14, 'circlet-of-blasting'), 'ru');
    expect(r.spells[0]).toMatchObject({ entry: { ref: { id: 'scorching-ray' } }, item: { attack: 5 }, freeUses: { max: '1', recharge: 'long' } });
    expect(r.item.charges).toBeUndefined();
  });

  it('посох лесов различается по редакциям', () => {
    expect(itemSpellDef(srd14, 'magic-staff-of-the-woodlands')!.charges).toBe(10);
    expect(itemSpellDef(srd24, 'magic-staff-of-the-woodlands')!.charges).toBe(6);
    const pass = (srd: typeof srd14) => buildMagicItem(srd, get(srd, 'staff-of-the-woodlands'), 'en').spells.find((s) => s.entry.ref?.id === 'pass-without-trace')!.item;
    expect(pass(srd14)!.cost).toBeUndefined();
    expect(pass(srd24)!.cost).toBe(2);
  });

  it('посох силы: Огненный шар 5-м уровнем', () => {
    const r = buildMagicItem(srd24, get(srd24, 'staff-of-power'), 'ru');
    expect(r.spells.find((s) => s.entry.ref?.id === 'fireball')!.item).toMatchObject({ cost: 5, castLevel: 5 });
    expect(r.item.charges?.max).toBe(20);
  });

  it('предмет без заклинаний ничего не добавляет', () => {
    expect(buildMagicItem(srd24, get(srd24, 'bag-of-holding'), 'ru').spells).toEqual([]);
  });
});
