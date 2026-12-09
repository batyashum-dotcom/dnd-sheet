import type { Character } from '../model/schema';
import { deriveSheet } from './derive';
import { applyDamage, applyHealing, type DamageOutcome } from './hp';

export interface DamageResult {
  character: Character;
  outcome: DamageOutcome;
  /** Сл спасброска концентрации, если персонаж концентрировался и остался в сознании. */
  concentrationDC?: number;
  /** Концентрация прервана, потому что персонаж упал до 0 хитов. */
  concentrationLost?: string;
}

/**
 * Урон по персонажу с последствиями 0 хитов: падение до 0 — состояние «Без сознания»
 * и конец концентрации; урон при 0 — провал спасброска от смерти; большой остаток — мгновенная смерть.
 */
export function damageCharacter(c: Character, amount: number): DamageResult {
  const s = deriveSheet(c);
  const { outcome, ...hp } = applyDamage(c.hp, amount, s.hp.max.value);
  let next: Character = { ...c, hp: { ...c.hp, ...hp } };
  const atZero = hp.current === 0 && outcome !== 'hurt';
  let concentrationLost: string | undefined;
  if (atZero) {
    if (c.concentration) {
      concentrationLost = c.concentration;
      next = { ...next, concentration: undefined };
    }
    if (!next.conditions.some((x) => x.id === 'unconscious')) {
      next = { ...next, conditions: [...next.conditions, { id: 'unconscious' }] };
    }
  }
  const concentrationDC = c.concentration && !atZero ? s.concentrationDC(amount) : undefined;
  return { character: next, outcome, concentrationDC, concentrationLost };
}

/** Лечение; поднявшись с 0 хитов, персонаж приходит в себя (снимается «Без сознания»). */
export function healCharacter(c: Character, amount: number): Character {
  const hp = applyHealing(c.hp, amount, deriveSheet(c).hp.max.value);
  const revived = c.hp.current === 0 && hp.current > 0;
  return {
    ...c,
    hp: { ...c.hp, ...hp },
    conditions: revived ? c.conditions.filter((x) => x.id !== 'unconscious') : c.conditions,
  };
}
