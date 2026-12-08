import type { Ability, CasterProgression, CharacterClass, Edition, Localized } from '../model/schema';

/**
 * Каталог классов SRD для мастера повышения уровня (§4.7.1): механические
 * параметры, без текстов умений. Тексты и названия умений по уровням появятся
 * вместе со справочником SRD (§4.13).
 *
 * Источники: SRD 5.1 (2014) и SRD 5.2 (2024), CC-BY 4.0. Сверено с данными
 * 5e-bits/5e-srd-api@a2a71c4 (scripts/fetch-srd.sh): кости, спасброски,
 * требования и владения мультикласса, уровни ASI/дара/подкласса — совпадают.
 */

export type ClassKey =
  | 'barbarian' | 'bard' | 'cleric' | 'druid' | 'fighter' | 'monk'
  | 'paladin' | 'ranger' | 'rogue' | 'sorcerer' | 'warlock' | 'wizard';

export interface Proficiencies {
  /** Категории доспехов: light | medium | heavy | shield. */
  armor: string[];
  /** 'simple' | 'martial' или конкретное оружие. */
  weapons: (string | Localized)[];
  /** Сколько навыков выбрать (напоминание). */
  skills?: number;
  /** Инструменты/инструменты музыкальные (напоминание). */
  tools?: Localized;
}

export interface ClassDef {
  key: ClassKey;
  edition: Edition;
  name: Localized;
  hitDie: CharacterClass['hitDie'];
  saves: [Ability, Ability];
  spellcasting?: { ability: Ability; progression: Exclude<CasterProgression, 'none'> };
  unarmoredDefense?: 'barbarian' | 'monk';
  /** Уровни класса с Увеличением характеристик (2024 — черта «Увеличение характеристик» или другая). */
  asiLevels: number[];
  /** 2024: Эпический дар на 19-м уровне. */
  epicBoonLevel?: number;
  subclassLevel: number;
  /** Требования мультикласса: любой из вариантов; в варианте все характеристики ≥ 13. */
  multiclassReq: Ability[][];
  start: Proficiencies;
  multiclass: Proficiencies;
}

const L = (ru: string, en: string): Localized => ({ ru, en });

const ASI_2014 = [4, 8, 12, 16, 19];
const ASI_2024 = [4, 8, 12, 16];
const ALL_ARMOR = ['light', 'medium', 'heavy', 'shield'];
const LMS = ['light', 'medium', 'shield'];

const W = {
  handCrossbow: L('ручной арбалет', 'hand crossbow'),
  longsword: L('длинный меч', 'longsword'),
  rapier: L('рапира', 'rapier'),
  shortsword: L('короткий меч', 'shortsword'),
  dagger: L('кинжал', 'dagger'),
  dart: L('дротик', 'dart'),
  sling: L('праща', 'sling'),
  quarterstaff: L('боевой посох', 'quarterstaff'),
  lightCrossbow: L('лёгкий арбалет', 'light crossbow'),
  club: L('дубинка', 'club'),
  javelin: L('метательное копьё', 'javelin'),
  mace: L('булава', 'mace'),
  scimitar: L('скимитар', 'scimitar'),
  sickle: L('серп', 'sickle'),
  spear: L('копьё', 'spear'),
  martialLight: L('воинское оружие со свойством «лёгкое»', 'martial weapons with the Light property'),
  martialFinesseLight: L('воинское оружие со свойством «фехтовальное» или «лёгкое»', 'martial weapons with the Finesse or Light property'),
};
const INSTRUMENT = L('музыкальный инструмент', 'musical instrument');
const THIEVES_TOOLS = L('воровские инструменты', "thieves' tools");

type Base = Omit<ClassDef, 'edition' | 'asiLevels' | 'subclassLevel' | 'start' | 'multiclass' | 'epicBoonLevel'>;

const BASE: Record<ClassKey, Base> = {
  barbarian: { key: 'barbarian', name: L('Варвар', 'Barbarian'), hitDie: 12, saves: ['str', 'con'], unarmoredDefense: 'barbarian', multiclassReq: [['str']] },
  bard: { key: 'bard', name: L('Бард', 'Bard'), hitDie: 8, saves: ['dex', 'cha'], spellcasting: { ability: 'cha', progression: 'full' }, multiclassReq: [['cha']] },
  cleric: { key: 'cleric', name: L('Жрец', 'Cleric'), hitDie: 8, saves: ['wis', 'cha'], spellcasting: { ability: 'wis', progression: 'full' }, multiclassReq: [['wis']] },
  druid: { key: 'druid', name: L('Друид', 'Druid'), hitDie: 8, saves: ['int', 'wis'], spellcasting: { ability: 'wis', progression: 'full' }, multiclassReq: [['wis']] },
  fighter: { key: 'fighter', name: L('Воин', 'Fighter'), hitDie: 10, saves: ['str', 'con'], multiclassReq: [['str'], ['dex']] },
  monk: { key: 'monk', name: L('Монах', 'Monk'), hitDie: 8, saves: ['str', 'dex'], unarmoredDefense: 'monk', multiclassReq: [['dex', 'wis']] },
  paladin: { key: 'paladin', name: L('Паладин', 'Paladin'), hitDie: 10, saves: ['wis', 'cha'], spellcasting: { ability: 'cha', progression: 'half' }, multiclassReq: [['str', 'cha']] },
  ranger: { key: 'ranger', name: L('Следопыт', 'Ranger'), hitDie: 10, saves: ['str', 'dex'], spellcasting: { ability: 'wis', progression: 'half' }, multiclassReq: [['dex', 'wis']] },
  rogue: { key: 'rogue', name: L('Плут', 'Rogue'), hitDie: 8, saves: ['dex', 'int'], multiclassReq: [['dex']] },
  sorcerer: { key: 'sorcerer', name: L('Чародей', 'Sorcerer'), hitDie: 6, saves: ['con', 'cha'], spellcasting: { ability: 'cha', progression: 'full' }, multiclassReq: [['cha']] },
  warlock: { key: 'warlock', name: L('Колдун', 'Warlock'), hitDie: 8, saves: ['wis', 'cha'], spellcasting: { ability: 'cha', progression: 'pact' }, multiclassReq: [['cha']] },
  wizard: { key: 'wizard', name: L('Волшебник', 'Wizard'), hitDie: 6, saves: ['int', 'wis'], spellcasting: { ability: 'int', progression: 'full' }, multiclassReq: [['int']] },
};

const SUBCLASS_2014: Record<ClassKey, number> = {
  barbarian: 3, bard: 3, cleric: 1, druid: 2, fighter: 3, monk: 3,
  paladin: 3, ranger: 3, rogue: 3, sorcerer: 1, warlock: 1, wizard: 2,
};

const EXTRA_ASI: Partial<Record<ClassKey, number[]>> = { fighter: [6, 14], rogue: [10] };

const PROF_2014: Record<ClassKey, { start: Proficiencies; multiclass: Proficiencies }> = {
  barbarian: { start: { armor: LMS, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: ['shield'], weapons: ['simple', 'martial'] } },
  bard: {
    start: { armor: ['light'], weapons: ['simple', W.handCrossbow, W.longsword, W.rapier, W.shortsword], skills: 3, tools: INSTRUMENT },
    multiclass: { armor: ['light'], weapons: [], skills: 1, tools: INSTRUMENT },
  },
  cleric: { start: { armor: LMS, weapons: ['simple'], skills: 2 }, multiclass: { armor: LMS, weapons: [] } },
  druid: {
    start: { armor: LMS, weapons: [W.club, W.dagger, W.dart, W.javelin, W.mace, W.quarterstaff, W.scimitar, W.sickle, W.sling, W.spear], skills: 2 },
    multiclass: { armor: LMS, weapons: [] },
  },
  fighter: { start: { armor: ALL_ARMOR, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: LMS, weapons: ['simple', 'martial'] } },
  monk: { start: { armor: [], weapons: ['simple', W.shortsword], skills: 2 }, multiclass: { armor: [], weapons: ['simple', W.shortsword] } },
  paladin: { start: { armor: ALL_ARMOR, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: LMS, weapons: ['simple', 'martial'] } },
  ranger: { start: { armor: LMS, weapons: ['simple', 'martial'], skills: 3 }, multiclass: { armor: LMS, weapons: ['simple', 'martial'], skills: 1 } },
  rogue: {
    start: { armor: ['light'], weapons: ['simple', W.handCrossbow, W.longsword, W.rapier, W.shortsword], skills: 4, tools: THIEVES_TOOLS },
    multiclass: { armor: ['light'], weapons: [], skills: 1, tools: THIEVES_TOOLS },
  },
  sorcerer: { start: { armor: [], weapons: [W.dagger, W.dart, W.sling, W.quarterstaff, W.lightCrossbow], skills: 2 }, multiclass: { armor: [], weapons: [] } },
  warlock: { start: { armor: ['light'], weapons: ['simple'], skills: 2 }, multiclass: { armor: ['light'], weapons: ['simple'] } },
  wizard: { start: { armor: [], weapons: [W.dagger, W.dart, W.sling, W.quarterstaff, W.lightCrossbow], skills: 2 }, multiclass: { armor: [], weapons: [] } },
};

const PROF_2024: Record<ClassKey, { start: Proficiencies; multiclass: Proficiencies }> = {
  barbarian: { start: { armor: LMS, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: ['shield'], weapons: ['martial'] } },
  bard: { start: { armor: ['light'], weapons: ['simple'], skills: 3, tools: INSTRUMENT }, multiclass: { armor: ['light'], weapons: [], skills: 1, tools: INSTRUMENT } },
  cleric: { start: { armor: LMS, weapons: ['simple'], skills: 2 }, multiclass: { armor: LMS, weapons: [] } },
  druid: { start: { armor: ['light', 'shield'], weapons: ['simple'], skills: 2 }, multiclass: { armor: ['light', 'shield'], weapons: [] } },
  fighter: { start: { armor: ALL_ARMOR, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: LMS, weapons: ['martial'] } },
  monk: { start: { armor: [], weapons: ['simple', W.martialLight], skills: 2 }, multiclass: { armor: [], weapons: [] } },
  paladin: { start: { armor: ALL_ARMOR, weapons: ['simple', 'martial'], skills: 2 }, multiclass: { armor: LMS, weapons: ['martial'] } },
  ranger: { start: { armor: LMS, weapons: ['simple', 'martial'], skills: 3 }, multiclass: { armor: LMS, weapons: ['martial'], skills: 1 } },
  rogue: {
    start: { armor: ['light'], weapons: ['simple', W.martialFinesseLight], skills: 4, tools: THIEVES_TOOLS },
    multiclass: { armor: ['light'], weapons: [], skills: 1, tools: THIEVES_TOOLS },
  },
  sorcerer: { start: { armor: [], weapons: ['simple'], skills: 2 }, multiclass: { armor: [], weapons: [] } },
  warlock: { start: { armor: ['light'], weapons: ['simple'], skills: 2 }, multiclass: { armor: ['light'], weapons: [] } },
  wizard: { start: { armor: [], weapons: ['simple'], skills: 2 }, multiclass: { armor: [], weapons: [] } },
};

function build(edition: Edition): ClassDef[] {
  return (Object.keys(BASE) as ClassKey[]).map((key) => {
    const extra = EXTRA_ASI[key] ?? [];
    const asi = [...(edition === '2014' ? ASI_2014 : ASI_2024), ...extra].sort((a, b) => a - b);
    return {
      ...BASE[key],
      edition,
      asiLevels: asi,
      ...(edition === '2024' ? { epicBoonLevel: 19 } : {}),
      subclassLevel: edition === '2014' ? SUBCLASS_2014[key] : 3,
      ...(edition === '2014' ? PROF_2014 : PROF_2024)[key],
    };
  });
}

export const CLASS_CATALOG: Record<Edition, ClassDef[]> = { '2014': build('2014'), '2024': build('2024') };

export const contentSource = (edition: Edition) => (edition === '2014' ? 'srd51' : 'srd52');

/** Определение класса персонажа из каталога (по ссылке на SRD), если класс оттуда. */
export function classDefFor(cl: CharacterClass): ClassDef | undefined {
  const ref = cl.entry.ref;
  if (!ref || ref.source === 'custom') return undefined;
  const edition: Edition = ref.source === 'srd51' ? '2014' : '2024';
  return CLASS_CATALOG[edition].find((d) => d.key === ref.id);
}
