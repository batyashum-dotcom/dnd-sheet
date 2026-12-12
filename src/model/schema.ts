import { z } from 'zod';

/**
 * Модель персонажа. Хранит только то, что вводит игрок:
 * всё производное (модификаторы, КД, бонусы навыков, ячейки) считает src/rules.
 */

export const CURRENT_SCHEMA_VERSION = 1;

export const EDITIONS = ['2014', '2024'] as const;
export const Edition = z.enum(EDITIONS);
export type Edition = z.infer<typeof Edition>;

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export const Ability = z.enum(ABILITIES);
export type Ability = z.infer<typeof Ability>;

export const SKILLS = [
  'acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception', 'history',
  'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception',
  'performance', 'persuasion', 'religion', 'sleightOfHand', 'stealth', 'survival',
] as const;
export const Skill = z.enum(SKILLS);
export type Skill = z.infer<typeof Skill>;

/** Механики, где редакции расходятся. Значение берётся из baseEdition или ruleOverrides. */
export const RULE_KEYS = [
  'exhaustion', 'longRestHitDice', 'abilityScoreSource', 'originFeat', 'weaponMastery',
  'unarmedStrike', 'inspiration', 'conditions', 'concentrationDC', 'terminology',
] as const;
export const RuleKey = z.enum(RULE_KEYS);
export type RuleKey = z.infer<typeof RuleKey>;

export const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export const Size = z.enum(SIZES);
export type Size = z.infer<typeof Size>;

export const CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated',
  'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
] as const;
export const ConditionId = z.enum(CONDITIONS);
export type ConditionId = z.infer<typeof ConditionId>;

export const Localized = z.object({ en: z.string().optional(), ru: z.string().optional() });
export type Localized = z.infer<typeof Localized>;

export const ContentRef = z.object({
  source: z.enum(['srd51', 'srd52', 'custom']),
  id: z.string(),
});
export type ContentRef = z.infer<typeof ContentRef>;

/** Элемент контента: ссылка на справочник + копия данных (офлайн и правки игрока). */
export const Entry = z.object({
  ref: ContentRef.optional(),
  edition: Edition,
  name: Localized,
  text: Localized.optional(),
});
export type Entry = z.infer<typeof Entry>;

/**
 * Цель модификатора. Примеры: 'ability.str', 'save.dex', 'save.all', 'skill.stealth',
 * 'check.all', 'ac', 'initiative', 'speed.walk', 'hp.max', 'spell.dc', 'spell.attack',
 * 'attack.all', 'passive.perception'.
 */
export const StatPath = z.string().min(1);
export type StatPath = z.infer<typeof StatPath>;

export const Modifier = z.object({
  id: z.string(),
  target: StatPath,
  /** add — прибавить; set — заменить итог; atLeast — итог не меньше value (Перчатки мощи огра: Сила 19). */
  kind: z.enum(['add', 'set', 'atLeast']),
  value: z.number(),
  label: z.string(),
  /** id предмета/умения; модификатор действует, только пока источник активен. */
  sourceId: z.string().optional(),
  /** Для add: итог после прибавки не выше этого (камень Йоун: +2, максимум 20). */
  max: z.number().optional(),
  /**
   * Формула вместо числа: 'CHA_MOD', 'PB', 'floor(LEVEL / 2)' (см. rules/formula).
   * Если задана, value не используется.
   */
  formula: z.string().optional(),
  /** Условие по доспеху: нет доспеха / ни доспеха, ни щита / доспех надет / лёгкий доспех или без него. */
  when: z.enum(['noArmor', 'noArmorNoShield', 'armored', 'lightOrNoArmor']).optional(),
});
export type Modifier = z.infer<typeof Modifier>;

export const CasterProgression = z.enum(['none', 'full', 'half', 'third', 'pact']);
export type CasterProgression = z.infer<typeof CasterProgression>;

export const CharacterClass = z.object({
  id: z.string(),
  entry: Entry,
  level: z.number().int().min(1).max(20),
  subclass: Entry.optional(),
  hitDie: z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]),
  spellcasting: z
    .object({ ability: Ability, progression: CasterProgression })
    .optional(),
  /**
   * Прирост хитов по уровням (значение кости, без Тел.). Отсутствующие уровни
   * считаются по среднему. Первый уровень стартового класса — максимум кости.
   */
  hpRolls: z.array(z.number().int().min(1)).default([]),
  /** Ключ из таблицы безоружной защиты, если умение есть. */
  unarmoredDefense: z.enum(['barbarian', 'monk']).optional(),
});
export type CharacterClass = z.infer<typeof CharacterClass>;

export const ArmorStats = z.object({
  category: z.enum(['light', 'medium', 'heavy', 'shield']),
  baseAC: z.number().int(),
  strRequirement: z.number().int().optional(),
  stealthDisadvantage: z.boolean().default(false),
});
export type ArmorStats = z.infer<typeof ArmorStats>;

export const WeaponStats = z.object({
  category: z.enum(['simple', 'martial']),
  kind: z.enum(['melee', 'ranged']),
  damage: z.string(), // '1d8'
  damageType: z.string(),
  versatileDamage: z.string().optional(),
  properties: z.array(z.string()).default([]), // 'finesse', 'thrown', 'light', ...
  mastery: z.string().optional(), // 2024
  magicBonus: z.number().int().default(0),
  proficient: z.boolean().default(true),
});
export type WeaponStats = z.infer<typeof WeaponStats>;

export const Item = z.object({
  id: z.string(),
  entry: Entry,
  quantity: z.number().int().min(0).default(1),
  weight: z.number().min(0).default(0), // фунты за штуку
  valueGp: z.number().min(0).optional(),
  location: z.enum(['equipped', 'carried', 'pack', 'stored']).default('carried'),
  requiresAttunement: z.boolean().default(false),
  attuned: z.boolean().default(false),
  /** Заряды; regain — сколько восполняется на рассвете по описанию («1d6+1», «all»), подсказка в мастере отдыха. */
  charges: z.object({ max: z.number().int(), used: z.number().int(), regain: z.string().optional() }).optional(),
  /** Комментарий игрока: особенности, свойства от мастера (показывается в атаках и инвентаре). */
  note: z.string().optional(),
  armor: ArmorStats.optional(),
  weapon: WeaponStats.optional(),
});
export type Item = z.infer<typeof Item>;

export const Recharge = z.enum(['short', 'long', 'manual']);
export type Recharge = z.infer<typeof Recharge>;

export const Resource = z.object({
  id: z.string(),
  name: Localized,
  /** Число или формула: 'PB', 'CHA_MOD', '1 + LEVEL(monk)', 'max(1, WIS_MOD)'. */
  max: z.string(),
  used: z.number().int().min(0).default(0),
  recharge: Recharge,
  sourceId: z.string().optional(),
});
export type Resource = z.infer<typeof Resource>;

export const Feature = z.object({
  id: z.string(),
  entry: Entry,
  /** dm — особое умение, выданное мастером; other — прочее. */
  origin: z.enum(['class', 'subclass', 'species', 'background', 'feat', 'dm', 'other']),
  classId: z.string().optional(),
  /** Уровень персонажа, на котором получено (черты и повышения характеристик). */
  level: z.number().int().min(1).max(20).optional(),
});
export type Feature = z.infer<typeof Feature>;

export const SpellEntry = z.object({
  id: z.string(),
  entry: Entry,
  level: z.number().int().min(0).max(9),
  classId: z.string().optional(),
  prepared: z.boolean().default(false),
  alwaysPrepared: z.boolean().default(false),
  concentration: z.boolean().default(false),
  ritual: z.boolean().default(false),
  /** Комментарий игрока к заклинанию. */
  note: z.string().optional(),
  /**
   * Сотворение без ячейки N раз (черта, раса, предмет, умение класса):
   * максимум — число или формула (PB, CHA_MOD…), восстановление на отдыхе.
   */
  freeUses: z.object({
    max: z.string(),
    used: z.number().int().min(0).default(0),
    recharge: Recharge,
    /** Откуда: «Посвящённый в магию», «Кольцо…» — подпись к отметкам. */
    from: z.string().optional(),
  }).optional(),
  /**
   * Заклинание магического предмета: доступно, пока предмет надет (и настроен, если нужно).
   * cost — сколько зарядов предмета тратит сотворение (нет — по желанию или freeUses «до рассвета»);
   * dc/attack — Сл и бонус атаки самого предмета; castLevel — каким уровнем сотворяется.
   */
  item: z.object({
    id: z.string(),
    cost: z.number().int().min(0).optional(),
    dc: z.number().int().optional(),
    attack: z.number().int().optional(),
    castLevel: z.number().int().min(1).max(9).optional(),
  }).optional(),
});
export type SpellEntry = z.infer<typeof SpellEntry>;

const ProficiencyLevel = z.union([z.literal(0), z.literal(0.5), z.literal(1), z.literal(2)]);
export type ProficiencyLevel = z.infer<typeof ProficiencyLevel>;

export const Character = z.object({
  id: z.string(),
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().optional(),

  baseEdition: Edition,
  ruleOverrides: z.partialRecord(RuleKey, Edition).default({}),

  info: z.object({
    name: z.string(),
    alignment: z.string().optional(),
    xp: z.number().int().min(0).optional(),
    size: Size.default('medium'),
    species: Entry.optional(),
    /** Подраса (2014) или линия/наследие (2024) из SRD — по ней добавляются заклинания на 3-м и 5-м уровне. */
    subspecies: Entry.optional(),
    background: Entry.optional(),
    /** Портрет: квадрат, data URL (JPEG/WebP), не больше ~200 КБ (§4.2). Входит в экспорт. */
    portrait: z.string().regex(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/).max(300_000).optional(),
  }),
  appearance: z
    .object({
      age: z.string(), height: z.string(), build: z.string(), skin: z.string(),
      hair: z.string(), eyes: z.string(), marks: z.string(), attire: z.string(),
      free: z.string(),
    })
    .partial()
    .default({}),

  classes: z.array(CharacterClass).default([]),

  abilities: z.record(Ability, z.object({ base: z.number().int().min(1).max(30) })),
  modifiers: z.array(Modifier).default([]),
  proficiencies: z.object({
    skills: z.partialRecord(Skill, ProficiencyLevel).default({}),
    saves: z.array(Ability).default([]),
    /** Мастер на все руки: половина БМ ко всем проверкам без владения. */
    jackOfAllTrades: z.boolean().default(false),
    armor: z.array(z.string()).default([]),
    weapons: z.array(z.string()).default([]),
    tools: z.array(z.object({ name: z.string(), level: ProficiencyLevel })).default([]),
    languages: z.array(z.string()).default([]),
  }),
  movement: z
    .object({
      walk: z.number().int().min(0).default(30),
      fly: z.number().int().optional(),
      swim: z.number().int().optional(),
      climb: z.number().int().optional(),
      burrow: z.number().int().optional(),
    })
    .default({ walk: 30 }),

  hp: z.object({
    current: z.number().int(),
    temp: z.number().int().min(0).default(0),
    /** Ручной максимум; если задан, расчёт игнорируется. */
    maxOverride: z.number().int().min(1).optional(),
    /** Потраченные Кости хитов по размеру кости: { 8: 2, 10: 1 }. */
    hitDiceUsed: z.record(z.string(), z.number().int().min(0)).default({}),
    deathSaves: z
      .object({ successes: z.number().int().min(0).max(3), failures: z.number().int().min(0).max(3) })
      .default({ successes: 0, failures: 0 }),
  }),
  conditions: z.array(z.object({ id: ConditionId, level: z.number().int().min(1).max(6).optional() })).default([]),
  concentration: z.string().optional(),
  /** Устаревшее поле (не используется); вдохновение — в inspirations. */
  inspiration: z.boolean().default(false),
  /** Полученное вдохновение: за что и когда. Количество = длина списка. */
  inspirations: z.array(z.object({ id: z.string(), reason: z.string(), at: z.string() })).default([]),

  features: z.array(Feature).default([]),
  resources: z.array(Resource).default([]),
  spells: z.array(SpellEntry).default([]),
  slotsUsed: z.record(z.string(), z.number().int().min(0)).default({}),
  pactSlotsUsed: z.number().int().min(0).default(0),

  inventory: z.array(Item).default([]),
  currency: z
    .object({ cp: z.number().int().min(0), sp: z.number().int().min(0), ep: z.number().int().min(0),
              gp: z.number().int().min(0), pp: z.number().int().min(0) })
    .default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),

  notes: z
    .object({ traits: z.string(), ideals: z.string(), bonds: z.string(), flaws: z.string(),
              backstory: z.string(), free: z.string() })
    .partial()
    .default({}),
  /** Заметки на листе: задания, НПС, фразы — с заголовком, текст в Markdown. */
  journal: z.array(z.object({ id: z.string(), title: z.string(), text: z.string() })).default([]),
  settings: z
    .object({
      useMilestones: z.boolean().default(false),
      variantEncumbrance: z.boolean().default(false),
      coinWeight: z.boolean().default(false),
    })
    .default({ useMilestones: false, variantEncumbrance: false, coinWeight: false }),
});
export type Character = z.infer<typeof Character>;
/** Входной тип (поля с default необязательны) — для фабрик и импорта. */
export type CharacterInput = z.input<typeof Character>;

export const Snapshot = z.object({
  id: z.string(),
  characterId: z.string(),
  createdAt: z.string(),
  label: z.string(),
  auto: z.boolean(),
  data: Character,
});
export type Snapshot = z.infer<typeof Snapshot>;
