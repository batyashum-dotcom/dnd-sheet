import type { Ability, Character, ConditionId } from '../model/schema';
import { ruleEdition } from './core';

/**
 * Механические эффекты состояний (§4.6), которые меняют цифры листа.
 * Условные эффекты (Испуганный — пока виден источник) и эффекты для атак ПО персонажу
 * в цифры не идут: их показывает описание состояния.
 */
export interface ConditionEffects {
  active: ConditionId[];
  /** Состояние, из-за которого скорость 0 (первое по списку). */
  speedZero?: ConditionId;
  /** Помеха на проверки характеристик и атаки (Отравленный). */
  checkDisadvantage: boolean;
  attackDisadvantage: boolean;
  /** Спасброски с помехой (Опутанный — Ловкость). */
  saveDisadvantage: Partial<Record<Ability, ConditionId>>;
  /** Автоматический провал спасбросков Силы и Ловкости. */
  saveAutoFail: Partial<Record<Ability, ConditionId>>;
  /** Недееспособен: не может совершать действия и реакции. */
  incapacitated: boolean;
}

const SPEED_ZERO_BOTH: ConditionId[] = ['grappled', 'restrained', 'paralyzed', 'petrified', 'unconscious'];
const AUTO_FAIL_STR_DEX: ConditionId[] = ['paralyzed', 'petrified', 'stunned', 'unconscious'];
const INCAPACITATING: ConditionId[] = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];

/** Русские подписи для разбивки значений (как прочие подписи правил). */
export const CONDITION_LABEL: Record<ConditionId, string> = {
  blinded: 'Ослеплённый', charmed: 'Очарованный', deafened: 'Оглохший', exhaustion: 'Истощение',
  frightened: 'Испуганный', grappled: 'Схваченный', incapacitated: 'Недееспособный', invisible: 'Невидимый',
  paralyzed: 'Парализованный', petrified: 'Окаменевший', poisoned: 'Отравленный', prone: 'Опрокинутый',
  restrained: 'Опутанный', stunned: 'Ошеломлённый', unconscious: 'Бессознательный',
};

export function conditionEffects(c: Character): ConditionEffects {
  const active: ConditionId[] = c.conditions.map((x) => x.id).filter((id) => id !== 'exhaustion');
  const has = (id: ConditionId) => active.includes(id);
  // 2014: Ошеломлённый тоже не может двигаться; в 2024 скорость не обнуляется.
  const speedZeroList = ruleEdition(c, 'conditions') === '2014' ? [...SPEED_ZERO_BOTH, 'stunned' as const] : SPEED_ZERO_BOTH;
  const autoFail = AUTO_FAIL_STR_DEX.find(has);
  return {
    active,
    speedZero: speedZeroList.find(has),
    checkDisadvantage: has('poisoned'),
    attackDisadvantage: has('poisoned') || has('blinded') || has('prone') || has('restrained'),
    saveDisadvantage: has('restrained') ? { dex: 'restrained' } : {},
    saveAutoFail: autoFail ? { str: autoFail, dex: autoFail } : {},
    incapacitated: INCAPACITATING.some(has),
  };
}
