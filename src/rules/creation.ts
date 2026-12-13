import { produce } from 'immer';
import { addStartEquipment, type StartEquipPicks } from './startEquipment';
import { CLASS_CATALOG, type ClassKey } from '../content/classes';
import { originRef, spellFromSrd, type OriginChoice, type Srd, type SrdSpecies, type SrdSubspecies, type SrdBackground } from '../content/srd';
import { createCharacter, newId } from '../model/factory';
import { ABILITIES, SKILLS, type Ability, type Character, type CharacterClass, type Edition, type Feature, type Localized, type Size, type Skill } from '../model/schema';
import { XP_THRESHOLDS } from './core';
import { deriveSheet } from './derive';
import { FIXED_TRAIT_SPELLS, missingSpellPicks, pickedSpells, spellChoices } from './creationSpells';
import { applyClassPicks, classChoiceOptions, type ClassChoiceOption, type ClassPicks } from './classChoices';
import { applyLevelUp } from './levelup';

/**
 * Мастер создания персонажа: черновик → готовый персонаж.
 * Всё, что есть в SRD, подставляется само; игрок выбирает только то, что выбирают по правилам.
 */

export type AbilityMethod = 'standard' | 'pointBuy';
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

export type ClassPick =
  | { kind: 'catalog'; key: ClassKey }
  | { kind: 'custom'; name: string; hitDie: CharacterClass['hitDie'] };

/** 2024: бонусы предыстории +2/+1 или +1/+1/+1 к трём её характеристикам. */
export type BackgroundBonus = { mode: 'twoOne'; plus2?: Ability; plus1?: Ability } | { mode: 'oneOneOne' };

export interface CreationDraft {
  edition: Edition;
  name: string;
  level: number;
  cls?: ClassPick;
  subclassId?: string;
  /** Боевой стиль и компетентность по уровню класса. */
  classPicks?: Record<number, ClassPicks>;
  /** id умений SRD, с которых сняли галочку. */
  skipFeatures: string[];
  speciesId?: string;
  subspeciesId?: string;
  /** Своя раса/вид, если не из SRD. */
  customSpecies?: string;
  size?: Size;
  backgroundId?: string;
  customBackground?: string;
  method: AbilityMethod;
  /** Значения до бонусов; null — в стандартном наборе ещё не назначено. */
  scores: Record<Ability, number | null>;
  bgBonus: BackgroundBonus;
  /** 2014, полуэльф: две характеристики +1. */
  speciesBonusPicks: Ability[];
  classSkills: Skill[];
  /** Прочие выборы: ключ из originChoices → выбранные id. */
  choices: Record<string, string[]>;
  /** Заклинания: ключ из spellChoices → id заклинаний SRD (и ':list' → выбранный список). */
  spells?: Record<string, string[]>;
  /** Стартовое снаряжение класса и предыстории; нет — не добавляется. */
  equipment?: StartEquipPicks;
}

export function newDraft(edition: Edition, method: AbilityMethod = 'standard'): CreationDraft {
  return {
    edition, name: '', level: 1, skipFeatures: [], method,
    scores: emptyScores(method),
    bgBonus: { mode: 'twoOne' }, speciesBonusPicks: [], classSkills: [], choices: {}, spells: {},
    equipment: {},
  };
}

export function emptyScores(method: AbilityMethod): Record<Ability, number | null> {
  return Object.fromEntries(ABILITIES.map((a) => [a, method === 'pointBuy' ? 8 : null])) as Record<Ability, number | null>;
}

// ——— Характеристики ———

export function pointBuySpent(scores: Record<Ability, number | null>): number {
  return ABILITIES.reduce((sum, a) => sum + (POINT_BUY_COST[scores[a] ?? 8] ?? 0), 0);
}

/** Можно ли поднять характеристику на 1 при покупке очков. */
export function canRaise(scores: Record<Ability, number | null>, a: Ability): boolean {
  const v = scores[a] ?? 8;
  if (v >= 15) return false;
  return pointBuySpent(scores) - POINT_BUY_COST[v]! + POINT_BUY_COST[v + 1]! <= POINT_BUY_BUDGET;
}

/** Значения стандартного набора, ещё не назначенные ни одной характеристике. */
export function unusedStandard(scores: Record<Ability, number | null>): number[] {
  const left: number[] = [...STANDARD_ARRAY];
  for (const a of ABILITIES) {
    const i = left.indexOf(scores[a] ?? -1);
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

export function abilitiesComplete(d: CreationDraft): boolean {
  if (d.method === 'standard') return ABILITIES.every((a) => d.scores[a] !== null) && unusedStandard(d.scores).length === 0;
  return pointBuySpent(d.scores) <= POINT_BUY_BUDGET;
}

// ——— Происхождение ———

export const speciesOf = (d: CreationDraft, srd?: Srd): SrdSpecies | undefined =>
  d.speciesId ? srd?.origins.species.find((s) => s.id === d.speciesId) : undefined;
export const subspeciesOf = (d: CreationDraft, srd?: Srd): SrdSubspecies | undefined =>
  d.subspeciesId ? srd?.origins.subspecies.find((s) => s.id === d.subspeciesId && s.parent === d.speciesId) : undefined;
export const backgroundOf = (d: CreationDraft, srd?: Srd): SrdBackground | undefined =>
  d.backgroundId ? srd?.origins.backgrounds.find((b) => b.id === d.backgroundId) : undefined;

/** Бонус характеристик на выбор: у подрасы (дополнительные источники) или у расы (полуэльф). */
export function speciesBonusChoice(d: CreationDraft, srd?: Srd): { choose: number; amount: number; from: Ability[] } | undefined {
  const bc = subspeciesOf(d, srd)?.bonusChoice ?? speciesOf(d, srd)?.bonusChoice;
  return bc as { choose: number; amount: number; from: Ability[] } | undefined;
}

/** Черты расы и подрасы, доступные на стартовом уровне. Тёмное зрение подрасы заменяет расовое. */
export function originTraitIds(d: CreationDraft, srd?: Srd): string[] {
  const sp = speciesOf(d, srd);
  if (!sp) return [];
  const sub = subspeciesOf(d, srd);
  const subIds = (sub?.traits ?? []).filter((t) => t.level <= d.level).map((t) => t.id);
  const subHasDarkvision = subIds.some((id) => id.startsWith('darkvision'));
  const base = sp.traits.filter((id) => !(subHasDarkvision && id.startsWith('darkvision')) && !subIds.includes(id));
  return [...base, ...subIds].filter((id) => srd?.origins.traits[id]);
}

export interface ChoiceSlot extends OriginChoice {
  key: string;
  /** Откуда выбор: название черты, предыстории или «языки». */
  label: Localized;
  from: string[];
}

/** Что игрок выбирает на шагах «Происхождение» и «Навыки» (кроме навыков класса). */
export function originChoices(d: CreationDraft, srd?: Srd): ChoiceSlot[] {
  if (!srd) return [];
  const o = srd.origins;
  const out: ChoiceSlot[] = [];
  const allLangs = Object.keys(o.languages);
  const sp = speciesOf(d, srd);
  for (const id of originTraitIds(d, srd)) {
    const t = o.traits[id]!;
    if (!t.choice) continue;
    const from = t.choice.from ?? (t.choice.kind === 'skill' ? [...SKILLS] : t.choice.kind === 'language' ? allLangs : t.choice.kind === 'feat' ? o.feats.filter((f) => f.type === 'origin').map((f) => f.id) : []);
    out.push({ ...t.choice, key: `trait:${id}`, label: t.name, from });
  }
  const langLabel: Localized = { ru: 'Языки', en: 'Languages' };
  if (d.edition === '2024') {
    // 2024: Общий + два языка на выбор (PHB 2024, гл. 2).
    out.push({ kind: 'language', choose: 2, key: 'lang:origin', label: langLabel, from: allLangs.filter((l) => l !== 'common' && !['druidic', 'thieves-cant'].includes(l)) });
  } else if (sp?.languageChoice) {
    out.push({ kind: 'language', choose: sp.languageChoice, key: 'lang:species', label: sp.name, from: allLangs.filter((l) => !sp.languages.includes(l)) });
  }
  const bg = backgroundOf(d, srd);
  if (bg?.languageChoice) out.push({ kind: 'language', choose: bg.languageChoice, key: 'lang:background', label: bg.name, from: allLangs.filter((l) => !sp?.languages.includes(l)) });
  if (bg?.toolChoice) out.push({ ...bg.toolChoice, key: 'tool:background', label: bg.name, from: bg.toolChoice.from ?? [] });
  if (bg?.skillChoice) out.push({ ...bg.skillChoice, key: 'skill:background', label: bg.name, from: bg.skillChoice.from ?? [...SKILLS] });
  return out;
}

/** Навыки, которые дают раса и предыстория без выбора. */
export function fixedSkills(d: CreationDraft, srd?: Srd): Skill[] {
  const out = new Set<Skill>();
  for (const s of backgroundOf(d, srd)?.skills ?? []) out.add(s as Skill);
  for (const id of originTraitIds(d, srd)) for (const s of srd?.origins.traits[id]?.skills ?? []) out.add(s as Skill);
  return [...out];
}

/** Навыки класса на выбор: сколько и из каких (без уже полученных от происхождения). */
export function classSkillOptions(d: CreationDraft, srd?: Srd): { choose: number; from: Skill[] } | undefined {
  if (d.cls?.kind !== 'catalog') return undefined;
  const cs = srd?.origins.classSkills[d.cls.key];
  return cs ? { choose: cs.choose, from: cs.from as Skill[] } : undefined;
}

export interface AbilityBonus { ability: Ability; value: number; source: 'species' | 'background' }

/** Бонусы характеристик: 2014 — от расы (и подрасы), 2024 — от предыстории. */
export function originBonuses(d: CreationDraft, srd?: Srd): AbilityBonus[] {
  const out: AbilityBonus[] = [];
  if (d.edition === '2014') {
    const sp = speciesOf(d, srd);
    for (const src of [sp?.bonuses, subspeciesOf(d, srd)?.bonuses]) {
      for (const [a, v] of Object.entries(src ?? {}) as [Ability, number][]) out.push({ ability: a, value: v, source: 'species' });
    }
    const bc = speciesBonusChoice(d, srd);
    if (bc) {
      for (const a of d.speciesBonusPicks.slice(0, bc.choose)) {
        if (bc.from.includes(a)) out.push({ ability: a, value: bc.amount, source: 'species' });
      }
    }
    return out;
  }
  if (!d.backgroundId && !d.customBackground?.trim()) return out;
  const allowed = backgroundAbilities(d, srd);
  if (d.bgBonus.mode === 'oneOneOne') {
    for (const a of allowed.slice(0, 3)) out.push({ ability: a, value: 1, source: 'background' });
  } else {
    const { plus2, plus1 } = d.bgBonus;
    if (plus2 && allowed.includes(plus2)) out.push({ ability: plus2, value: 2, source: 'background' });
    if (plus1 && plus1 !== plus2 && allowed.includes(plus1)) out.push({ ability: plus1, value: 1, source: 'background' });
  }
  return out;
}

/** Характеристики, к которым предыстория 2024 даёт бонусы (своя предыстория — любые). */
export function backgroundAbilities(d: CreationDraft, srd?: Srd): Ability[] {
  return (backgroundOf(d, srd)?.abilities as Ability[] | undefined) ?? [...ABILITIES];
}

export function finalScores(d: CreationDraft, srd?: Srd): Record<Ability, number> {
  const s = Object.fromEntries(ABILITIES.map((a) => [a, d.scores[a] ?? 10])) as Record<Ability, number>;
  for (const b of originBonuses(d, srd)) s[b.ability] += b.value;
  return s;
}

// ——— Итог ———

const pick = (l: Localized | undefined, lang: 'ru' | 'en') => l?.[lang] ?? l?.en ?? l?.ru ?? '';

/** Название расы для листа: «Холмовой дварф», «Эльф (дроу)», «Драконорождённый». */
export function speciesName(sp: SrdSpecies, sub: SrdSubspecies | undefined): Localized {
  if (!sub) return { ...sp.name };
  if (sub.text) return { ...sub.name }; // подраса 2014 — полное название
  const tail = (s?: string) => s?.includes(':') ? s.split(':').slice(1).join(':').trim() : undefined;
  const en = tail(sub.name.en), ru = tail(sub.name.ru);
  if (!en) return { ...sp.name };
  return { en: `${sp.name.en} (${en})`, ...(sp.name.ru ? { ru: `${sp.name.ru} (${ru ?? en})` } : {}) };
}

/** Собрать персонажа из черновика. Без справочника — только то, что ввёл игрок. */
/** Пометка черты предыстории («Wizard») по-русски: название класса из каталога. */
export function featNoteRu(note: string): string {
  const def = Object.values(CLASS_CATALOG).flat().find((d) => d.name.en?.toLowerCase() === note.toLowerCase());
  return def?.name.ru ?? note;
}

export function buildCharacter(d: CreationDraft, srd: Srd | undefined, lang: 'ru' | 'en'): Character {
  const sameEdition = srd && srd.edition === d.edition ? srd : undefined;
  const o = sameEdition?.origins;
  const base = Object.fromEntries(ABILITIES.map((a) => [a, { base: d.scores[a] ?? 10 }])) as Record<Ability, { base: number }>;
  let c = createCharacter(d.edition, d.name.trim(), { abilities: base });
  const sp = speciesOf(d, sameEdition);
  const sub = subspeciesOf(d, sameEdition);
  const bg = backgroundOf(d, sameEdition);
  const traitIds = originTraitIds(d, sameEdition);
  const ref = (id: string) => ({ source: sameEdition!.source, id });

  c = produce(c, (x) => {
    // Происхождение
    if (sp && sameEdition) {
      x.info.species = { ref: ref(sp.id), edition: d.edition, name: speciesName(sp, sub) };
      if (sub) x.info.subspecies = { ref: ref(sub.id), edition: d.edition, name: { ...sub.name } };
      x.info.size = d.size && sp.sizes.includes(d.size) ? d.size : (sp.sizes.includes('medium') ? 'medium' : sp.sizes[0] as Size);
      x.movement.walk = Math.max(sp.speed, ...traitIds.map((id) => o!.traits[id]?.speed ?? 0));
    } else if (d.customSpecies?.trim()) {
      x.info.species = { edition: d.edition, name: { [lang]: d.customSpecies.trim() } };
      if (d.size) x.info.size = d.size;
    }
    if (bg && sameEdition) x.info.background = { ref: ref(bg.id), edition: d.edition, name: { ...bg.name } };
    else if (d.customBackground?.trim()) x.info.background = { edition: d.edition, name: { [lang]: d.customBackground.trim() } };

    // Бонусы характеристик — модификаторами с подписью, чтобы было видно источник.
    for (const b of originBonuses(d, sameEdition)) {
      const src = b.source === 'species' ? pick(x.info.species?.name, lang) : pick(x.info.background?.name, lang);
      const label = `${b.source === 'species' ? (lang === 'ru' ? (d.edition === '2014' ? 'Раса' : 'Вид') : (d.edition === '2014' ? 'Race' : 'Species')) : (lang === 'ru' ? 'Предыстория' : 'Background')}${src ? `: ${src}` : ''}`;
      x.modifiers.push({ id: newId(), target: `ability.${b.ability}`, kind: 'add', value: b.value, label });
    }
  });

  // Класс: повышаем уровень за уровнем тем же кодом, что и мастер уровня (средние хиты).
  if (d.cls) {
    const target = d.cls.kind === 'catalog'
      ? { kind: 'catalog' as const, edition: d.edition, key: d.cls.key }
      : { kind: 'custom' as const, edition: d.edition, name: { [lang]: d.cls.name.trim() || (lang === 'ru' ? 'Класс' : 'Class') }, hitDie: d.cls.hitDie };
    for (let lvl = 1; lvl <= Math.min(20, Math.max(1, d.level)); lvl++) {
      const first = c.classes[0];
      c = applyLevelUp(c, {
        target: first ? { kind: 'existing', classId: first.id } : target,
        hp: { mode: 'average' },
        ...(d.subclassId ? { subclassId: d.subclassId } : {}),
        skipFeatures: d.skipFeatures,
        addProficiencies: lvl === 1,
        // Боевой стиль — на своём уровне; компетентность — ниже, когда навыки уже отмечены.
        ...(d.classPicks?.[lvl]?.style ? { classPicks: { style: d.classPicks[lvl]!.style } } : {}),
      }, lang, sameEdition);
    }
  }

  return produce(c, (x) => {
    // Навыки
    const chosen = (key: string) => d.choices[key] ?? [];
    const skills = new Set<Skill>([...fixedSkills(d, sameEdition), ...d.classSkills]);
    for (const slot of originChoices(d, sameEdition)) if (slot.kind === 'skill') chosen(slot.key).forEach((s) => skills.add(s as Skill));
    for (const s of skills) if ((SKILLS as readonly string[]).includes(s)) x.proficiencies.skills[s] = 1;

    // Компетентность класса (плут 1/6, бард, следопыт и волшебник 2024…) — из навыков с владением.
    const cl0 = x.classes[0];
    if (cl0 && d.cls?.kind === 'catalog') {
      for (let lvl = 1; lvl <= Math.min(20, d.level); lvl++) {
        const ex = d.classPicks?.[lvl]?.expertise;
        if (!ex?.length) continue;
        const opts = classChoiceOptions(x as Character, sameEdition, d.edition, d.cls.key, lvl, d.subclassId).filter((o) => o.kind === 'expertise');
        applyClassPicks(x as Character, opts, { expertise: ex }, sameEdition, d.edition, cl0.id, lvl, lang);
      }
    }

    if (!o || !sameEdition) return;
    const profName = (id: string) => pick(o.profNames[id], lang) || id;
    const langName = (id: string) => pick(o.languages[id], lang) || id;

    // Языки
    const langs = new Set<string>();
    if (d.edition === '2024') langs.add('common');
    sp?.languages.forEach((l) => langs.add(l));
    bg?.languages?.forEach((l) => langs.add(l));
    for (const slot of originChoices(d, sameEdition)) if (slot.kind === 'language') chosen(slot.key).forEach((l) => langs.add(l));
    x.proficiencies.languages = [...new Set([...x.proficiencies.languages, ...[...langs].map(langName)])];

    // Инструменты и оружие
    const tools = new Set<string>(bg?.tools ?? []);
    for (const id of traitIds) o.traits[id]?.tools?.forEach((t) => tools.add(t));
    for (const slot of originChoices(d, sameEdition)) if (slot.kind === 'tool') chosen(slot.key).forEach((t) => tools.add(t));
    for (const t of tools) if (!x.proficiencies.tools.some((e) => e.name === profName(t))) x.proficiencies.tools.push({ name: profName(t), level: 1 });
    const weapons = new Set(x.proficiencies.weapons);
    for (const id of traitIds) o.traits[id]?.weapons?.forEach((w) => weapons.add(profName(w)));
    x.proficiencies.weapons = [...weapons];

    // Черты расы → умения; заклинания рас 2024 → заклинания.
    const feature = (id: string, name: Localized, origin: Feature['origin']): Feature =>
      ({ id: newId(), entry: { ref: ref(id), edition: d.edition, name: { ...name } }, origin, ...(origin === 'feat' ? { level: 1 } : {}) });
    for (const id of traitIds) {
      const t = o.traits[id]!;
      const speciesLabel = pick(x.info.species?.name, lang) || undefined;
      // Заклинания рас: заговоры — как обычно; с 1-го круга — раз в день без ячейки.
      const addSpell = (sid: string, uses?: string) => {
        const s = sameEdition.byId.spells.get(sid);
        if (!s || x.spells.some((e) => e.entry.ref?.id === sid)) return;
        const free = uses ?? (s.level > 0 ? '1' : undefined);
        x.spells.push({
          ...spellFromSrd(sameEdition, s), prepared: true, alwaysPrepared: true,
          ...(free ? { freeUses: { max: free, used: 0, recharge: 'long' as const, ...(speciesLabel ? { from: speciesLabel } : {}) } } : {}),
        });
      };
      if (t.spell) {
        addSpell(t.spell);
        continue;
      }
      x.features.push(feature(originRef.trait(id), t.name, 'species'));
      // Заклинания, которые черта даёт без выбора (Адское наследие, Высший эльф 2024, лесной гном…).
      for (const f of FIXED_TRAIT_SPELLS[id] ?? []) if ((f.level ?? 1) <= d.level) addSpell(f.id, f.uses);
    }
    // Предыстория: умение (2014) или черта происхождения (2024).
    if (bg?.feature) x.features.push(feature(originRef.background(bg.id), bg.feature.name, 'background'));
    const featIds = [bg?.feat, ...chosen('trait:versatile')].filter((f): f is string => Boolean(f));
    for (const fid of featIds) {
      const f = o.feats.find((e) => e.id === fid);
      if (!f) continue;
      const note = fid === bg?.feat && bg.featNote ? bg.featNote : undefined;
      const noteRu = note ? featNoteRu(note) : undefined;
      const name: Localized = note ? { en: `${f.name.en} (${note})`, ...(f.name.ru ? { ru: `${f.name.ru} (${noteRu})` } : {}) } : f.name;
      x.features.push(feature(originRef.feat(fid), name, 'feat'));
    }

    // Заклинания, выбранные на шаге «Заклинания».
    const classId = x.classes[0]?.id;
    for (const p of spellChoices(d, sameEdition, finalScores(d, sameEdition), lang)) {
      pickedSpells(d, p).forEach((sid, n) => {
        const s = sameEdition.byId.spells.get(sid);
        if (!s || x.spells.some((e) => e.entry.ref?.id === sid)) return;
        const e = spellFromSrd(sameEdition, s, p.source === 'class' ? classId : undefined);
        if (p.arcanum) {
          // Таинственный арканум: всегда готов, раз за длинный отдых без ячейки.
          e.prepared = true;
          e.alwaysPrepared = true;
          e.freeUses = { max: '1', used: 0, recharge: 'long', from: pick(p.label, lang) };
        } else if (p.cantrips) e.prepared = true;
        // Волшебник: в книге больше, чем подготовлено, — подготовлены первые выбранные.
        else if (p.source === 'class') e.prepared = p.prepared === undefined || n < p.prepared;
        // Заклинание черты всегда подготовлено и раз в день творится без ячейки («Посвящённый в магию»).
        else {
          e.prepared = true;
          e.alwaysPrepared = true;
          e.freeUses = { max: '1', used: 0, recharge: 'long', from: pick(p.label, lang) };
        }
        x.spells.push(e);
      });
    }

    // Стартовое снаряжение класса и предыстории.
    if (d.equipment) addStartEquipment(x as Character, sameEdition, d.equipment, d.cls?.kind === 'catalog' ? d.cls.key : undefined, d.backgroundId, lang);

    // Опыт — порог стартового уровня, чтобы счётчик опыта не предлагал «повысить» сразу.
    if (d.level > 1) x.info.xp = XP_THRESHOLDS[d.level - 1] ?? 0;

    // Хиты — полные (бонус Телосложения от происхождения уже учтён).
    x.hp.current = deriveSheet(x as Character).hp.max.value;
  });
}

/** Шаги мастера, на которых ещё что-то не выбрано (для подсказки, не для запрета). */
export function missingChoices(d: CreationDraft, srd?: Srd): { classSkills: number; choices: string[]; spells: string[] } {
  const cs = classSkillOptions(d, srd);
  const classSkills = cs ? Math.max(0, cs.choose - d.classSkills.length) : 0;
  const choices = originChoices(d, srd).filter((s) => (d.choices[s.key]?.length ?? 0) < s.choose).map((s) => s.key);
  const spells = missingSpellPicks(d, spellChoices(d, srd, finalScores(d, srd))).map((p) => p.key);
  return { classSkills, choices, spells };
}

export const catalogFor = (edition: Edition) => CLASS_CATALOG[edition];

/**
 * Выборы класса при создании (боевой стиль, компетентность) по уровням класса до стартового.
 * Варианты считаются по персонажу без этих выборов: навыки уже отмечены, стили ещё не взяты.
 */
export function creationClassChoices(d: CreationDraft, srd: Srd | undefined, lang: 'ru' | 'en' = 'ru'): { level: number; options: ClassChoiceOption[] }[] {
  if (d.cls?.kind !== 'catalog' || !srd || srd.edition !== d.edition) return [];
  const base = buildCharacter({ ...d, classPicks: {} }, srd, lang);
  const out: { level: number; options: ClassChoiceOption[] }[] = [];
  for (let lvl = 1; lvl <= Math.min(20, d.level); lvl++) {
    const options = classChoiceOptions(base, srd, d.edition, d.cls.key, lvl, d.subclassId);
    if (options.length) out.push({ level: lvl, options });
  }
  return out;
}
