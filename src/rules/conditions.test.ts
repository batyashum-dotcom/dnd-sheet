import { describe, expect, it } from 'vitest';
import type { ConditionId } from '../model/schema';
import { deriveSheet } from './derive';
import { char } from './testkit';

const withConds = (ed: '2014' | '2024', ids: ConditionId[], patch = {}) =>
  char(ed, { conditions: ids.map((id) => ({ id })), ...patch });

describe('эффекты состояний', () => {
  it('без состояний ничего не меняется', () => {
    const s = deriveSheet(char());
    expect(s.speed.walk!.value).toBe(30);
    expect(s.saves.dex.autoFail).toBe(false);
    expect(s.conditions.incapacitated).toBe(false);
  });

  it('Схваченный: скорость 0, в разбивке видно почему', () => {
    const s = deriveSheet(withConds('2024', ['grappled']));
    expect(s.speed.walk!.value).toBe(0);
    expect(s.speed.walk!.parts.at(-1)).toMatchObject({ label: 'Схваченный', value: -30, key: 'condition.grappled' });
  });

  it('Ошеломлённый: скорость 0 только в 2014, автопровал Сил/Лов в обеих', () => {
    const s14 = deriveSheet(withConds('2014', ['stunned']));
    const s24 = deriveSheet(withConds('2024', ['stunned']));
    expect(s14.speed.walk!.value).toBe(0);
    expect(s24.speed.walk!.value).toBe(30);
    for (const s of [s14, s24]) {
      expect(s.saves.str.autoFail && s.saves.dex.autoFail).toBe(true);
      expect(s.saves.con.autoFail).toBe(false);
      expect(s.conditions.incapacitated).toBe(true);
    }
  });

  it('Отравленный: помеха на проверки и навыки, пассивное Восприятие −5', () => {
    const base = deriveSheet(char());
    const s = deriveSheet(withConds('2024', ['poisoned']));
    expect(s.skills.stealth.disadvantage).toBe(true);
    expect(s.checks.str.disadvantage).toBe(true);
    expect(s.passive.perception.value).toBe(base.passive.perception.value - 5);
    expect(s.saves.wis.disadvantage).toBe(false);
  });

  it('Опутанный: помеха на спасброски Ловкости', () => {
    const s = deriveSheet(withConds('2014', ['restrained']));
    expect(s.saves.dex.disadvantage).toBe(true);
    expect(s.saves.str.disadvantage).toBe(false);
  });

  it('ручная замена скорости важнее состояния', () => {
    const c = withConds('2024', ['grappled'], { modifiers: [{ id: 'm', target: 'speed.walk', kind: 'set', value: 15, label: 'Мастер разрешил' }] });
    expect(deriveSheet(c).speed.walk!.value).toBe(15);
  });

  it('Сл концентрации: половина урона, минимум 10; в 2024 максимум 30', () => {
    expect(deriveSheet(char('2024')).concentrationDC(8)).toBe(10);
    expect(deriveSheet(char('2024')).concentrationDC(44)).toBe(22);
    expect(deriveSheet(char('2024')).concentrationDC(100)).toBe(30);
    expect(deriveSheet(char('2014')).concentrationDC(100)).toBe(50);
  });
});
