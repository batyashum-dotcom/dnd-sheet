/**
 * Безопасный вычислитель формул ресурсов (без eval).
 * Грамматика: числа, + - * /, скобки, унарный минус,
 * переменные (PB, LEVEL, STR_MOD…), функции min/max/floor/ceil/step и LEVEL(classKey).
 * Деление целочисленное с округлением вниз, как принято в D&D.
 */

export interface FormulaScope {
  vars: Record<string, number>;
  /** Уровень в классе по ключу (id класса или английское название в нижнем регистре). */
  classLevel: (key: string) => number;
}

export class FormulaError extends Error {}

type Token =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string };

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const re = /\s*(?:(\d+)|([A-Za-z_][A-Za-z0-9_-]*)|([-+*/(),]))/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new FormulaError(`Неожиданный символ в формуле: «${src.slice(pos).trim()}»`);
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'num', v: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] });
    else out.push({ t: 'op', v: m[3]! });
  }
  return out;
}

const FUNCS: Record<string, (args: number[]) => number> = {
  min: (a) => Math.min(...a),
  max: (a) => Math.max(...a),
  floor: (a) => Math.floor(a[0] ?? 0),
  ceil: (a) => Math.ceil(a[0] ?? 0),
  /** step(уровень, ур1, знач1, ур2, знач2, …) — значение последнего порога ≤ уровня (0, если ни одного). */
  step: (a) => {
    const [x = 0, ...pairs] = a;
    let v = 0;
    for (let i = 0; i + 1 < pairs.length; i += 2) if (x >= pairs[i]!) v = pairs[i + 1]!;
    return v;
  },
};

export function evaluateFormula(src: string, scope: FormulaScope): number {
  const tokens = tokenize(src);
  let i = 0;
  const peek = () => tokens[i];
  const isOp = (v: string) => {
    const t = peek();
    return t?.t === 'op' && t.v === v;
  };
  const expect = (v: string) => {
    if (!isOp(v)) throw new FormulaError(`Ожидалось «${v}»`);
    i++;
  };

  const expr = (): number => {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = (tokens[i++] as { v: string }).v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const term = (): number => {
    let v = unary();
    while (isOp('*') || isOp('/')) {
      const op = (tokens[i++] as { v: string }).v;
      const r = unary();
      if (op === '/' && r === 0) throw new FormulaError('Деление на ноль');
      v = op === '*' ? v * r : Math.floor(v / r);
    }
    return v;
  };
  const unary = (): number => {
    if (isOp('-')) {
      i++;
      return -unary();
    }
    return primary();
  };
  const primary = (): number => {
    const t = tokens[i++];
    if (!t) throw new FormulaError('Неожиданный конец формулы');
    if (t.t === 'num') return t.v;
    if (t.t === 'op' && t.v === '(') {
      const v = expr();
      expect(')');
      return v;
    }
    if (t.t === 'id') {
      if (isOp('(')) {
        i++;
        if (t.v.toUpperCase() === 'LEVEL') {
          const key = tokens[i++];
          if (key?.t !== 'id') throw new FormulaError('LEVEL(...) ожидает ключ класса');
          expect(')');
          return scope.classLevel(key.v);
        }
        const fn = FUNCS[t.v.toLowerCase()];
        if (!fn) throw new FormulaError(`Неизвестная функция «${t.v}»`);
        const args = [expr()];
        while (isOp(',')) {
          i++;
          args.push(expr());
        }
        expect(')');
        return fn(args);
      }
      const v = scope.vars[t.v.toUpperCase()];
      if (v === undefined) throw new FormulaError(`Неизвестная переменная «${t.v}»`);
      return v;
    }
    throw new FormulaError(`Неожиданный символ «${t.v}»`);
  };

  const result = expr();
  if (i < tokens.length) throw new FormulaError('Лишние символы в конце формулы');
  return result;
}
