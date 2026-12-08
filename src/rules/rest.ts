import type { Character } from '../model/schema';
import { ruleEdition } from './core';
import { hitDice } from './hp';

/**
 * Отдых возвращает НОВОГО персонажа (без мутаций), чтобы его можно было
 * показать в мастере отдыха как предпросмотр и положить в историю отмены.
 */

/** Короткий отдых: восстанавливаются ячейки договора и ресурсы с перезарядкой 'short'. */
export function shortRest(c: Character, hitDiceSpent: Record<number, number> = {}, hpGained = 0, maxHp = Infinity): Character {
  const used = { ...c.hp.hitDiceUsed };
  for (const { die, available } of hitDice(c)) {
    const spend = Math.min(available, hitDiceSpent[die] ?? 0);
    if (spend > 0) used[String(die)] = (used[String(die)] ?? 0) + spend;
  }
  return {
    ...c,
    hp: { ...c.hp, hitDiceUsed: used, current: Math.min(maxHp, c.hp.current + Math.max(0, hpGained)) },
    pactSlotsUsed: 0,
    resources: c.resources.map((r) => (r.recharge === 'short' ? { ...r, used: 0 } : r)),
  };
}

/**
 * Длинный отдых: полные хиты, временные хиты пропадают, все ячейки и ресурсы
 * восстанавливаются (кроме ручных; заряды предметов — вручную), истощение −1, спасброски от смерти сбрасываются.
 * Кости хитов: 2014 — половина от общего числа (мин. 1), 2024 — все.
 */
export function longRest(c: Character, maxHp: number): Character {
  const all = ruleEdition(c, 'longRestHitDice') === '2024';
  const used: Record<string, number> = {};
  if (!all) {
    let toRecover = Math.max(1, Math.floor(c.classes.reduce((s, cl) => s + cl.level, 0) / 2));
    // Сначала восстанавливаем крупные кости.
    for (const { die, total, available } of hitDice(c)) {
      const spent = total - available;
      const back = Math.min(spent, toRecover);
      toRecover -= back;
      if (spent - back > 0) used[String(die)] = spent - back;
    }
  }
  const conditions = c.conditions
    .map((x) => (x.id === 'exhaustion' ? { ...x, level: (x.level ?? 1) - 1 } : x))
    .filter((x) => x.id !== 'exhaustion' || (x.level ?? 0) > 0);

  return {
    ...c,
    hp: { ...c.hp, current: maxHp, temp: 0, hitDiceUsed: used, deathSaves: { successes: 0, failures: 0 } },
    conditions,
    slotsUsed: {},
    pactSlotsUsed: 0,
    resources: c.resources.map((r) => (r.recharge === 'manual' ? r : { ...r, used: 0 })),
  };
}
