import type { Character, Localized, Modifier, StatPath } from '../model/schema';

/** Слагаемое итогового значения — для подсказки «10 + Лов 3 + щит 2 = 15». */
export interface Part {
  /** Подпись для людей (русская или введённая игроком). */
  label: string;
  value: number;
  /** Ключ перевода (part.*, ability.*, …) — интерфейс показывает его вместо label. */
  key?: string;
  /** Параметры перевода; name — название (класса, доспеха) на двух языках. */
  params?: Record<string, string | number>;
  name?: Localized;
}

/** Слагаемое с ключом перевода. */
export const part = (key: string, label: string, value: number, extra: Pick<Part, 'params' | 'name'> = {}): Part => ({ label, value, key, ...extra });

export interface Computed {
  value: number;
  /** Значение по правилам, до ручной замены. */
  calculated: number;
  parts: Part[];
  /** Итог заменён вручную (модификатор kind: 'set'). */
  overridden: boolean;
  /** Есть добавленные игроком модификаторы. */
  modified: boolean;
}

/**
 * Активен ли источник модификатора: предмет должен быть надет
 * (и настроен, если требует настройки); умение — присутствовать в листе.
 */
export function isSourceActive(c: Character, sourceId: string | undefined): boolean {
  if (!sourceId) return true;
  const item = c.inventory.find((i) => i.id === sourceId);
  if (item) {
    if (item.location !== 'equipped') return false;
    return !item.requiresAttunement || item.attuned;
  }
  return c.features.some((f) => f.id === sourceId) || c.classes.some((cl) => cl.id === sourceId);
}

/** Выполнено ли условие модификатора (доспех/щит надеты?). */
export function conditionMet(c: Character, when: Modifier['when']): boolean {
  if (!when) return true;
  const worn = c.inventory.filter((i) => i.location === 'equipped' && i.armor);
  if (worn.some((i) => i.armor!.category !== 'shield')) return false;
  return when === 'noArmor' || !worn.some((i) => i.armor!.category === 'shield');
}

export function activeModifiers(c: Character, targets: StatPath[]): Modifier[] {
  return c.modifiers.filter((m) => targets.includes(m.target) && isSourceActive(c, m.sourceId) && conditionMet(c, m.when));
}

/**
 * Применяет модификаторы к базовому расчёту.
 * targets — цели по убыванию общности не важны: 'skill.stealth' и 'check.all' суммируются.
 * Последний 'set' побеждает и заменяет итог целиком.
 */
export function compute(c: Character, baseParts: Part[], targets: StatPath[]): Computed {
  const mods = activeModifiers(c, targets);
  const adds = mods.filter((m) => m.kind === 'add');
  const sets = mods.filter((m) => m.kind === 'set');
  const parts = [...baseParts];
  let total = parts.reduce((s, p) => s + p.value, 0);
  for (const m of adds) {
    // Прибавка с потолком: не поднимает итог выше max (но и не снижает).
    const v = m.max === undefined ? m.value : Math.max(0, Math.min(m.value, m.max - total));
    parts.push(m.max === undefined || v === m.value ? { label: m.label, value: v } : part('part.capped', m.label, v, { params: { label: m.label, max: m.max } }));
    total += v;
  }
  // «Не меньше»: если итог ниже — поднимаем до значения, разницу показываем отдельной строкой.
  const floor = mods.filter((m) => m.kind === 'atLeast').reduce<Modifier | undefined>((a, m) => (!a || m.value > a.value ? m : a), undefined);
  const floored = Boolean(floor && floor.value > total);
  if (floor && floored) {
    parts.push(part('part.atLeast', floor.label, floor.value - total, { params: { label: floor.label, value: floor.value } }));
    total = floor.value;
  }
  const calculated = total;
  const lastSet = sets.at(-1);
  return {
    value: lastSet ? lastSet.value : calculated,
    calculated,
    parts: lastSet ? [{ label: lastSet.label, value: lastSet.value }] : parts,
    overridden: Boolean(lastSet),
    modified: adds.length > 0 || floored,
  };
}
