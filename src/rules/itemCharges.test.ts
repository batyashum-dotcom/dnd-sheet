import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import { itemRegain } from '../content/srd/itemSpells';
import { buildMagicItem } from '../content/srd/magic';
import { createCharacter } from '../model/factory';
import type { Character } from '../model/schema';
import { longRestFull, regainItemCharges, restSummary } from './rest';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);

describe('восполнение зарядов предметов', () => {
  it('по тексту SRD: 1d6+1, 1d3, все, звёзды мантии', () => {
    const txt = (srd: typeof srd14, id: string) => srd.byId.items.get(`magic-${id}`)!.text?.en;
    expect(itemRegain(txt(srd24, 'wand-of-fireballs'))).toBe('1d6+1');
    expect(itemRegain(txt(srd14, 'wand-of-magic-missiles'))).toBe('1d6+1');
    expect(itemRegain(txt(srd24, 'ring-of-animal-influence'))).toBe('1d3');
    expect(itemRegain(txt(srd24, 'eyes-of-charming'))).toBe('all');
    expect(itemRegain(txt(srd24, 'robe-of-stars'))).toBe('1d6');
    expect(itemRegain(txt(srd24, 'chime-of-opening'))).toBeUndefined();
  });

  it('предмет из справочника получает подсказку восполнения', () => {
    const r = buildMagicItem(srd24, srd24.byId.items.get('magic-wand-of-fireballs')!, 'ru');
    expect(r.item.charges).toEqual({ max: 7, used: 0, regain: '1d6+1' });
  });

  it('длинный отдых: число с кубика и «все», не больше максимума', () => {
    const wand = buildMagicItem(srd24, srd24.byId.items.get('magic-wand-of-fireballs')!, 'ru').item;
    const eyes = buildMagicItem(srd24, srd24.byId.items.get('magic-eyes-of-charming')!, 'ru').item;
    const c: Character = { ...createCharacter('2024'), inventory: [{ ...wand, charges: { ...wand.charges!, used: 6 } }, { ...eyes, charges: { ...eyes.charges!, used: 2 } }] };
    const after = longRestFull(c, { [wand.id]: 4, [eyes.id]: 'all' });
    expect(after.inventory.map((i) => i.charges!.used)).toEqual([2, 0]);
    expect(restSummary(c, after).charges.map((x) => [x.before, x.after])).toEqual([[1, 5], [1, 3]]);
    expect(regainItemCharges(c, { [wand.id]: 99 }).inventory[0]!.charges!.used).toBe(0);
    // Без ввода заряды не меняются.
    expect(longRestFull(c).inventory.map((i) => i.charges!.used)).toEqual([6, 2]);
  });
});
