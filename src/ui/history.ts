/**
 * История отмены/повтора для одного персонажа (§4.16).
 * Хранит полные копии: персонаж — небольшой объект, а immer делит
 * неизменённые части между версиями, так что 50 шагов почти ничего не стоят.
 */

export const MAX_UNDO = 50;
/** Правки одного и того же поля чаще, чем раз в это время, сливаются в один шаг. */
export const COALESCE_MS = 1500;

export interface History<T> {
  past: T[];
  future: T[];
  /** Путь поля последней правки и её время — для слияния набора текста. */
  lastPath: string | null;
  lastAt: number;
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], lastPath: null, lastAt: 0 });

/**
 * Путь единственного изменившегося поля: 'info.name.ru', 'abilities.str.base'.
 * Если изменилось несколько веток — общий префикс с пометкой '*'.
 * updatedAt не считается изменением.
 */
export function changedPath(a: unknown, b: unknown, prefix = ''): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return prefix || '*';
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.delete('updatedAt');
  const diffs: string[] = [];
  for (const k of keys) {
    const p = changedPath((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k);
    if (p !== null) diffs.push(p);
    if (diffs.length > 1) return `${prefix || ''}*`;
  }
  return diffs[0] ?? null;
}

/**
 * Записать правку prev → next.
 * coalesce: правка поля, которое правили только что (набор текста), не создаёт нового шага.
 */
export function record<T>(h: History<T>, prev: T, next: T, now: number, coalesce: boolean): History<T> {
  const path = changedPath(prev, next);
  if (path === null) return h;
  const merge = coalesce && path === h.lastPath && !path.endsWith('*') && now - h.lastAt < COALESCE_MS && h.past.length > 0;
  return {
    past: merge ? h.past : [...h.past, prev].slice(-MAX_UNDO),
    future: [],
    lastPath: coalesce ? path : null,
    lastAt: now,
  };
}

export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = h.past.at(-1);
  if (value === undefined) return null;
  return {
    history: { past: h.past.slice(0, -1), future: [...h.future, current], lastPath: null, lastAt: 0 },
    value,
  };
}

export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = h.future.at(-1);
  if (value === undefined) return null;
  return {
    history: { past: [...h.past, current].slice(-MAX_UNDO), future: h.future.slice(0, -1), lastPath: null, lastAt: 0 },
    value,
  };
}
