import { CLASS_CATALOG, type ClassKey } from '../content/classes';
import type { Srd, SrdSpell } from '../content/srd';
import type { Ability, Edition, Localized } from '../model/schema';
import type { CreationDraft } from './creation';
import { SUBCLASS_EXPANDED } from '../content/subclassSpells';

/**
 * Заклинания, которые выбирают при создании персонажа (PHB 2014 и 2024, SRD 5.1/5.2):
 * класс — заговоры и известные/подготовленные заклинания по таблицам; волшебник — книга заклинаний;
 * раса — заговор высшего эльфа (2014); черта «Посвящённый в магию» (2024) — 2 заговора и заклинание 1-го круга.
 */

export interface SpellPick {
  key: string;
  source: 'class' | 'species' | 'feat';
  /** Откуда выбор: класс, черта расы, черта. */
  label: Localized;
  /** Заговоры (круг 0) или заклинания 1..maxLevel. */
  cantrips: boolean;
  maxLevel: number;
  choose: number;
  /** Списки классов, из которых выбирают. */
  lists: ClassKey[];
  from: string[];
  /** Волшебник: сколько из книги подготовлено (остальные — в книге). */
  prepared?: number;
  /** «Посвящённый в магию»: список выбирает игрок (Жрец, Друид, Волшебник). */
  listChoice?: { key: string; options: ClassKey[] };
  /** Только заклинания ровно этого круга (Таинственный арканум). */
  exactLevel?: number;
  /** Таинственный арканум колдуна: раз за длинный отдых без ячейки. */
  arcanum?: boolean;
}

/** Таинственный арканум колдуна (2014 и 2024): уровень колдуна → круг заклинания. */
export const ARCANUM_LEVELS: Record<number, number> = { 11: 6, 13: 7, 15: 8, 17: 9 };
export const ARCANUM_LABEL = { ru: 'Таинственный арканум', en: 'Mystic Arcanum' };

/** Группа выбора арканума заданного круга. */
export function arcanumPick(srd: Srd, key: string, circle: number, lang: 'ru' | 'en'): SpellPick {
  return {
    key, source: 'class', label: ARCANUM_LABEL, cantrips: false, maxLevel: circle, exactLevel: circle, arcanum: true, choose: 1, lists: ['warlock'],
    from: spellIds(srd, ['warlock'], false, circle, lang).filter((id) => srd.byId.spells.get(id)!.level === circle),
  };
}

type Table = Partial<Record<ClassKey, number[]>>;
/** По уровню класса 1..20 (индекс 0 — 1-й уровень). */
const steps = (pairs: [number, number][]): number[] =>
  Array.from({ length: 20 }, (_, i) => pairs.filter(([lvl]) => i + 1 >= lvl).at(-1)?.[1] ?? 0);

const CANTRIPS: Record<Edition, Table> = {
  '2014': {
    bard: steps([[1, 2], [4, 3], [10, 4]]),
    cleric: steps([[1, 3], [4, 4], [10, 5]]),
    druid: steps([[1, 2], [4, 3], [10, 4]]),
    sorcerer: steps([[1, 4], [4, 5], [10, 6]]),
    warlock: steps([[1, 2], [4, 3], [10, 4]]),
    wizard: steps([[1, 3], [4, 4], [10, 5]]),
  },
  '2024': {
    bard: steps([[1, 2], [4, 3], [10, 4]]),
    cleric: steps([[1, 3], [4, 4], [10, 5]]),
    druid: steps([[1, 2], [4, 3], [10, 4]]),
    sorcerer: steps([[1, 4], [4, 5], [10, 6]]),
    warlock: steps([[1, 2], [4, 3], [10, 4]]),
    wizard: steps([[1, 3], [4, 4], [10, 5]]),
  },
};

/** 2014: известные заклинания (барды, чародеи, колдуны, следопыты). */
const KNOWN_2014: Table = {
  bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22],
  sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
};

/** 2024: подготовленные заклинания по таблицам классов. */
const FULL_2024 = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22];
const HALF_2024 = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
const PREPARED_2024: Table = {
  bard: FULL_2024, cleric: FULL_2024, druid: FULL_2024,
  paladin: HALF_2024, ranger: HALF_2024,
  sorcerer: [2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  wizard: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25],
};

const FULL_MAX = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 9];
const PACT_MAX = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];

/** Наивысший круг заклинаний одиночного класса на уровне L. */
export function maxSpellLevel(cls: ClassKey, edition: Edition, L: number): number {
  const def = CLASS_CATALOG[edition].find((x) => x.key === cls);
  const prog = def?.spellcasting?.progression;
  const lvl = Math.max(1, Math.min(20, L));
  if (prog === 'full') return FULL_MAX[lvl - 1]!;
  if (prog === 'pact') return PACT_MAX[lvl - 1]!;
  if (prog === 'half') {
    // 2014: ячейки со 2-го уровня; 2024 — с 1-го. Круг = полный заклинатель на ceil(L/2).
    if (edition === '2014' && lvl < 2) return 0;
    return FULL_MAX[Math.ceil(lvl / 2) - 1]!;
  }
  return 0;
}

const mod = (score: number) => Math.floor((score - 10) / 2);

/** Сколько заклинаний (не заговоров) класс выбирает на уровне L; для волшебника — книга и подготовленные. */
export function classSpellCounts(cls: ClassKey, edition: Edition, L: number, scores: Record<Ability, number>):
  { cantrips: number; spells: number; prepared?: number } {
  const i = Math.max(1, Math.min(20, L)) - 1;
  const cantrips = CANTRIPS[edition][cls]?.[i] ?? 0;
  if (maxSpellLevel(cls, edition, L) === 0) return { cantrips, spells: 0 };
  if (cls === 'wizard') {
    const prepared = edition === '2024' ? PREPARED_2024.wizard![i]! : Math.max(1, mod(scores.int) + L);
    return { cantrips, spells: 6 + 2 * i, prepared };
  }
  if (edition === '2024') return { cantrips, spells: PREPARED_2024[cls]?.[i] ?? 0 };
  const known = KNOWN_2014[cls]?.[i];
  if (known !== undefined) return { cantrips, spells: known };
  if (cls === 'cleric' || cls === 'druid') return { cantrips, spells: Math.max(1, mod(scores.wis) + L) };
  if (cls === 'paladin') return { cantrips, spells: Math.max(1, mod(scores.cha) + Math.floor(L / 2)) };
  return { cantrips, spells: 0 };
}

const byLevelThenName = (srd: Srd, lang: 'ru' | 'en') => (a: string, b: string) => {
  const x = srd.byId.spells.get(a)!, y = srd.byId.spells.get(b)!;
  const n = (s: SrdSpell) => s.name[lang] ?? s.name.en ?? '';
  return x.level - y.level || n(x).localeCompare(n(y));
};

export function spellIds(srd: Srd, lists: ClassKey[], cantrips: boolean, maxLevel: number, lang: 'ru' | 'en'): string[] {
  return srd.spells
    .filter((s) => (cantrips ? s.level === 0 : s.level >= 1 && s.level <= maxLevel) && s.classes.some((c) => lists.includes(c)))
    .map((s) => s.id)
    .sort(byLevelThenName(srd, lang));
}

/** Добавить расширенный список подкласса (Исчадие 2014) — круги не выше maxLevel. */
export function withExpanded(srd: Srd, ids: string[], subclassId: string | undefined, maxLevel: number): string[] {
  const extra = (subclassId ? SUBCLASS_EXPANDED[subclassId] ?? [] : [])
    .filter((id) => { const s = srd.byId.spells.get(id); return s && s.level >= 1 && s.level <= maxLevel && !ids.includes(id); });
  if (!extra.length) return ids;
  return [...ids, ...extra].sort((a, b) => srd.byId.spells.get(a)!.level - srd.byId.spells.get(b)!.level);
}

const MAGIC_INITIATE_LISTS: ClassKey[] = ['cleric', 'druid', 'wizard'];

/** Все выборы заклинаний для черновика (пусто — шаг «Заклинания» не нужен). */
export function spellChoices(d: CreationDraft, srd: Srd | undefined, scores: Record<Ability, number>, lang: 'ru' | 'en' = 'ru'): SpellPick[] {
  if (!srd || srd.edition !== d.edition) return [];
  const out: SpellPick[] = [];

  // Класс
  if (d.cls?.kind === 'catalog') {
    const key = d.cls.key;
    const def = CLASS_CATALOG[d.edition].find((x) => x.key === key);
    if (def?.spellcasting) {
      const counts = classSpellCounts(key, d.edition, d.level, scores);
      const maxLevel = maxSpellLevel(key, d.edition, d.level);
      if (counts.cantrips > 0) {
        out.push({ key: 'class:cantrips', source: 'class', label: def.name, cantrips: true, maxLevel: 0, choose: counts.cantrips, lists: [key], from: spellIds(srd, [key], true, 0, lang) });
      }
      if (counts.spells > 0) {
        out.push({
          key: 'class:spells', source: 'class', label: def.name, cantrips: false, maxLevel, choose: counts.spells, lists: [key],
          from: withExpanded(srd, spellIds(srd, [key], false, maxLevel, lang), d.subclassId, maxLevel), ...(counts.prepared !== undefined ? { prepared: counts.prepared } : {}),
        });
      }
    }
  }

  // Колдун 11+: Таинственный арканум каждого положенного круга.
  if (d.cls?.kind === 'catalog' && d.cls.key === 'warlock') {
    for (const [lvl, circle] of Object.entries(ARCANUM_LEVELS)) {
      if (d.level >= Number(lvl)) out.push(arcanumPick(srd, `class:arcanum${circle}`, circle, lang));
    }
  }

  // Раса: 2014, высший эльф — заговор волшебника.
  const traitIds = d.speciesId ? srd.origins.species.find((s) => s.id === d.speciesId)?.traits ?? [] : [];
  const subTraits = d.subspeciesId ? srd.origins.subspecies.find((s) => s.id === d.subspeciesId)?.traits.map((t) => t.id) ?? [] : [];
  if ([...traitIds, ...subTraits].includes('high-elf-cantrip')) {
    const t = srd.origins.traits['high-elf-cantrip']!;
    out.push({ key: 'trait:high-elf-cantrip', source: 'species', label: t.name, cantrips: true, maxLevel: 0, choose: 1, lists: ['wizard'], from: spellIds(srd, ['wizard'], true, 0, lang) });
  }

  // Черта «Посвящённый в магию»: от предыстории (список задан) и/или от «Универсальности» человека.
  const mi = srd.origins.feats.find((f) => f.id === 'magic-initiate');
  if (mi) {
    const bg = d.backgroundId ? srd.origins.backgrounds.find((b) => b.id === d.backgroundId) : undefined;
    const instances: { key: string; fixed?: ClassKey }[] = [];
    if (bg?.feat === 'magic-initiate') {
      const fixed = MAGIC_INITIATE_LISTS.find((k) => k === bg.featNote?.toLowerCase());
      instances.push({ key: 'feat:bg', ...(fixed ? { fixed } : {}) });
    }
    if ((d.choices['trait:versatile'] ?? []).includes('magic-initiate')) instances.push({ key: 'feat:versatile' });
    for (const inst of instances) {
      const listKey = `${inst.key}:list`;
      const chosen = inst.fixed ?? (d.spells?.[listKey]?.[0] as ClassKey | undefined);
      const lists = chosen && MAGIC_INITIATE_LISTS.includes(chosen) ? [chosen] : [];
      const def = chosen ? CLASS_CATALOG[d.edition].find((x) => x.key === chosen) : undefined;
      const label: Localized = def
        ? { ru: `${mi.name.ru ?? mi.name.en} (${def.name.ru})`, en: `${mi.name.en} (${def.name.en})` }
        : mi.name;
      const listChoice = inst.fixed ? undefined : { key: listKey, options: MAGIC_INITIATE_LISTS };
      out.push({ key: `${inst.key}:cantrips`, source: 'feat', label, cantrips: true, maxLevel: 0, choose: 2, lists, from: lists.length ? spellIds(srd, lists, true, 0, lang) : [], ...(listChoice ? { listChoice } : {}) });
      out.push({ key: `${inst.key}:spells`, source: 'feat', label, cantrips: false, maxLevel: 1, choose: 1, lists, from: lists.length ? spellIds(srd, lists, false, 1, lang) : [] });
    }
  }
  return out;
}

/** Выбор заклинаний по группам: черновик создания или выбор при повышении уровня. */
export type PickedSpells = { spells?: Record<string, string[]> };

/** Выбранные в группе заклинания, только допустимые и не больше положенного. */
export function pickedSpells(d: PickedSpells, p: SpellPick): string[] {
  return (d.spells?.[p.key] ?? []).filter((id) => p.from.includes(id)).slice(0, p.choose);
}

/** Сколько ещё не выбрано (для подсказки «Не всё выбрано»). */
export function missingSpellPicks(d: PickedSpells, picks: SpellPick[]): SpellPick[] {
  return picks.filter((p) => (p.listChoice && !p.lists.length) || pickedSpells(d, p).length < Math.min(p.choose, p.from.length));
}

/**
 * Черты рас, которые дают заклинания без выбора (в данных SRD это только текст).
 * level — уровень персонажа, с которого; uses — сколько раз без ячейки (длинный отдых).
 */
export const FIXED_TRAIT_SPELLS: Record<string, { id: string; level?: number; uses?: string }[]> = {
  // 2014, тифлинг: Чудотворство; с 3-го — Адское возмездие, с 5-го — Тьма, по разу в день.
  'infernal-legacy': [{ id: 'thaumaturgy' }, { id: 'hellish-rebuke', level: 3 }, { id: 'darkness', level: 5 }],
  'high-elf-cantrip-versatility': [{ id: 'prestidigitation' }],
  'gnomish-lineage-rock-gnome': [{ id: 'prestidigitation' }],
  // 2024, лесной гном: Разговор с животными — БМ раз без ячейки.
  'gnomish-lineage-forest-gnome': [{ id: 'speak-with-animals', uses: 'PB' }],
  'otherworldly-presence': [{ id: 'thaumaturgy' }],
};
