import { describe, expect, it } from 'vitest';
import { applyLevelUp, deriveSheet } from '../rules';
import { char, cls, scores } from '../rules/testkit';
import { missingClassResources, syncClassResources } from './classResources';

const catalogCls = (key: string, level: number, edition: '2014' | '2024' = '2024') =>
  cls(key, level, { edition, entry: { edition, name: { en: key }, ref: { source: edition === '2014' ? 'srd51' : 'srd52', id: key } } });

describe('ресурсы классов', () => {
  it('варвар 6 (2024): Ярость 4, растёт с уровнем', () => {
    const c = char('2024', { classes: [catalogCls('barbarian', 6)] });
    const res: typeof c.resources = [];
    expect(syncClassResources(res, c, () => 'r')).toBe(1);
    const s = deriveSheet({ ...c, resources: res });
    expect(s.resources[0]!.max).toBe(4);
    expect(deriveSheet({ ...c, classes: [catalogCls('barbarian', 17)], resources: res }).resources[0]!.max).toBe(6);
  });

  it('бард: с 5-го уровня вдохновение восстанавливается на коротком отдыхе', () => {
    const c = char('2014', { classes: [catalogCls('bard', 4, '2014')], abilities: scores(10, 10, 10, 10, 10, 16) });
    const res: typeof c.resources = [];
    syncClassResources(res, c, () => 'r');
    expect(res[0]).toMatchObject({ recharge: 'long', name: { ru: 'Вдохновение барда' } });
    syncClassResources(res, { ...c, classes: [catalogCls('bard', 5, '2014')] }, () => 'x');
    expect(res).toHaveLength(1);
    expect(res[0]!.recharge).toBe('short');
    expect(deriveSheet({ ...c, resources: res }).resources[0]!.max).toBe(3);
  });

  it('заведённый вручную ресурс с тем же названием не дублируется', () => {
    const c = char('2024', {
      classes: [catalogCls('paladin', 5)],
      resources: [{ id: 'l', name: { ru: 'Наложение рук' }, max: '25', used: 3, recharge: 'long' }],
    });
    expect(missingClassResources(c)).toBe(1); // Божественный канал
  });

  it('повышение уровня добавляет новые ресурсы (Воин 2 — Всплеск действий)', () => {
    const c = char('2024', { classes: [catalogCls('fighter', 1)] });
    const next = applyLevelUp(c, { target: { kind: 'existing', classId: 'fighter' }, hp: { mode: 'average' }, addProficiencies: false }, 'ru');
    expect(next.resources.map((r) => r.name.ru)).toEqual(['Второе дыхание', 'Всплеск действий']);
  });

  it('свой класс без ссылки на справочник ничего не получает', () => {
    expect(missingClassResources(char('2024', { classes: [cls('Охотник', 5)] }))).toBe(0);
  });
});

describe('безоружный удар', () => {
  it('монах 5 (2024): Лов и кость 1d8', () => {
    const s = deriveSheet(char('2024', { classes: [catalogCls('monk', 5)], abilities: scores(10, 16, 10, 10, 14, 10) }));
    expect(s.unarmed).toMatchObject({ ability: 'dex', damage: '1d8+3', damageDie: '1d8' });
    expect(s.unarmed.toHit.value).toBe(6);
  });
  it('не монах: 1 + Сил', () => {
    const s = deriveSheet(char('2014', { classes: [catalogCls('fighter', 1, '2014')], abilities: scores(16, 10, 10, 10, 10, 10) }));
    expect(s.unarmed).toMatchObject({ ability: 'str', damage: '4' });
  });
});
