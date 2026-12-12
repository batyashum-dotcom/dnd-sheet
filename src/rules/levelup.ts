import { syncClassResources } from '../content/classResources';
import { produce } from 'immer';
import { CLASS_CATALOG, classDefFor, contentSource, type ClassDef, type ClassKey } from '../content/classes';
import { classFeaturesAt, featureFromSrd, spellFromSrd, subclassFeaturesUpTo, type Srd, type SrdFeat, type SrdFeature, type SrdSpell } from '../content/srd';
import { subclassSpellIds } from '../content/subclassSpells';
import { newId } from '../model/factory';
import type { Ability, Character, CharacterClass, Edition, Localized } from '../model/schema';
import { ABILITY_ABBR, proficiencyBonus, totalLevel } from './core';
import { deriveSheet } from './derive';
import { averageHitDie } from './hp';
import { spellSlots } from './spellcasting';
import { missingSpeciesSpells, speciesSpellEntry, type SpeciesSpell } from './speciesSpells';
import { pickedSpells, type SpellPick } from './creationSpells';
import { applyClassPicks, classChoiceOptions, featOptions, type ClassChoiceOption, type ClassPicks } from './classChoices';
import { classSpellsOf, levelUpSpellPicks, levelUpSwaps, type SpellSwapOption, type SwapKind } from './levelUpSpells';

/** Мастер повышения уровня (§4.7.1): чистые функции предпросмотра и применения. */

export type LevelUpTarget =
  | { kind: 'existing'; classId: string }
  | { kind: 'catalog'; edition: Edition; key: ClassKey }
  | { kind: 'custom'; edition: Edition; name: Localized; hitDie: CharacterClass['hitDie'] };

export type AsiChoice =
  | { mode: 'plus2'; ability: Ability }
  | { mode: 'plus1x2'; abilities: [Ability, Ability] }
  | { mode: 'feat'; name: string; featId?: string };

export interface LevelUpChoice {
  target: LevelUpTarget;
  /** Среднее или результат физического броска кости хитов. */
  hp: { mode: 'average' } | { mode: 'roll'; value: number };
  asi?: AsiChoice;
  subclass?: string;
  /** Подкласс из справочника SRD (id); имеет приоритет над названием subclass. */
  subclassId?: string;
  /** id умений SRD, которые игрок снял галочкой (§4.7.1: ничего без подтверждения). */
  skipFeatures?: string[];
  /** Добавить владения нового класса (стартовые или мультикласса). */
  addProficiencies: boolean;
  /** Выбранные новые заклинания класса: ключ группы ('lvl:cantrips', 'lvl:spells') → id SRD. */
  spells?: Record<string, string[]>;
  /** Боевой стиль и компетентность, если положены на этом уровне. */
  classPicks?: ClassPicks;
  /** 2024, 19-й уровень: эпический дар из SRD. */
  epicBoonId?: string;
  /** Замена: какое заклинание из листа убрать (id записи) и какое из SRD взять. */
  swaps?: Partial<Record<SwapKind, { remove?: string; add?: string }>>;
}

export interface LevelUpPreview {
  /** Класс после повышения (для нового — ещё без id в персонаже). */
  className: Localized;
  def?: ClassDef;
  newClassLevel: number;
  isFirstClass: boolean;
  isNewClass: boolean;
  total: { before: number; after: number };
  pb: { before: number; after: number };
  hp: { gain: number; maxBefore: number; maxAfter: number; dieMax: number };
  slots: { before: number[]; after: number[]; pactBefore: [number, number]; pactAfter: [number, number] };
  /** Впервые доступен этот уровень заклинаний (обычные ячейки или договор). */
  newSpellLevel?: number;
  asi: boolean;
  epicBoon: boolean;
  /** На этом уровне выбирается подкласс, а он ещё не задан. */
  subclassDue: boolean;
  /** Характеристики ниже 13 для мультикласса: «новый класс» и «текущие классы». */
  multiclassIssues: { className: Localized; abilities: Ability[] }[];
  /** Повышение характеристики выше 20 (правило: максимум 20). */
  asiOver20: Ability[];
  /** Какие владения добавятся (если addProficiencies). */
  gains?: ClassDef['start'];
  saves?: Ability[];
  over20: boolean;
  /** Умения класса/подкласса из SRD, которые добавятся (пусто без справочника). */
  features: SrdFeature[];
  /** Заклинания расы, положенные на новом уровне персонажа (Адское наследие, линии эльфов…). */
  speciesSpells: SpeciesSpell[];
  /** Новые заговоры и заклинания класса на выбор. */
  spellPicks: SpellPick[];
  /** Заклинания подкласса, которые станут всегда подготовленными (домен Жизни, клятва Преданности…). */
  subclassSpells: SrdSpell[];
  /** Что можно заменить на этом уровне (известное заклинание, заговор 2024). */
  swaps: SpellSwapOption[];
  /** Боевой стиль, компетентность. */
  classChoices: ClassChoiceOption[];
  /** Черты SRD вместо увеличения характеристик. */
  feats: SrdFeat[];
  /** Эпические дары SRD (2024, 19-й уровень). */
  boons: SrdFeat[];
}

const pick = (l: Localized, lang: 'ru' | 'en') => l[lang] ?? l.en ?? l.ru ?? '';

/** Не выполненные требования мультикласса для класса: пустой список — всё в порядке. */
export function unmetMulticlassReq(def: ClassDef, scores: Record<Ability, number>): Ability[] {
  const options = def.multiclassReq.map((opt) => opt.filter((a) => scores[a] < 13));
  return options.find((o) => o.length === 0) ?? options[0] ?? [];
}

function buildNewClass(target: Exclude<LevelUpTarget, { kind: 'existing' }>): { cl: CharacterClass; def?: ClassDef } {
  if (target.kind === 'custom') {
    return { cl: { id: newId(), entry: { edition: target.edition, name: target.name }, level: 0, hitDie: target.hitDie, hpRolls: [] } };
  }
  const def = CLASS_CATALOG[target.edition].find((d) => d.key === target.key)!;
  return {
    def,
    cl: {
      id: newId(),
      entry: { edition: target.edition, name: def.name, ref: { source: contentSource(target.edition), id: def.key } },
      level: 0,
      hitDie: def.hitDie,
      hpRolls: [],
      ...(def.spellcasting ? { spellcasting: { ...def.spellcasting } } : {}),
      ...(def.unarmoredDefense ? { unarmoredDefense: def.unarmoredDefense } : {}),
    },
  };
}

/** Персонаж после повышения — без ASI/подкласса/владений: для расчёта предпросмотра. */
function bumpLevel(c: Character, choice: LevelUpChoice): { next: Character; cl: CharacterClass; def?: ClassDef; isNew: boolean } {
  let cl: CharacterClass;
  let def: ClassDef | undefined;
  let isNew = false;
  if (choice.target.kind === 'existing') {
    const found = c.classes.find((x) => x.id === (choice.target as { classId: string }).classId);
    if (!found) throw new Error('Класс не найден');
    cl = found;
    def = classDefFor(found);
  } else {
    ({ cl, def } = buildNewClass(choice.target));
    isNew = true;
  }
  const isFirstClass = c.classes.length === 0;
  const L = cl.level; // текущий уровень класса (0 для нового)
  // Индексы hpRolls = уровни класса − 1. Обрезаем «хвост» (если уровень уменьшали вручную)
  // и дополняем средним, чтобы в массиве не было дыр.
  let rolls = cl.hpRolls.slice(0, L);
  const takesMax = isFirstClass && L === 0;
  if (choice.hp.mode === 'roll' && !takesMax) {
    // 1-й уровень стартового класса — всегда максимум кости, остальные пропуски — среднее.
    const isStarting = !isNew && c.classes[0]?.id === cl.id;
    while (rolls.length < L) rolls = [...rolls, isStarting && rolls.length === 0 ? cl.hitDie : averageHitDie(cl.hitDie)];
    rolls = [...rolls, Math.max(1, Math.min(cl.hitDie, Math.round(choice.hp.value)))];
  }
  const updated: CharacterClass = { ...cl, level: L + 1, hpRolls: rolls };
  const classes = isNew ? [...c.classes, updated] : c.classes.map((x) => (x.id === cl.id ? updated : x));
  return { next: { ...c, classes }, cl: updated, def, isNew };
}

/** Справочник для заклинаний расы: тот, что подходит к редакции расы персонажа. */
const speciesSrdFor = (c: Character, ...srds: (Srd | undefined)[]) =>
  srds.find((x) => x && c.info.species?.ref && x.source === c.info.species.ref.source);

export function previewLevelUp(c: Character, choice: LevelUpChoice, srd?: Srd, speciesSrd?: Srd, lang: 'ru' | 'en' = 'ru'): LevelUpPreview {
  const before = deriveSheet(c);
  const { next, cl, def, isNew } = bumpLevel(c, choice);
  const after = deriveSheet(next);
  const isFirstClass = c.classes.length === 0;
  const scores = Object.fromEntries(
    (Object.keys(before.abilities) as Ability[]).map((a) => [a, before.abilities[a].value]),
  ) as Record<Ability, number>;

  // Мультикласс: требования и нового класса, и всех текущих (PHB 2014 и 2024).
  const multiclassIssues: LevelUpPreview['multiclassIssues'] = [];
  if (isNew && !isFirstClass) {
    const reqs: { name: Localized; def: ClassDef }[] = [];
    if (def) reqs.push({ name: def.name, def });
    for (const x of c.classes) {
      const d = classDefFor(x);
      if (d) reqs.push({ name: x.entry.name, def: d });
    }
    for (const r of reqs) {
      const unmet = unmetMulticlassReq(r.def, scores);
      if (unmet.length) multiclassIssues.push({ className: r.name, abilities: unmet });
    }
  }

  const slotsBefore = spellSlots(c);
  const slotsAfter = spellSlots(next);
  const maxLevel = (s: number[]) => s.length;
  let newSpellLevel: number | undefined;
  if (maxLevel(slotsAfter.slots) > maxLevel(slotsBefore.slots)) newSpellLevel = maxLevel(slotsAfter.slots);
  if (slotsAfter.pact.level > slotsBefore.pact.level) newSpellLevel = Math.max(newSpellLevel ?? 0, slotsAfter.pact.level);

  const lvl = cl.level;
  const asi = Boolean(def?.asiLevels.includes(lvl));
  const asiOver20: Ability[] = [];
  if (asi && choice.asi) {
    const inc: Partial<Record<Ability, number>> =
      choice.asi.mode === 'plus2' ? { [choice.asi.ability]: 2 }
      : choice.asi.mode === 'plus1x2'
        ? choice.asi.abilities[0] === choice.asi.abilities[1]
          ? { [choice.asi.abilities[0]]: 2 }
          : { [choice.asi.abilities[0]]: 1, [choice.asi.abilities[1]]: 1 }
        : {};
    for (const [a, n] of Object.entries(inc) as [Ability, number][]) if (scores[a] + n > 20) asiOver20.push(a);
  }

  const subclassDue = Boolean(def && lvl >= def.subclassLevel && !cl.subclass);
  // Подкласс из справочника: уже выбранный или выбираемый на этом уровне.
  const subId = cl.subclass?.ref?.source === srd?.source ? cl.subclass?.ref?.id : subclassDue ? choice.subclassId : undefined;
  const features: SrdFeature[] = [];
  if (srd && def && srd.edition === cl.entry.edition) {
    const have = new Set(c.features.map((f) => f.entry.ref?.id).filter(Boolean));
    const existingSub = cl.subclass?.ref?.id;
    features.push(...classFeaturesAt(srd, def.key, lvl, existingSub));
    if (!existingSub && subclassDue && choice.subclassId) features.push(...subclassFeaturesUpTo(srd, choice.subclassId, lvl));
    for (let i = features.length - 1; i >= 0; i--) if (have.has(features[i]!.id)) features.splice(i, 1);
  }

  return {
    className: cl.entry.name,
    def,
    newClassLevel: lvl,
    isFirstClass,
    isNewClass: isNew,
    total: { before: totalLevel(c), after: totalLevel(next) },
    pb: { before: proficiencyBonus(Math.max(1, totalLevel(c))), after: proficiencyBonus(totalLevel(next)) },
    hp: {
      gain: after.hp.max.value - before.hp.max.value,
      maxBefore: before.hp.max.value,
      maxAfter: after.hp.max.value,
      dieMax: cl.hitDie,
    },
    slots: {
      before: slotsBefore.slots,
      after: slotsAfter.slots,
      pactBefore: [slotsBefore.pact.count, slotsBefore.pact.level],
      pactAfter: [slotsAfter.pact.count, slotsAfter.pact.level],
    },
    newSpellLevel,
    asi,
    epicBoon: def?.epicBoonLevel === lvl,
    subclassDue,
    multiclassIssues,
    asiOver20,
    gains: def && isNew ? (isFirstClass ? def.start : def.multiclass) : undefined,
    saves: def && isNew && isFirstClass ? [...def.saves] : undefined,
    over20: totalLevel(next) > 20,
    features,
    speciesSpells: (() => {
      const ssrd = speciesSrdFor(c, speciesSrd, srd);
      return ssrd ? missingSpeciesSpells(c, ssrd, totalLevel(next)) : [];
    })(),
    spellPicks: levelUpSpellPicks(c, cl, def?.key, cl.entry.edition, lvl, scores, srd, lang, subId),
    swaps: isNew ? [] : levelUpSwaps(c, cl, def?.key, cl.entry.edition, lvl, srd, lang, subId),
    classChoices: classChoiceOptions(c, srd, cl.entry.edition, def?.key, lvl, subId),
    feats: asi ? featOptions(srd, cl.entry.edition, def?.key, false, c) : [],
    boons: def?.epicBoonLevel === lvl ? featOptions(srd, cl.entry.edition, def?.key, true, c) : [],
    subclassSpells: (() => {
      if (!srd || srd.edition !== cl.entry.edition || !subId) return [];
      // Уже всегда подготовленные не показываем; выбранные раньше как обычные — станут «всегда».
      const always = new Set(c.spells.filter((x) => x.alwaysPrepared).map((x) => x.entry.ref?.id));
      return subclassSpellIds(subId, lvl).filter((id) => !always.has(id)).map((id) => srd.byId.spells.get(id)).filter((x): x is SrdSpell => Boolean(x));
    })(),
  };
}

/**
 * Применить повышение. Возвращает нового персонажа; снимок перед этим делает вызывающий.
 * Текущие хиты растут на прирост максимума (персонаж не «теряет» хиты от повышения).
 */
export function applyLevelUp(c: Character, choice: LevelUpChoice, lang: 'ru' | 'en', srd?: Srd, speciesSrd?: Srd): Character {
  const p = previewLevelUp(c, choice, srd, speciesSrd, lang);
  const { next, cl } = bumpLevel(c, choice);
  const className = pick(cl.entry.name, lang);
  const levelTag = `${className} ${cl.level}`;

  return produce(next, (d) => {
    // Хиты: первый уровень персонажа — сразу полные, дальше прибавляем прирост.
    d.hp.current = p.isFirstClass ? p.hp.maxAfter : Math.max(0, d.hp.current + p.hp.gain);

    const dcl = d.classes.find((x) => x.id === cl.id)!;
    const srdSub = choice.subclassId ? srd?.subclasses.find((s) => s.id === choice.subclassId) : undefined;
    if (p.subclassDue && srd && srdSub) {
      dcl.subclass = { ref: { source: srd.source, id: srdSub.id }, edition: srd.edition, name: { ...srdSub.name } };
    } else if (choice.subclass?.trim() && p.subclassDue) {
      dcl.subclass = { edition: dcl.entry.edition, name: { [lang]: choice.subclass.trim() } };
    }
    const skip = new Set(choice.skipFeatures ?? []);
    if (srd) for (const f of p.features) if (!skip.has(f.id)) d.features.push(featureFromSrd(srd, f, dcl.id));

    if (p.asi && choice.asi) {
      const charLevel = d.classes.reduce((s, x) => s + x.level, 0);
      const title = lang === 'ru' ? 'Увеличение характеристик' : 'Ability Score Improvement';
      const label = `${title} (${levelTag})`;
      // Повышение — запись в «Чертах» (видно, на каком уровне), модификаторы привязаны к ней.
      const featureId = newId();
      const gains: [Ability, number][] =
        choice.asi.mode === 'plus2' ? [[choice.asi.ability, 2]]
        : choice.asi.mode === 'plus1x2'
          ? choice.asi.abilities[0] === choice.asi.abilities[1] ? [[choice.asi.abilities[0], 2]] : choice.asi.abilities.map((a) => [a, 1] as [Ability, number])
          : [];
      for (const [a, value] of gains) d.modifiers.push({ id: newId(), target: `ability.${a}`, kind: 'add', value, label, sourceId: featureId });
      if (gains.length) {
        const abbr = (a: Ability) => (lang === 'ru' ? ABILITY_ABBR[a] : a.toUpperCase());
        d.features.push({
          id: featureId,
          entry: { edition: dcl.entry.edition, name: { [lang]: `${title}: ${gains.map(([a, v]) => `${abbr(a)} +${v}`).join(', ')}` } },
          origin: 'feat',
          classId: dcl.id,
          level: charLevel,
        });
      } else if (choice.asi.mode === 'feat' && choice.asi.featId && srd && p.feats.some((f) => f.id === (choice.asi as { featId: string }).featId)) {
        const f = p.feats.find((x) => x.id === (choice.asi as { featId: string }).featId)!;
        d.features.push({
          id: featureId,
          entry: { ref: { source: srd.source, id: `feat:${f.id}` }, edition: srd.edition, name: { ...f.name } },
          origin: 'feat',
          classId: dcl.id,
          level: charLevel,
        });
      } else if (choice.asi.mode === 'feat' && choice.asi.name.trim()) {
        d.features.push({
          id: featureId,
          entry: { edition: dcl.entry.edition, name: { [lang]: choice.asi.name.trim() } },
          origin: 'feat',
          classId: dcl.id,
          level: charLevel,
        });
      }
    }

    // Заклинания расы нового уровня (тифлинг: Адское возмездие на 3-м, Тьма на 5-м…).
    const ssrd = speciesSrdFor(c, speciesSrd, srd);
    if (ssrd) for (const x of p.speciesSpells) d.spells.push(speciesSpellEntry(ssrd, x, pick(c.info.species!.name, lang) || undefined));

    // Новые заклинания класса, выбранные в мастере. Волшебник: в книгу — все,
    // подготовлены — пока подготовленных меньше положенного.
    if (srd) {
      let preparedNow = classSpellsOf(d as Character, dcl).filter((s) => s.level > 0 && s.prepared).length;
      for (const pk of p.spellPicks) {
        for (const sid of pickedSpells(choice, pk)) {
          const s = srd.byId.spells.get(sid);
          if (!s || d.spells.some((e) => e.entry.ref?.id === sid)) continue;
          const e = spellFromSrd(srd, s, dcl.id);
          if (pk.arcanum) {
            e.prepared = true;
            e.alwaysPrepared = true;
            e.freeUses = { max: '1', used: 0, recharge: 'long', from: pick(pk.label, lang) };
          } else if (!pk.cantrips) {
            e.prepared = pk.prepared === undefined || preparedNow < pk.prepared;
            if (e.prepared) preparedNow++;
          }
          d.spells.push(e);
        }
      }
    }

    // Боевой стиль и компетентность.
    const charLevelNow = d.classes.reduce((sum, x) => sum + x.level, 0);
    applyClassPicks(d as Character, p.classChoices, choice.classPicks, srd, dcl.entry.edition, dcl.id, charLevelNow, lang);
    // Эпический дар (2024, 19-й уровень).
    const boon = choice.epicBoonId && srd ? p.boons.find((f) => f.id === choice.epicBoonId) : undefined;
    if (boon && srd) {
      d.features.push({ id: newId(), entry: { ref: { source: srd.source, id: `feat:${boon.id}` }, edition: srd.edition, name: { ...boon.name } }, origin: 'feat', classId: dcl.id, level: charLevelNow });
    }

    // Замена заклинания: убрать выбранное и взять новое (подготовленность сохраняется).
    if (srd) {
      const picked = new Set(p.spellPicks.flatMap((pk) => pickedSpells(choice, pk)));
      for (const o of p.swaps) {
        const sw = choice.swaps?.[o.kind];
        const old = sw?.remove ? o.known.find((x) => x.id === sw.remove) : undefined;
        const s = sw?.add && o.from.includes(sw.add) && !picked.has(sw.add) ? srd.byId.spells.get(sw.add) : undefined;
        if (!old || !s || d.spells.some((e) => e.entry.ref?.id === s.id)) continue;
        d.spells = d.spells.filter((e) => e.id !== old.id);
        d.spells.push({ ...spellFromSrd(srd, s, dcl.id), prepared: s.level === 0 || old.prepared });
      }
    }

    // Заклинания подкласса: всегда подготовлены. Если такое уже выбрано как обычное — помечаем.
    if (srd) {
      for (const s of p.subclassSpells) {
        const have = d.spells.find((e) => e.entry.ref?.id === s.id && !e.item);
        if (have) { have.alwaysPrepared = true; have.prepared = true; have.classId ??= dcl.id; continue; }
        d.spells.push({ ...spellFromSrd(srd, s, dcl.id), prepared: true, alwaysPrepared: true });
      }
    }

    // Ресурсы классов (Ярость, Второе дыхание…) — добавляются и обновляются сами.
    syncClassResources(d.resources, d as Character, newId);

    if (choice.addProficiencies && p.gains) {
      const armor = new Set(d.proficiencies.armor);
      p.gains.armor.forEach((a) => armor.add(a));
      d.proficiencies.armor = [...armor];
      const weapons = new Set(d.proficiencies.weapons);
      p.gains.weapons.forEach((w) => weapons.add(typeof w === 'string' ? w : pick(w, lang)));
      d.proficiencies.weapons = [...weapons];
      if (p.saves) d.proficiencies.saves = [...new Set([...d.proficiencies.saves, ...p.saves])];
    }
  });
}
