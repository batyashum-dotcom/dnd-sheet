import { describe, expect, it } from 'vitest';
import { Feature, Item, SpellEntry } from '../../model/schema';
import { DICE_RE } from '../../ui/edit/InventoryEditor';
import { CLASS_CATALOG } from '../classes';
import raw14 from './data/2014.json';
import ru14 from './data/2014.ru.json';
import raw24 from './data/2024.json';
import ru24 from './data/2024.ru.json';
import {
  buildSrd, classFeaturesAt, featureFromSrd, itemFromSrd, matches, spellFromSrd, subclassFeaturesUpTo,
  type RawSrd, type RawSrdRu,
} from './index';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const names = (fs: { name: { en?: string } }[]) => fs.map((f) => f.name.en);

describe.each([['2014', srd14], ['2024', srd24]] as const)('справочник %s', (ed, srd) => {
  it('объём данных', () => {
    expect(srd.spells.length).toBeGreaterThan(300);
    expect(srd.subclasses.filter((x) => !x.src)).toHaveLength(12);
    expect(srd.features.length).toBeGreaterThan(200);
    expect(srd.items.length).toBeGreaterThan(400);
  });

  it('у каждого класса каталога есть умения 1-го уровня', () => {
    for (const d of CLASS_CATALOG[ed]) expect(classFeaturesAt(srd, d.key, 1).length, d.key).toBeGreaterThan(0);
  });

  it('id уникальны', () => {
    for (const list of [srd.features, srd.spells, srd.items]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });

  it('оружие: кость урона в формате редактора, тип урона известен', () => {
    const weapons = srd.items.filter((i) => i.weapon);
    expect(weapons.length).toBeGreaterThan(30);
    for (const w of weapons) {
      expect(w.weapon!.damage, w.id).toMatch(DICE_RE);
      expect(srd.damageTypes[w.weapon!.damageType], w.id).toBeDefined();
    }
  });

  it('предметы, заклинания и умения проходят схему персонажа', () => {
    for (const i of srd.items) expect(Item.safeParse(itemFromSrd(srd, i, 'ru')).success, i.id).toBe(true);
    for (const s of srd.spells) expect(SpellEntry.safeParse(spellFromSrd(srd, s)).success, s.id).toBe(true);
    for (const f of srd.features) expect(Feature.safeParse(featureFromSrd(srd, f)).success, f.id).toBe(true);
  });

  it('описания всех состояний', async () => {
    const { CONDITIONS } = await import('../../model/schema');
    for (const id of CONDITIONS) expect(srd.conditions[id]?.text.en, id).toBeTruthy();
    expect(srd.conditions.poisoned!.name.ru).toBe('Отравленный');
    // 2014 — перевод SRD, 2024 — наш перевод в ru-manual.json; у всех есть русский текст.
    for (const id of CONDITIONS) expect(srd.conditions[id]?.text.ru, id).toBeTruthy();
    expect(srd.conditions.poisoned!.text.ru).toMatch(/помех/);
  });

  it('нет заглушек и ASI среди умений', () => {
    expect(srd.features.some((f) => / feature$/i.test(f.name.en!) || /^Ability Score Improvement/.test(f.name.en!))).toBe(false);
  });

  it('русские названия заклинаний без имён не из SRD', () => {
    const ru = srd.spells.map((s) => s.name.ru).filter(Boolean);
    expect(ru.some((n) => /Мельфа|Бигби|Морденкайнена|Тензера|Отилюка/.test(n!))).toBe(false);
  });
});

describe('выборки и преобразования', () => {
  it('воин 2014, 1-й уровень', () => {
    expect(names(classFeaturesAt(srd14, 'fighter', 1))).toEqual(['Fighting Style', 'Second Wind']);
  });

  it('воин 2024: мастерство оружия на 1-м, умения подкласса только с подклассом', () => {
    expect(names(classFeaturesAt(srd24, 'fighter', 1))).toContain('Weapon Mastery');
    const champion = srd24.subclasses.find((s) => s.cls === 'fighter')!;
    expect(names(classFeaturesAt(srd24, 'fighter', 3))).not.toContain('Improved Critical');
    expect(names(classFeaturesAt(srd24, 'fighter', 3, champion.id))).toContain('Improved Critical');
    expect(subclassFeaturesUpTo(srd24, champion.id, 3).length).toBeGreaterThan(0);
  });

  it('длинный меч 2024 → предмет персонажа на русском', () => {
    const it = itemFromSrd(srd24, srd24.byId.items.get('longsword')!, 'ru');
    expect(it.entry.ref).toEqual({ source: 'srd52', id: 'longsword' });
    expect(it.weapon).toMatchObject({ category: 'martial', kind: 'melee', damage: '1d8', versatileDamage: '1d10', damageType: 'рубящий', mastery: 'Ослабление' });
    expect(it.weapon!.properties).toEqual(['versatile']);
    expect(it.weight).toBe(3);
  });

  it('кольчуга 2014', () => {
    const it = itemFromSrd(srd14, srd14.byId.items.get('chain-mail')!, 'en');
    expect(it.armor).toEqual({ category: 'heavy', baseAC: 16, strRequirement: 13, stealthDisadvantage: true });
  });

  it('заклинание: заговор сразу подготовлен, концентрация переносится', () => {
    const fb = spellFromSrd(srd14, srd14.byId.spells.get('fire-bolt')!);
    expect(fb).toMatchObject({ level: 0, prepared: true });
    expect(spellFromSrd(srd14, srd14.byId.spells.get('bless')!).concentration).toBe(true);
    expect(srd14.byId.spells.get('acid-arrow')!.name.ru).toBe('Кислотная стрела');
  });

  it('поиск по обоим языкам и без «ё»', () => {
    const n = { en: 'Acid Splash', ru: 'Брызги кислоты' };
    expect(matches(n, 'кисл')).toBe(true);
    expect(matches(n, 'SPLASH')).toBe(true);
    expect(matches({ ru: 'Лёд' }, 'лед')).toBe(true);
    expect(matches(n, 'огонь')).toBe(false);
  });
});
