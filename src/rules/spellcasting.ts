import type { Character, CharacterClass } from '../model/schema';

/** Ячейки полного заклинателя по уровню заклинателя (индекс 0 — ур. 1 заклинаний). */
const FULL_CASTER_SLOTS: readonly (readonly number[])[] = [
  [],
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** Магия договора колдуна: [число ячеек, уровень ячеек] по уровню колдуна. */
const PACT_SLOTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5],
  [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5],
];

export const fullCasterSlots = (casterLevel: number): number[] => [
  ...(FULL_CASTER_SLOTS[Math.max(0, Math.min(20, casterLevel))] ?? []),
];

/**
 * Вклад класса в уровень заклинателя.
 * Округление зависит от редакции САМОГО КЛАССА (смешанный режим):
 * полузаклинатели 2014 — вниз (и без ячеек на 1-м уровне), 2024 — вверх.
 * Треть-заклинатели — вниз в обеих редакциях.
 *
 * multiclass=false — расчёт по собственной таблице класса (одиночный класс):
 * полузаклинатель 2014 получает ячейки с ур. 2 (= полная таблица на ceil(L/2)),
 * треть-заклинатель — с ур. 3 (= ceil(L/3)).
 */
export function classCasterLevel(cl: CharacterClass, multiclass: boolean): number {
  const prog = cl.spellcasting?.progression ?? 'none';
  const L = cl.level;
  switch (prog) {
    case 'full':
      return L;
    case 'half':
      if (cl.entry.edition === '2024') return Math.ceil(L / 2);
      if (multiclass) return Math.floor(L / 2);
      return L >= 2 ? Math.ceil(L / 2) : 0;
    case 'third':
      if (multiclass) return Math.floor(L / 3);
      return L >= 3 ? Math.ceil(L / 3) : 0;
    default:
      return 0;
  }
}

export interface SpellSlots {
  casterLevel: number;
  /** Ячейки по уровням 1..9 (индекс 0 = 1-й уровень). */
  slots: number[];
  pact: { count: number; level: number };
}

export function spellSlots(c: Character): SpellSlots {
  const casters = c.classes.filter(
    (cl) => cl.spellcasting && cl.spellcasting.progression !== 'none' && cl.spellcasting.progression !== 'pact',
  );
  const multiclass = casters.length > 1;
  const casterLevel = casters.reduce((s, cl) => s + classCasterLevel(cl, multiclass), 0);

  const warlockLevel = c.classes
    .filter((cl) => cl.spellcasting?.progression === 'pact')
    .reduce((s, cl) => s + cl.level, 0);
  const [count, level] = PACT_SLOTS[Math.min(20, warlockLevel)] ?? [0, 0];

  return { casterLevel, slots: fullCasterSlots(casterLevel), pact: { count, level } };
}
