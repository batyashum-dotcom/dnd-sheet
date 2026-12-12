import { describe, expect, it } from 'vitest';
import { applyDamage, applyHealing, applyTempHp, hitDice, maxHp } from './hp';
import { deriveSheet } from './derive';
import { hitDiceHealing, longRest, longRestFull, parseRolls, restSummary, shortRest, shortRestWithRolls } from './rest';
import { char, cls } from './testkit';

describe('максимум хитов', () => {
  it('1-й уровень — максимум кости, дальше среднее', () => {
    const c = char('2024', { classes: [cls('fighter', 3, { hitDie: 10 })] });
    // 10 + 6 + 6, Тел +2 за уровень
    expect(maxHp(c, 2, false).value).toBe(28);
  });

  it('записанные броски вместо среднего; второй класс со среднего', () => {
    const c = char('2024', {
      classes: [cls('fighter', 2, { hitDie: 10, hpRolls: [10, 3] }), cls('wizard', 1, { hitDie: 6 })],
    });
    expect(maxHp(c, 0, false).value).toBe(10 + 3 + 4);
  });

  it('расшифровка: кости по классам и Телосложение за уровни', () => {
    const c = char('2024', {
      classes: [cls('fighter', 2, { hitDie: 10, hpRolls: [10, 3] }), cls('wizard', 1, { hitDie: 6 })],
    });
    const r = maxHp(c, 2, false);
    expect(r.parts.map((p) => [p.key, p.value, p.params])).toEqual([
      ['part.hitDice', 13, { die: 10, dice: '10 + 3' }],
      ['part.hitDice', 4, { die: 6, dice: '4' }],
      ['part.conPerLevel', 6, { mod: '+2', levels: 3 }],
    ]);
    expect(r.parts.reduce((s, p) => s + p.value, 0)).toBe(r.value);
  });

  it('каждый уровень даёт минимум 1 хит', () => {
    const c = char('2024', { classes: [cls('wizard', 2, { hitDie: 6, hpRolls: [6, 1] })] });
    expect(maxHp(c, -3, false).value).toBe(3 + 1);
  });

  it('ручной максимум и модификатор hp.max', () => {
    expect(maxHp(char('2024', { classes: [cls('a', 1)], hp: { current: 1, maxOverride: 50 } }), 0, false).value).toBe(50);
    const c = char('2024', {
      classes: [cls('a', 1)],
      modifiers: [{ id: 'm', target: 'hp.max', kind: 'add', value: 2, label: 'Крепкий' }],
    });
    expect(maxHp(c, 0, false).value).toBe(10);
  });

  it('истощение 2014 (ур. 4) делит максимум пополам', () => {
    expect(maxHp(char('2014', { classes: [cls('a', 1, { hitDie: 10 })] }), 1, true).value).toBe(5);
  });
});

describe('урон и лечение', () => {
  const hp = { current: 10, temp: 5, deathSaves: { successes: 1, failures: 2 } };

  it('урон сначала снимает временные хиты', () => {
    expect(applyDamage(hp, 3)).toMatchObject({ current: 10, temp: 2 });
    expect(applyDamage(hp, 8)).toMatchObject({ current: 7, temp: 0 });
    expect(applyDamage(hp, 100)).toMatchObject({ current: 0, temp: 0 });
  });

  it('без максимума хитов правила 0 хитов не применяются', () => {
    expect(applyDamage(hp, 100).outcome).toBe('hurt');
  });

  it('падение до 0: остаток урона ≥ максимума — мгновенная смерть, иначе без сознания', () => {
    const full = { current: 25, temp: 0, deathSaves: { successes: 0, failures: 0 } };
    expect(applyDamage(full, 56, 32)).toMatchObject({ current: 0, outcome: 'down' }); // остаток 31
    expect(applyDamage(full, 57, 32)).toMatchObject({ current: 0, outcome: 'dead', deathSaves: { failures: 3 } }); // остаток 32
    expect(applyDamage({ ...full, temp: 10 }, 60, 32).outcome).toBe('down'); // временные хиты съели 10
  });

  it('урон при 0 хитов — провал спасброска; урон ≥ максимума — смерть', () => {
    const down = { current: 0, temp: 0, deathSaves: { successes: 1, failures: 1 } };
    expect(applyDamage(down, 3, 32)).toMatchObject({ outcome: 'failure', deathSaves: { successes: 1, failures: 2 } });
    expect(applyDamage({ ...down, deathSaves: { successes: 0, failures: 2 } }, 3, 32)).toMatchObject({ outcome: 'dead', deathSaves: { failures: 3 } });
    expect(applyDamage(down, 32, 32)).toMatchObject({ outcome: 'dead', deathSaves: { failures: 3 } });
    // стабилизированный снова умирает
    expect(applyDamage({ ...down, deathSaves: { successes: 3, failures: 0 } }, 1, 32).deathSaves).toEqual({ successes: 0, failures: 1 });
    // урон целиком во временные хиты — не провал
    expect(applyDamage({ ...down, temp: 5 }, 3, 32)).toMatchObject({ outcome: 'hurt', deathSaves: down.deathSaves });
  });

  it('лечение не превышает максимум и сбрасывает спасброски от смерти с нуля', () => {
    expect(applyHealing(hp, 50, 12).current).toBe(12);
    expect(applyHealing({ ...hp, current: 0 }, 3, 12)).toMatchObject({ current: 3, deathSaves: { successes: 0, failures: 0 } });
    expect(applyHealing(hp, 1, 12).deathSaves).toEqual(hp.deathSaves);
  });

  it('временные хиты не складываются', () => {
    expect(applyTempHp(hp, 3).temp).toBe(5);
    expect(applyTempHp(hp, 8).temp).toBe(8);
  });
});

describe('кости хитов', () => {
  it('группируются по размеру кости', () => {
    const c = char('2024', {
      classes: [cls('fighter', 3, { hitDie: 10 }), cls('rogue', 2, { hitDie: 8 }), cls('ranger', 1, { hitDie: 10 })],
      hp: { current: 1, hitDiceUsed: { '10': 1 } },
    });
    expect(hitDice(c)).toEqual([
      { die: 10, total: 4, available: 3 },
      { die: 8, total: 2, available: 2 },
    ]);
  });
});

describe('отдых', () => {
  const base = {
    classes: [cls('fighter', 6, { hitDie: 10 }), cls('wizard', 3, { hitDie: 6 })],
    hp: { current: 5, temp: 4, hitDiceUsed: { '10': 6, '6': 3 }, deathSaves: { successes: 1, failures: 1 } },
    slotsUsed: { '1': 2 },
    pactSlotsUsed: 1,
    conditions: [{ id: 'exhaustion' as const, level: 2 }, { id: 'poisoned' as const }],
    resources: [
      { id: 'r1', name: { ru: 'Второе дыхание' }, max: '1', used: 1, recharge: 'short' as const },
      { id: 'r2', name: { ru: 'Арканное восстановление' }, max: '1', used: 1, recharge: 'long' as const },
      { id: 'r3', name: { ru: 'Свиток' }, max: '1', used: 1, recharge: 'manual' as const },
    ],
  };

  it('короткий отдых: ресурсы short, ячейки договора, траты Костей хитов', () => {
    const r = shortRest(char('2024', base), { 6: 2, 10: 99 }, 7, 60);
    expect(r.hp.hitDiceUsed).toEqual({ '10': 6, '6': 3 }); // все уже потрачены
    expect(r.hp.current).toBe(12);
    expect(r.pactSlotsUsed).toBe(0);
    expect(r.resources.map((x) => x.used)).toEqual([0, 1, 1]);
    expect(r.slotsUsed).toEqual({ '1': 2 });
  });

  it('длинный отдых 2024: все Кости хитов, хиты, ячейки, истощение −1', () => {
    const r = longRest(char('2024', base), 60);
    expect(r.hp).toMatchObject({ current: 60, temp: 0, hitDiceUsed: {}, deathSaves: { successes: 0, failures: 0 } });
    expect(r.slotsUsed).toEqual({});
    expect(r.conditions).toEqual([{ id: 'exhaustion', level: 1 }, { id: 'poisoned' }]);
    expect(r.resources.map((x) => x.used)).toEqual([0, 0, 1]);
  });

  it('длинный отдых 2014: половина Костей хитов, сначала крупные', () => {
    const r = longRest(char('2014', base), 60);
    // всего 9 костей → вернуть 4: все четыре из d10
    expect(r.hp.hitDiceUsed).toEqual({ '10': 2, '6': 3 });
  });

  it('истощение 1-го уровня снимается полностью', () => {
    const r = longRest(char('2024', { ...base, conditions: [{ id: 'exhaustion', level: 1 }] }), 60);
    expect(r.conditions).toEqual([]);
  });
});

describe('мастер отдыха', () => {
  const tough = (patch = {}) => char('2024', {
    classes: [cls('fighter', 4, { hitDie: 10 })],
    abilities: { str: { base: 10 }, dex: { base: 10 }, con: { base: 14 }, int: { base: 10 }, wis: { base: 10 }, cha: { base: 10 } },
    hp: { current: 10, temp: 3, hitDiceUsed: { '10': 1 }, deathSaves: { successes: 0, failures: 0 } },
    ...patch,
  });

  it('разбор бросков', () => {
    expect(parseRolls('5 3', 10)).toEqual({ rolls: [5, 3], error: false });
    expect(parseRolls('5, 3;1', 6)).toEqual({ rolls: [5, 3, 1], error: false });
    expect(parseRolls('7', 6).error).toBe(true);
    expect(parseRolls('0', 6).error).toBe(true);
    expect(parseRolls('', 6)).toEqual({ rolls: [], error: false });
  });

  it('лечение: бросок + Тел за кость, не меньше 0 за кость', () => {
    expect(hitDiceHealing([5, 3], 2)).toBe(12);
    expect(hitDiceHealing([1, 4], -2)).toBe(2);
  });

  it('короткий отдых с бросками: не больше доступных костей, хиты до максимума', () => {
    const c = tough(); // max = 10 + 3×6 + 4×2 = 36, доступно 3 из 4 d10
    const r = shortRestWithRolls(c, { 10: [6, 6, 6, 6] });
    expect(r.hp.hitDiceUsed).toEqual({ '10': 4 });
    expect(r.hp.current).toBe(34); // 10 + 3×(6+2)
    const r2 = shortRestWithRolls(tough({ hp: { current: 30, temp: 0, hitDiceUsed: {}, deathSaves: { successes: 0, failures: 0 } } }), { 10: [10] });
    expect(r2.hp.current).toBe(36);
  });

  it('сводка длинного отдыха', () => {
    const c = tough({
      slotsUsed: { '1': 2, '2': 1 }, pactSlotsUsed: 1,
      conditions: [{ id: 'exhaustion', level: 2 }],
      resources: [{ id: 'r', name: { ru: 'Второе дыхание' }, max: '1', used: 1, recharge: 'short' }],
    });
    const sum = restSummary(c, longRestFull(c));
    expect(sum.hp).toEqual([10, 36]);
    expect(sum.tempLost).toBe(3);
    expect(sum.hitDice).toEqual([{ die: 10, before: 3, after: 4, total: 4 }]);
    expect(sum.slotsRestored).toBe(3);
    expect(sum.pactRestored).toBe(1);
    expect(sum.resources).toEqual([{ ru: 'Второе дыхание' }]);
    expect(sum.exhaustion).toEqual([2, 1]);
  });

  it('длинный отдых 2014 с истощением 4: хиты до максимума ПОСЛЕ снятия уровня', () => {
    const c = char('2014', { classes: [cls('fighter', 2, { hitDie: 10, edition: '2014' })], conditions: [{ id: 'exhaustion', level: 4 }], hp: { current: 1, temp: 0, hitDiceUsed: {}, deathSaves: { successes: 0, failures: 0 } } });
    const r = longRestFull(c);
    expect(r.hp.current).toBe(deriveSheet(r).hp.max.value);
    expect(deriveSheet(r).hp.max.value).toBeGreaterThan(deriveSheet(c).hp.max.value);
  });
});

describe('заклинания без ячейки и отдых', () => {
  const spell = (id: string, recharge: 'short' | 'long' | 'manual') =>
    ({ id, entry: { edition: '2024' as const, name: { ru: id } }, level: 1, prepared: true, alwaysPrepared: true, concentration: false, ritual: false, freeUses: { max: '1', used: 1, recharge } });
  const c = char('2024', { classes: [cls('wizard', 3)], spells: [spell('a', 'short'), spell('b', 'long'), spell('c', 'manual')] });
  it('короткий отдых — только «короткие», длинный — все, кроме ручных', () => {
    expect(shortRest(c).spells.map((s) => s.freeUses?.used)).toEqual([0, 1, 1]);
    expect(longRest(c, 10).spells.map((s) => s.freeUses?.used)).toEqual([0, 0, 1]);
    expect(restSummary(c, longRest(c, 10)).resources.map((r) => r.ru)).toEqual(['a (без ячейки)', 'b (без ячейки)']);
  });
});
