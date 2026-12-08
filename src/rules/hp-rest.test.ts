import { describe, expect, it } from 'vitest';
import { applyDamage, applyHealing, applyTempHp, hitDice, maxHp } from './hp';
import { longRest, shortRest } from './rest';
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
