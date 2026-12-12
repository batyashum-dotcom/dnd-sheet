import type { ClassKey } from './classes';
import type { Edition, Localized, Skill } from '../model/schema';

/**
 * Выборы класса на уровне (PHB 2014 / SRD 5.1 и 5.2): боевой стиль и компетентность.
 * Стиль 2024 — черта категории «Боевой стиль» из справочника; 2014 — список ниже
 * (описания стилей 2014 в собранном справочнике нет, текст — краткий пересказ SRD 5.1).
 */

export interface FightingStyle2014 { id: string; name: Localized; text: Localized }

export const FIGHTING_STYLES_2014: FightingStyle2014[] = [
  { id: 'archery', name: { ru: 'Стрельба', en: 'Archery' }, text: { ru: '+2 к броскам атаки дальнобойным оружием.', en: '+2 bonus to attack rolls you make with ranged weapons.' } },
  { id: 'defense', name: { ru: 'Оборона', en: 'Defense' }, text: { ru: 'Пока вы носите доспех, +1 к КД.', en: 'While you are wearing armor, you gain a +1 bonus to AC.' } },
  { id: 'dueling', name: { ru: 'Дуэлянт', en: 'Dueling' }, text: { ru: 'Держа рукопашное оружие в одной руке и без другого оружия, вы получаете +2 к урону этим оружием.', en: 'When you are wielding a melee weapon in one hand and no other weapons, you gain a +2 bonus to damage rolls with that weapon.' } },
  { id: 'great-weapon-fighting', name: { ru: 'Сражение большим оружием', en: 'Great Weapon Fighting' }, text: { ru: 'Выпав 1 или 2 на кости урона рукопашным оружием в двух руках, можно перебросить кость и взять новый результат (оружие должно быть двуручным или универсальным).', en: 'When you roll a 1 or 2 on a damage die for an attack with a melee weapon wielded in two hands, you can reroll the die and must use the new roll. The weapon must have the two-handed or versatile property.' } },
  { id: 'protection', name: { ru: 'Защита', en: 'Protection' }, text: { ru: 'Когда видимое вами существо атакует цель в пределах 5 футов от вас, кроме вас, вы можете реакцией создать помеху на этот бросок атаки. Нужен щит.', en: 'When a creature you can see attacks a target other than you that is within 5 feet of you, you can use your reaction to impose disadvantage on the attack roll. You must be wielding a shield.' } },
  { id: 'two-weapon-fighting', name: { ru: 'Сражение двумя оружиями', en: 'Two-Weapon Fighting' }, text: { ru: 'Сражаясь двумя оружиями, вы добавляете модификатор характеристики к урону второй атаки.', en: 'When you engage in two-weapon fighting, you can add your ability modifier to the damage of the second attack.' } },
];

/** Какие стили 2014 доступны классу. */
const STYLES_2014: Partial<Record<ClassKey, string[]>> = {
  fighter: FIGHTING_STYLES_2014.map((s) => s.id),
  paladin: ['defense', 'dueling', 'great-weapon-fighting', 'protection'],
  ranger: ['archery', 'defense', 'dueling', 'two-weapon-fighting'],
};

export type ClassChoice =
  | { kind: 'fightingStyle'; options: string[] }
  | { kind: 'expertise'; choose: number; only?: Skill[] };

type LevelTable = Partial<Record<ClassKey, Record<number, ClassChoice[]>>>;

const SCHOLAR: Skill[] = ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'];
const STYLE24 = ['archery', 'defense', 'great-weapon-fighting', 'two-weapon-fighting'];
const ex = (choose: number, only?: Skill[]): ClassChoice => ({ kind: 'expertise', choose, ...(only ? { only } : {}) });

const TABLE: Record<Edition, LevelTable> = {
  2014: {
    fighter: { 1: [{ kind: 'fightingStyle', options: STYLES_2014.fighter! }] },
    paladin: { 2: [{ kind: 'fightingStyle', options: STYLES_2014.paladin! }] },
    ranger: { 2: [{ kind: 'fightingStyle', options: STYLES_2014.ranger! }] },
    rogue: { 1: [ex(2)], 6: [ex(2)] },
    bard: { 3: [ex(2)], 10: [ex(2)] },
  },
  2024: {
    fighter: { 1: [{ kind: 'fightingStyle', options: STYLE24 }] },
    paladin: { 2: [{ kind: 'fightingStyle', options: STYLE24 }] },
    ranger: { 2: [{ kind: 'fightingStyle', options: STYLE24 }, ex(1)], 9: [ex(2)] },
    rogue: { 1: [ex(2)], 6: [ex(2)] },
    bard: { 2: [ex(2)], 9: [ex(2)] },
    wizard: { 2: [ex(1, SCHOLAR)] },
  },
};

/** Подклассы с дополнительным боевым стилем: Чемпион (2014 — 10-й, 2024 — 7-й уровень). */
const SUBCLASS_STYLE: Record<string, { level: number; edition: Edition }> = {
  champion: { level: 10, edition: '2014' },
};

/** Выборы класса на уровне класса level (и подкласса, если задан). */
export function classChoicesAt(edition: Edition, key: ClassKey | undefined, level: number, subclassId?: string): ClassChoice[] {
  if (!key) return [];
  const out = [...(TABLE[edition][key]?.[level] ?? [])];
  if (subclassId === 'champion' && key === 'fighter') {
    const at = edition === '2014' ? SUBCLASS_STYLE.champion!.level : 7;
    if (level === at) out.push({ kind: 'fightingStyle', options: edition === '2014' ? STYLES_2014.fighter! : STYLE24 });
  }
  return out;
}

/** Эффекты стиля, которые можно посчитать (остальное — в описании умения). */
export const STYLE_EFFECTS: Record<string, { target: string; value: number; when?: 'armored' }[]> = {
  archery: [{ target: 'attack.ranged', value: 2 }],
  defense: [{ target: 'ac', value: 1, when: 'armored' }],
};
