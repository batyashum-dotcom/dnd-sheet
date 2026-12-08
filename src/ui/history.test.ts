import { describe, expect, it } from 'vitest';
import { changedPath, COALESCE_MS, emptyHistory, MAX_UNDO, record, redo, undo } from './history';

type S = { info: { name: string }; hp: number; updatedAt?: string };
const s = (name: string, hp = 10, updatedAt = 'x'): S => ({ info: { name }, hp, updatedAt });

describe('changedPath', () => {
  it('путь единственного изменённого поля', () => {
    expect(changedPath(s('a'), s('ab'))).toBe('info.name');
    expect(changedPath(s('a', 1), s('a', 2))).toBe('hp');
  });
  it('updatedAt не считается', () => expect(changedPath(s('a', 1, 'x'), s('a', 1, 'y'))).toBeNull());
  it('несколько веток — со звёздочкой', () => expect(changedPath(s('a', 1), s('b', 2))).toBe('*'));
  it('массивы', () => expect(changedPath({ l: [1, 2] }, { l: [1, 3] })).toBe('l.1'));
});

describe('record / undo / redo', () => {
  it('отмена и повтор', () => {
    let h = emptyHistory<S>();
    h = record(h, s('a'), s('b'), 0, false);
    h = record(h, s('b'), s('c'), 10_000, false);
    const u1 = undo(h, s('c'))!;
    expect(u1.value).toEqual(s('b'));
    const u2 = undo(u1.history, u1.value)!;
    expect(u2.value).toEqual(s('a'));
    expect(undo(u2.history, u2.value)).toBeNull();
    const r = redo(u2.history, u2.value)!;
    expect(r.value).toEqual(s('b'));
  });

  it('набор текста в одном поле — один шаг', () => {
    let h = emptyHistory<S>();
    h = record(h, s(''), s('Т'), 0, true);
    h = record(h, s('Т'), s('То'), 100, true);
    h = record(h, s('То'), s('Тор'), 200, true);
    expect(h.past).toEqual([s('')]);
  });

  it('пауза или другое поле — новый шаг', () => {
    let h = emptyHistory<S>();
    h = record(h, s('a'), s('ab'), 0, true);
    h = record(h, s('ab'), s('abc'), COALESCE_MS + 1, true);
    h = record(h, s('abc', 10), s('abc', 9), COALESCE_MS + 2, true);
    expect(h.past).toHaveLength(3);
  });

  it('действия в игре (без слияния) — всегда отдельные шаги', () => {
    let h = emptyHistory<S>();
    h = record(h, s('a', 10), s('a', 9), 0, false);
    h = record(h, s('a', 9), s('a', 8), 1, false);
    expect(h.past).toHaveLength(2);
  });

  it('новая правка очищает «повтор»', () => {
    let h = record(emptyHistory<S>(), s('a'), s('b'), 0, false);
    h = undo(h, s('b'))!.history;
    expect(h.future).toHaveLength(1);
    h = record(h, s('a'), s('z'), 5000, false);
    expect(h.future).toEqual([]);
  });

  it(`не больше ${MAX_UNDO} шагов`, () => {
    let h = emptyHistory<S>();
    for (let i = 0; i < MAX_UNDO + 10; i++) h = record(h, s('a', i), s('a', i + 1), i * 10_000, false);
    expect(h.past).toHaveLength(MAX_UNDO);
    expect(h.past[0]).toEqual(s('a', 10));
  });

  it('правка без изменений не пишется', () => {
    expect(record(emptyHistory<S>(), s('a'), s('a', 10, 'другая дата'), 0, false).past).toEqual([]);
  });
});
