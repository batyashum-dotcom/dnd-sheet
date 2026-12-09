import { describe, expect, it } from 'vitest';
import { CLASS_CATALOG } from '../content/classes';
import { createCharacter } from '../model/factory';
import { deriveSheet } from './derive';
import { applyLevelUp, previewLevelUp, unmetMulticlassReq, type LevelUpChoice } from './levelup';
import { scores } from './testkit';

const avg = { mode: 'average' } as const;
const fresh = (edition: '2014' | '2024' = '2024') =>
  createCharacter(edition, 'Т', { abilities: scores(16, 14, 14, 10, 12, 8) });
const up = (c: ReturnType<typeof fresh>, choice: Partial<LevelUpChoice> & Pick<LevelUpChoice, 'target'>) =>
  applyLevelUp(c, { hp: avg, addProficiencies: true, ...choice }, 'ru');

describe('каталог классов', () => {
  it('12 классов в каждой редакции', () => {
    expect(CLASS_CATALOG['2014']).toHaveLength(12);
    expect(CLASS_CATALOG['2024']).toHaveLength(12);
  });
  it('повышения характеристик: воин и плут получают дополнительные', () => {
    const f14 = CLASS_CATALOG['2014'].find((d) => d.key === 'fighter')!;
    expect(f14.asiLevels).toEqual([4, 6, 8, 12, 14, 16, 19]);
    const r24 = CLASS_CATALOG['2024'].find((d) => d.key === 'rogue')!;
    expect(r24.asiLevels).toEqual([4, 8, 10, 12, 16]);
    expect(r24.epicBoonLevel).toBe(19);
  });
  it('подкласс: 2014 по классам, 2024 — всегда 3', () => {
    const sub = (e: '2014' | '2024', k: string) => CLASS_CATALOG[e].find((d) => d.key === k)!.subclassLevel;
    expect([sub('2014', 'cleric'), sub('2014', 'wizard'), sub('2014', 'fighter')]).toEqual([1, 2, 3]);
    expect(CLASS_CATALOG['2024'].every((d) => d.subclassLevel === 3)).toBe(true);
  });
  it('требования мультикласса: воин — Сил ИЛИ Лов, монах — Лов И Мдр', () => {
    const def = (k: string) => CLASS_CATALOG['2024'].find((d) => d.key === k)!;
    const s = { str: 8, dex: 14, con: 10, int: 10, wis: 12, cha: 10 };
    expect(unmetMulticlassReq(def('fighter'), s)).toEqual([]);
    expect(unmetMulticlassReq(def('monk'), s)).toEqual(['wis']);
  });
});

describe('первый уровень', () => {
  const c = up(fresh(), { target: { kind: 'catalog', edition: '2024', key: 'fighter' } });
  it('класс из каталога со ссылкой на SRD', () => {
    expect(c.classes).toHaveLength(1);
    expect(c.classes[0]).toMatchObject({ level: 1, hitDie: 10, entry: { edition: '2024', ref: { source: 'srd52', id: 'fighter' } } });
  });
  it('максимум кости + Тел, текущие хиты полные', () => {
    expect(deriveSheet(c).hp.max.value).toBe(12);
    expect(c.hp.current).toBe(12);
  });
  it('стартовые владения и спасброски', () => {
    expect(c.proficiencies.saves).toEqual(['str', 'con']);
    expect(c.proficiencies.armor).toEqual(['light', 'medium', 'heavy', 'shield']);
    expect(c.proficiencies.weapons).toEqual(['simple', 'martial']);
  });
  it('бросок на 1-м уровне игнорируется — всегда максимум', () => {
    const r = up(fresh(), { target: { kind: 'catalog', edition: '2024', key: 'fighter' }, hp: { mode: 'roll', value: 1 } });
    expect(deriveSheet(r).hp.max.value).toBe(12);
  });
});

describe('следующие уровни', () => {
  const lvl1 = up(fresh(), { target: { kind: 'catalog', edition: '2024', key: 'fighter' } });
  const id = lvl1.classes[0]!.id;

  it('среднее: +6 +Тел, текущие хиты растут на прирост', () => {
    const damaged = { ...lvl1, hp: { ...lvl1.hp, current: 5 } };
    const c = up(damaged, { target: { kind: 'existing', classId: id } });
    expect(deriveSheet(c).hp.max.value).toBe(12 + 8);
    expect(c.hp.current).toBe(5 + 8);
  });

  it('бросок записывается в hpRolls без дыр', () => {
    const c = up(lvl1, { target: { kind: 'existing', classId: id }, hp: { mode: 'roll', value: 3 } });
    expect(c.classes[0]!.hpRolls).toEqual([10, 3]);
    // Уже 3-й уровень, а 2-й был по среднему: пропуск заполняется средним.
    const c3 = up(up(lvl1, { target: { kind: 'existing', classId: id } }), { target: { kind: 'existing', classId: id }, hp: { mode: 'roll', value: 10 } });
    expect(c3.classes[0]!.hpRolls).toEqual([10, 6, 10]);
  });

  it('бросок ограничен размером кости', () => {
    const c = up(lvl1, { target: { kind: 'existing', classId: id }, hp: { mode: 'roll', value: 99 } });
    expect(c.classes[0]!.hpRolls).toEqual([10, 10]);
  });

  it('напоминания: подкласс на 3-м, ASI на 4-м, БМ на 5-м', () => {
    let c = lvl1;
    const steps = [2, 3, 4, 5].map(() => {
      const p = previewLevelUp(c, { target: { kind: 'existing', classId: id }, hp: avg, addProficiencies: true });
      c = up(c, { target: { kind: 'existing', classId: id } });
      return { lvl: p.newClassLevel, sub: p.subclassDue, asi: p.asi, pb: p.pb.after };
    });
    expect(steps).toEqual([
      { lvl: 2, sub: false, asi: false, pb: 2 },
      { lvl: 3, sub: true, asi: false, pb: 2 },
      { lvl: 4, sub: true, asi: true, pb: 2 },
      { lvl: 5, sub: true, asi: false, pb: 3 },
    ]);
  });
});

describe('увеличение характеристик и черты', () => {
  const at3 = (() => {
    let c = up(fresh(), { target: { kind: 'catalog', edition: '2024', key: 'fighter' } });
    const id = c.classes[0]!.id;
    c = up(c, { target: { kind: 'existing', classId: id } });
    c = up(c, { target: { kind: 'existing', classId: id }, subclass: 'Мастер боевых искусств' });
    return { c, id };
  })();

  it('подкласс записывается', () => expect(at3.c.classes[0]!.subclass?.name.ru).toBe('Мастер боевых искусств'));

  it('+2 к одной: модификатор с подписью', () => {
    const c = up(at3.c, { target: { kind: 'existing', classId: at3.id }, asi: { mode: 'plus2', ability: 'str' } });
    expect(deriveSheet(c).abilities.str.value).toBe(18);
    expect(c.modifiers.at(-1)?.label).toBe('Увеличение характеристик (Воин 4)');
    // Повышение видно среди черт с уровнем; модификатор привязан к нему.
    const f = c.features.at(-1)!;
    expect(f).toMatchObject({ origin: 'feat', level: 4, entry: { name: { ru: 'Увеличение характеристик: Сил +2' } } });
    expect(c.modifiers.at(-1)?.sourceId).toBe(f.id);
  });

  it('+1 к двум', () => {
    const c = up(at3.c, { target: { kind: 'existing', classId: at3.id }, asi: { mode: 'plus1x2', abilities: ['dex', 'con'] } });
    const s = deriveSheet(c);
    expect([s.abilities.dex.value, s.abilities.con.value]).toEqual([15, 15]);
  });

  it('черта вместо увеличения', () => {
    const c = up(at3.c, { target: { kind: 'existing', classId: at3.id }, asi: { mode: 'feat', name: 'Мастер тяжёлого оружия' } });
    expect(c.features.at(-1)).toMatchObject({ origin: 'feat', level: 4, entry: { name: { ru: 'Мастер тяжёлого оружия' } } });
  });

  it('ASI не на своём уровне игнорируется', () => {
    const c = up(fresh(), { target: { kind: 'catalog', edition: '2024', key: 'fighter' }, asi: { mode: 'plus2', ability: 'str' } });
    expect(c.modifiers).toEqual([]);
  });

  it('предупреждение о превышении 20', () => {
    const strong = { ...at3.c, abilities: { ...at3.c.abilities, str: { base: 19 } } };
    const p = previewLevelUp(strong, { target: { kind: 'existing', classId: at3.id }, hp: avg, addProficiencies: true, asi: { mode: 'plus2', ability: 'str' } });
    expect(p.asiOver20).toEqual(['str']);
  });
});

describe('мультикласс', () => {
  const fighter = up(fresh('2014'), { target: { kind: 'catalog', edition: '2014', key: 'fighter' } });

  it('проверка требований обоих классов', () => {
    // Хар 8 — не проходит в паладина (Сил 13 И Хар 13).
    const p = previewLevelUp(fighter, { target: { kind: 'catalog', edition: '2014', key: 'paladin' }, hp: avg, addProficiencies: true });
    expect(p.multiclassIssues).toEqual([{ className: { ru: 'Паладин', en: 'Paladin' }, abilities: ['cha'] }]);
    const ok = previewLevelUp(fighter, { target: { kind: 'catalog', edition: '2014', key: 'rogue' }, hp: avg, addProficiencies: true });
    expect(ok.multiclassIssues).toEqual([]);
  });

  it('владения мультикласса, а не стартовые; спасброски не добавляются', () => {
    const c = up(fighter, { target: { kind: 'catalog', edition: '2014', key: 'rogue' } });
    expect(c.proficiencies.saves).toEqual(['str', 'con']);
    expect(c.proficiencies.armor).toContain('light');
    expect(c.classes[1]).toMatchObject({ level: 1, hitDie: 8 });
    // 2-й класс 1-го уровня — по среднему, не максимум.
    expect(deriveSheet(c).hp.max.value).toBe(12 + 5 + 2);
  });

  it('смешанный режим: класс 2024 у персонажа на базе 2014', () => {
    const c = up(fighter, { target: { kind: 'catalog', edition: '2024', key: 'wizard' } });
    expect(c.classes[1]?.entry).toMatchObject({ edition: '2024', ref: { source: 'srd52', id: 'wizard' } });
  });

  it('новый уровень заклинаний: паладин 2014 получает ячейки на 2-м', () => {
    let c = up(fresh('2014'), { target: { kind: 'catalog', edition: '2014', key: 'paladin' } });
    const p = previewLevelUp(c, { target: { kind: 'existing', classId: c.classes[0]!.id }, hp: avg, addProficiencies: true });
    expect(p.newSpellLevel).toBe(1);
    c = up(c, { target: { kind: 'existing', classId: c.classes[0]!.id } });
    expect(deriveSheet(c).slots.slots).toEqual([2]);
  });

  it('свой класс (не из SRD)', () => {
    const c = up(fighter, { target: { kind: 'custom', edition: '2024', name: { ru: 'Артефактор' }, hitDie: 8 } });
    expect(c.classes[1]).toMatchObject({ level: 1, entry: { name: { ru: 'Артефактор' } } });
    expect(c.classes[1]?.entry.ref).toBeUndefined();
  });

  it('уровень 21 — предупреждение', () => {
    const c20 = { ...fighter, classes: [{ ...fighter.classes[0]!, level: 20 }] };
    expect(previewLevelUp(c20, { target: { kind: 'catalog', edition: '2014', key: 'rogue' }, hp: avg, addProficiencies: false }).over20).toBe(true);
  });
});

describe('умения из справочника SRD', async () => {
  const { buildSrd } = await import('../content/srd');
  const raw = (await import('../content/srd/data/2024.json')).default;
  const ru = (await import('../content/srd/data/2024.ru.json')).default;
  const srd = buildSrd(raw as never, ru as never);
  const upS = (c: ReturnType<typeof fresh>, choice: Partial<LevelUpChoice> & Pick<LevelUpChoice, 'target'>) =>
    applyLevelUp(c, { hp: avg, addProficiencies: true, ...choice }, 'ru', srd);
  const fighter = { kind: 'catalog', edition: '2024', key: 'fighter' } as const;
  const featNames = (c: ReturnType<typeof fresh>) => c.features.map((f) => f.entry.name.en);

  it('1-й уровень: умения класса со ссылкой на SRD', () => {
    const c = upS(fresh(), { target: fighter });
    expect(featNames(c)).toEqual(expect.arrayContaining(['Fighting Style', 'Second Wind', 'Weapon Mastery']));
    expect(c.features.every((f) => f.entry.ref?.source === 'srd52' && f.origin === 'class' && f.classId === c.classes[0]!.id)).toBe(true);
  });

  it('подкласс из SRD на 3-м: ссылка и умения подкласса', () => {
    let c = upS(fresh(), { target: fighter });
    const id = c.classes[0]!.id;
    c = upS(c, { target: { kind: 'existing', classId: id } });
    const champion = srd.subclasses.find((s) => s.cls === 'fighter')!;
    const p = previewLevelUp(c, { target: { kind: 'existing', classId: id }, hp: avg, addProficiencies: false, subclassId: champion.id }, srd);
    expect(p.features.some((f) => f.sub === champion.id)).toBe(true);
    c = upS(c, { target: { kind: 'existing', classId: id }, subclassId: champion.id });
    expect(c.classes[0]!.subclass?.ref).toEqual({ source: 'srd52', id: champion.id });
    expect(c.features.some((f) => f.origin === 'subclass')).toBe(true);
  });

  it('снятые галочкой умения не добавляются', () => {
    const c = upS(fresh(), { target: fighter, skipFeatures: ['fighter-second-wind'] });
    expect(featNames(c)).not.toContain('Second Wind');
    expect(featNames(c)).toContain('Fighting Style');
  });

  it('без справочника и для класса другой редакции — ничего не добавляется', () => {
    expect(up(fresh(), { target: fighter }).features).toEqual([]);
    const c = upS(fresh('2014'), { target: { kind: 'catalog', edition: '2014', key: 'fighter' } });
    expect(c.features).toEqual([]);
  });

  it('уже имеющиеся умения не дублируются', () => {
    const c = upS(fresh(), { target: fighter });
    const p = previewLevelUp({ ...c, classes: [] }, { target: fighter, hp: avg, addProficiencies: false }, srd);
    expect(p.features).toEqual([]);
  });
});
