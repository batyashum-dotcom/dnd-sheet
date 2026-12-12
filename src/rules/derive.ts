import { ABILITIES, SKILLS, type Ability, type Character, type Edition, type Skill } from '../model/schema';
import { armorClass, type ArmorClassResult } from './armor';
import { unarmedStrike, weaponAttacks, type UnarmedStrike, type WeaponAttack } from './attacks';
import { abilityModifier, abilityPart, proficiencyBonus, ruleEdition, totalLevel } from './core';
import { conditionEffects, CONDITION_LABEL, type ConditionEffects } from './conditions';
import { encumbrance, type Encumbrance } from './encumbrance';
import { exhaustionEffects, type ExhaustionEffects } from './exhaustion';
import { evaluateFormula, FormulaError, type FormulaScope } from './formula';
import { hitDice, maxHp } from './hp';
import { activeModifiers, compute, part, setFormulaScope, type Computed, type Part } from './modifiers';
import { spellSlots, type SpellSlots } from './spellcasting';

export const SKILL_ABILITY: Record<Skill, Ability> = {
  acrobatics: 'dex', animalHandling: 'wis', arcana: 'int', athletics: 'str', deception: 'cha',
  history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis',
  nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int',
  sleightOfHand: 'dex', stealth: 'dex', survival: 'wis',
};

/** Навыки, сгруппированные по характеристикам (в порядке ABILITIES); пустые группы (Тел) пропущены. */
export function skillsByAbility(): { ability: Ability; skills: Skill[] }[] {
  return ABILITIES.map((ability) => ({ ability, skills: SKILLS.filter((k) => SKILL_ABILITY[k] === ability) }))
    .filter((g) => g.skills.length > 0);
}

export interface SkillResult extends Computed {
  ability: Ability;
  proficiency: 0 | 0.5 | 1 | 2;
  disadvantage: boolean;
}

export interface SpellcastingResult {
  classId: string;
  ability: Ability;
  saveDC: Computed;
  attack: Computed;
}

export interface ResourceResult {
  id: string;
  max: number;
  used: number;
  error?: string;
}

export interface DerivedSheet {
  totalLevel: number;
  proficiencyBonus: number;
  abilities: Record<Ability, Computed & { modifier: number }>;
  saves: Record<Ability, Computed & { proficient: boolean; disadvantage: boolean; autoFail: boolean }>;
  /** Проверки характеристик без навыка (Мастер на все руки применяется). */
  checks: Record<Ability, Computed & { disadvantage: boolean }>;
  skills: Record<Skill, SkillResult>;
  passive: { perception: Computed; insight: Computed; investigation: Computed };
  initiative: Computed;
  armorClass: ArmorClassResult;
  speed: Record<'walk' | 'fly' | 'swim' | 'climb' | 'burrow', Computed | null>;
  hp: { max: Computed; current: number; temp: number };
  hitDice: ReturnType<typeof hitDice>;
  exhaustion: ExhaustionEffects;
  conditions: ConditionEffects;
  spellcasting: SpellcastingResult[];
  slots: SpellSlots;
  attacks: WeaponAttack[];
  unarmed: UnarmedStrike;
  encumbrance: Encumbrance;
  resources: ResourceResult[];
  /** Заклинания без ячейки по id заклинания. */
  spellUses: Record<string, ResourceResult>;
  /** Сл спасброска Телосложения для поддержания концентрации при уроне. */
  concentrationDC: (damage: number) => number;
}

const profBonus = (level: 0 | 0.5 | 1 | 2, pb: number): number => Math.floor(level * pb);
const PROF_LABEL = { 0: '', 0.5: 'Половина БМ', 1: 'Мастерство', 2: 'Компетентность' } as const;
const PROF_KEY = { 0: '', 0.5: 'part.halfProf', 1: 'part.proficiency', 2: 'part.expertise' } as const;
const profPart = (p: 0.5 | 1 | 2, value: number): Part => part(PROF_KEY[p], PROF_LABEL[p], value);

/** Переменные формул для персонажа (для проверки формул в редакторе). */
export function formulaScope(c: Character): FormulaScope {
  const s = deriveSheet(c);
  const level = s.totalLevel;
  return {
    vars: {
      PB: s.proficiencyBonus,
      LEVEL: level,
      ...Object.fromEntries(ABILITIES.map((a) => [`${a.toUpperCase()}_MOD`, s.abilities[a].modifier])),
      ...Object.fromEntries(ABILITIES.map((a) => [a.toUpperCase(), s.abilities[a].value])),
    },
    classLevel: (key) => c.classes.filter((cl) => cl.id === key || cl.entry.ref?.id === key.toLowerCase() || cl.entry.name.en?.toLowerCase() === key.toLowerCase()).reduce((n, cl) => n + cl.level, 0),
  };
}

/** Уровень монаха и редакция класса — для Боевых искусств. */
function monkOf(c: Character): { level: number; edition: Edition } | undefined {
  const m = c.classes.find((cl) => cl.entry.ref?.id === 'monk' || cl.entry.name.en?.toLowerCase() === 'monk');
  return m ? { level: m.level, edition: m.entry.edition } : undefined;
}

export function deriveSheet(c: Character): DerivedSheet {
  try {
    return derive(c);
  } finally {
    setFormulaScope(null);
  }
}

function derive(c: Character): DerivedSheet {
  const level = totalLevel(c);
  const pb = proficiencyBonus(Math.max(1, level));
  const classLevel = (key: string) => {
    const k = key.toLowerCase();
    return c.classes
      .filter((cl) => cl.id === key || cl.entry.ref?.id === k || cl.entry.name.en?.toLowerCase() === k)
      .reduce((s, cl) => s + cl.level, 0);
  };
  // Характеристики считаются первыми: их формулы видят только PB и уровни.
  setFormulaScope({ vars: { PB: pb, LEVEL: level }, classLevel });
  const ex = exhaustionEffects(c);
  const cond = conditionEffects(c);

  // Характеристики
  const abilities = {} as DerivedSheet['abilities'];
  for (const a of ABILITIES) {
    const r = compute(c, [part('part.baseScore', 'База', c.abilities[a].base)], [`ability.${a}`]);
    const value = Math.min(30, Math.max(1, r.value));
    abilities[a] = { ...r, value, modifier: abilityModifier(value) };
  }
  const mods = Object.fromEntries(ABILITIES.map((a) => [a, abilities[a].modifier])) as Record<Ability, number>;
  const scores = Object.fromEntries(ABILITIES.map((a) => [a, abilities[a].value])) as Record<Ability, number>;
  const scope: FormulaScope = {
    vars: {
      PB: pb,
      LEVEL: level,
      ...Object.fromEntries(ABILITIES.map((a) => [`${a.toUpperCase()}_MOD`, mods[a]])),
      ...Object.fromEntries(ABILITIES.map((a) => [a.toUpperCase(), scores[a]])),
    },
    classLevel,
  };
  setFormulaScope(scope);
  const exPart: Part[] = ex.d20Penalty ? [part('part.exhaustion', 'Истощение', ex.d20Penalty)] : [];

  // Спасброски
  const saves = {} as DerivedSheet['saves'];
  for (const a of ABILITIES) {
    const proficient = c.proficiencies.saves.includes(a);
    const parts: Part[] = [abilityPart(a, mods[a])];
    if (proficient) parts.push(profPart(1, pb));
    saves[a] = {
      ...compute(c, [...parts, ...exPart], [`save.${a}`, 'save.all']),
      proficient,
      disadvantage: ex.attackSaveDisadvantage || Boolean(cond.saveDisadvantage[a]),
      autoFail: Boolean(cond.saveAutoFail[a]),
    };
  }

  // Проверки характеристик
  const checks = {} as DerivedSheet['checks'];
  for (const a of ABILITIES) {
    const parts: Part[] = [abilityPart(a, mods[a])];
    if (c.proficiencies.jackOfAllTrades) parts.push(profPart(0.5, profBonus(0.5, pb)));
    checks[a] = { ...compute(c, [...parts, ...exPart], [`check.${a}`, 'check.all']), disadvantage: ex.checkDisadvantage || cond.checkDisadvantage };
  }

  // Навыки
  const skills = {} as DerivedSheet['skills'];
  for (const s of SKILLS) {
    const ability = SKILL_ABILITY[s];
    let prof = c.proficiencies.skills[s] ?? 0;
    if (prof === 0 && c.proficiencies.jackOfAllTrades) prof = 0.5;
    const parts: Part[] = [abilityPart(ability, mods[ability])];
    if (prof > 0) parts.push(profPart(prof as 0.5 | 1 | 2, profBonus(prof, pb)));
    skills[s] = {
      ...compute(c, [...parts, ...exPart], [`skill.${s}`, 'check.all', `check.${ability}`]),
      ability,
      proficiency: prof,
      disadvantage: ex.checkDisadvantage || cond.checkDisadvantage,
    };
  }

  // Пассивные проверки: 10 + навык (штраф истощения 2024 входит в навык).
  // Помеха 2014 даёт −5 к пассивной проверке.
  const passive = (s: Skill): Computed => {
    const parts: Part[] = [part('part.base', 'Базовое', 10), part(`skill.${s}`, 'Навык', skills[s].value)];
    if (skills[s].disadvantage) parts.push(part('part.disadvantage', 'Помеха', -5));
    return compute(c, parts, [`passive.${s}`]);
  };

  // Инициатива — проверка Ловкости (Мастер на все руки применяется).
  const initParts: Part[] = [abilityPart('dex', mods.dex)];
  if (c.proficiencies.jackOfAllTrades) initParts.push(profPart(0.5, profBonus(0.5, pb)));
  const initiative = compute(c, [...initParts, ...exPart], ['initiative', 'check.all', 'check.dex']);

  const ac = armorClass(c, mods, scores);
  const enc = encumbrance(c, scores.str);

  // Скорость
  const speedFor = (kind: keyof DerivedSheet['speed']): Computed | null => {
    // Скорости нет, но её даёт предмет (Кольцо плавания) — считаем от 0.
    const base = c.movement[kind] ?? (activeModifiers(c, [`speed.${kind}`]).length ? 0 : undefined);
    if (base === undefined) return null;
    const parts: Part[] = [part('part.baseSpeed', 'Базовая', base)];
    if (ac.strTooLow) parts.push(part('part.heavyArmor', 'Тяжёлый доспех', -10));
    if (enc.speedPenalty) parts.push(part('part.encumbrance', 'Загруженность', -enc.speedPenalty));
    if (ex.speedPenalty) parts.push(part('part.exhaustion', 'Истощение', -ex.speedPenalty));
    const r = compute(c, parts, [`speed.${kind}`, 'speed.all']);
    const value = Math.max(0, Math.floor((r.value * ex.speedMultiplier) / 5) * 5);
    const withEx = value === r.value ? r : { ...r, value, parts: [...r.parts, part('part.exhaustion', 'Истощение', value - r.value)] };
    // Состояние со скоростью 0 перекрывает всё, кроме ручной замены значения.
    if (cond.speedZero && !withEx.overridden && withEx.value > 0) {
      return { ...withEx, value: 0, parts: [...withEx.parts, part(`condition.${cond.speedZero}`, CONDITION_LABEL[cond.speedZero], -withEx.value)] };
    }
    return withEx;
  };

  // Заклинательство
  const spellcasting: SpellcastingResult[] = c.classes
    .filter((cl) => cl.spellcasting && cl.spellcasting.progression !== 'none')
    .map((cl) => {
      const a = cl.spellcasting!.ability;
      const base: Part[] = [profPart(1, pb), abilityPart(a, mods[a])];
      return {
        classId: cl.id,
        ability: a,
        saveDC: compute(c, [part('part.base', 'Базовое', 8), ...base], ['spell.dc', `spell.dc.${cl.id}`]),
        attack: compute(c, [...base, ...exPart], ['spell.attack', `spell.attack.${cl.id}`]),
      };
    });

  // Ресурсы по формулам
  const resources: ResourceResult[] = c.resources.map((r) => {
    try {
      return { id: r.id, max: Math.max(0, evaluateFormula(r.max, scope)), used: r.used };
    } catch (e) {
      return { id: r.id, max: 0, used: r.used, error: e instanceof FormulaError ? e.message : String(e) };
    }
  });

  // Заклинания без ячейки: сколько раз можно (формула) и сколько потрачено.
  const spellUses: Record<string, ResourceResult> = {};
  for (const sp of c.spells) {
    if (!sp.freeUses) continue;
    try {
      spellUses[sp.id] = { id: sp.id, max: Math.max(0, evaluateFormula(sp.freeUses.max, scope)), used: sp.freeUses.used };
    } catch (e) {
      spellUses[sp.id] = { id: sp.id, max: 0, used: sp.freeUses.used, error: e instanceof FormulaError ? e.message : String(e) };
    }
  }

  const hpMax = maxHp(c, mods.con, ex.hpMaxHalved);
  const concentrationCap = ruleEdition(c, 'concentrationDC') === '2024';

  return {
    totalLevel: level,
    proficiencyBonus: pb,
    abilities,
    saves,
    checks,
    skills,
    passive: { perception: passive('perception'), insight: passive('insight'), investigation: passive('investigation') },
    initiative,
    armorClass: ac,
    speed: {
      walk: speedFor('walk'), fly: speedFor('fly'), swim: speedFor('swim'),
      climb: speedFor('climb'), burrow: speedFor('burrow'),
    },
    hp: { max: hpMax, current: Math.min(c.hp.current, hpMax.value), temp: c.hp.temp },
    hitDice: hitDice(c),
    exhaustion: ex,
    conditions: cond,
    spellcasting,
    slots: spellSlots(c),
    attacks: weaponAttacks(c, mods, pb, ex.d20Penalty),
    unarmed: unarmedStrike(c, ruleEdition(c, 'unarmedStrike'), mods, pb, ex.d20Penalty, monkOf(c)),
    encumbrance: enc,
    resources,
    spellUses,
    concentrationDC: (damage) => {
      const dc = Math.max(10, Math.floor(damage / 2));
      return concentrationCap ? Math.min(30, dc) : dc;
    },
  };
}
