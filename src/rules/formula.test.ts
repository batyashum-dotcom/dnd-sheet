import { describe, expect, it } from 'vitest';
import { evaluateFormula, FormulaError, type FormulaScope } from './formula';

const scope: FormulaScope = {
  vars: { PB: 3, LEVEL: 7, CHA_MOD: 4, WIS_MOD: -1 },
  classLevel: (k) => ({ monk: 5, bard: 2 } as Record<string, number>)[k.toLowerCase()] ?? 0,
};
const ev = (s: string) => evaluateFormula(s, scope);

describe('evaluateFormula', () => {
  it.each([
    ['3', 3], ['PB', 3], ['cha_mod', 4], ['1 + PB * 2', 7], ['(1 + PB) * 2', 8],
    ['LEVEL / 2', 3], ['-WIS_MOD', 1], ['max(1, WIS_MOD)', 1], ['min(PB, CHA_MOD)', 3],
    ['LEVEL(monk)', 5], ['LEVEL(Bard) * 5', 10], ['LEVEL(fighter)', 0], ['ceil(5)', 5],
  ])('%s = %i', (src, v) => expect(ev(src)).toBe(v));

  it.each(['', 'PB +', 'UNKNOWN', 'foo(1)', '2 / 0', '1 2', 'alert(1)', 'PB; 1'])(
    'ошибка для «%s»',
    (src) => expect(() => ev(src)).toThrow(FormulaError),
  );
});
