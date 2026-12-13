import { newId } from '../../model/factory';
import { Item, type Edition, type Feature, type Localized, type SpellEntry } from '../../model/schema';
import type { ClassKey } from '../classes';

/**
 * Справочник SRD (§4.13). Данные собирает scripts/build-srd.ts в ./data/*.json;
 * каждая редакция грузится отдельным куском по требованию (loadSrd).
 * В персонажа пишется ссылка (ref) и названия; тексты берутся отсюда при показе.
 */

// ——— Формат файлов ./data (см. build-srd.ts) ———

/** Дополнительный открытый источник (OGL 1.0a): Tome of Heroes, Open5e Originals. Нет — SRD. */
export type ExtraSource = 'toh' | 'open5e';
interface RawFeature { id: string; name: string; cls: ClassKey; sub?: string; level: number; text: string; src?: ExtraSource }
interface RawSpell {
  id: string; name: string; level: number; school: string; classes: ClassKey[];
  time: string; range: string; components: string; material?: string; duration: string;
  concentration: boolean; ritual: boolean; text: string; higher?: string;
}
interface RawItem {
  id: string; name: string; kind: 'gear' | 'armor' | 'weapon'; weight: number; costGp?: number;
  magic?: boolean; rarity?: string; attunement?: boolean; text?: string;
  armor?: { category: 'light' | 'medium' | 'heavy' | 'shield'; baseAC: number; strRequirement?: number; stealthDisadvantage: boolean };
  weapon?: {
    category: 'simple' | 'martial'; kind: 'melee' | 'ranged'; damage: string; damageType: string;
    versatileDamage?: string; properties: string[]; mastery?: string; range?: [number, number];
  };
}
type Ab = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
/** Выбор при создании: навыки, инструменты, языки или черта (feat) происхождения. */
export interface OriginChoice { kind: 'skill' | 'tool' | 'language' | 'feat'; choose: number; from?: string[] }
interface RawTrait { name: string; text: string; skills?: string[]; tools?: string[]; weapons?: string[]; choice?: OriginChoice; speed?: number; spell?: string }
interface RawSpecies {
  id: string; name: string; speed: number; sizes: string[]; src?: ExtraSource; text?: string;
  bonuses?: Partial<Record<Ab, number>>; bonusChoice?: { choose: number; amount: number; from: Ab[] };
  languages: string[]; languageChoice?: number; traits: string[]; subs: string[];
}
interface RawSubspecies {
  id: string; name: string; parent: string; text?: string; src?: ExtraSource;
  bonuses?: Partial<Record<Ab, number>>; bonusChoice?: { choose: number; amount: number; from: Ab[] }; traits: { id: string; level: number }[];
}
interface RawBackground {
  id: string; name: string; skills: string[]; tools: string[]; toolChoice?: OriginChoice; languageChoice?: number;
  abilities?: Ab[]; feat?: string; featNote?: string; feature?: { name: string; text: string };
  /** Дополнительные источники: выбор навыка, постоянные языки, описание (с инструментами и снаряжением текстом). */
  src?: ExtraSource; skillChoice?: OriginChoice; languages?: string[]; text?: string;
}
export interface RawOrigins {
  species: RawSpecies[]; subspecies: RawSubspecies[]; traits: Record<string, RawTrait>;
  backgrounds: RawBackground[]; feats: { id: string; name: string; text: string; type?: string; src?: ExtraSource }[];
  languages: Record<string, string>; classSkills: Record<string, { choose: number; from: string[] }>;
  profNames: Record<string, string>;
}
interface RawOriginsRu {
  species: Record<string, string>; subspecies: Record<string, string>; subspeciesText?: Record<string, string>; traits: Record<string, string>;
  backgrounds: Record<string, { name: string; feature?: string }>; feats: Record<string, string>;
  languages: Record<string, string>; profNames: Record<string, string>;
}
/** Стартовое снаряжение: в каждой группе выбирается один вариант. */
export type StartEntry = { id: string; n: number } | { cat: string; of: string[]; choose: number };
export interface StartOption { items: StartEntry[]; gp?: number }
export interface StartGroup { options: StartOption[] }
export interface StartEquip { classes: Record<string, StartGroup[]>; backgrounds: Record<string, StartGroup[]> }
export interface RawSrd {
  edition: Edition; source: string; origins: RawOrigins;
  startEquip?: StartEquip;
  subclasses: { id: string; name: string; cls: ClassKey; src?: ExtraSource; text?: string }[];
  features: RawFeature[]; spells: RawSpell[]; items: RawItem[];
  damageTypes: Record<string, string>; schools: Record<string, string>; mastery: Record<string, string>;
  conditions: Record<string, { name: string; text: string }>;
}
type RuEntry = { name?: string; text?: string; range?: string; duration?: string; time?: string; higher?: string };
export interface RawSrdRu {
  spells: Record<string, RuEntry>; items: Record<string, RuEntry>; features: Record<string, RuEntry>;
  subclasses: Record<string, RuEntry>; damageTypes: Record<string, string>; schools: Record<string, string>;
  mastery: Record<string, string>;
  conditions: Record<string, RuEntry>;
  origins: RawOriginsRu;
}

// ——— Справочник в приложении: строки — Localized ———

const L = (en: string, ru?: string): Localized => (ru ? { en, ru } : { en });

export interface SrdSubclass { id: string; name: Localized; cls: ClassKey; src?: ExtraSource; text?: Localized }
export interface SrdFeature extends Omit<RawFeature, 'name' | 'text'> { name: Localized; text: Localized }
export interface SrdSpell extends Omit<RawSpell, 'name' | 'text' | 'time' | 'range' | 'duration' | 'higher'> {
  name: Localized; text: Localized; time: Localized; range: Localized; duration: Localized; higher?: Localized;
}
export interface SrdItem extends Omit<RawItem, 'name' | 'text'> { name: Localized; text?: Localized }
export interface SrdTrait extends Omit<RawTrait, 'name' | 'text'> { id: string; name: Localized; text: Localized }
export interface SrdSpecies extends Omit<RawSpecies, 'name' | 'text'> { name: Localized; text?: Localized }
export interface SrdSubspecies extends Omit<RawSubspecies, 'name' | 'text'> { name: Localized; text?: Localized }
export interface SrdBackground extends Omit<RawBackground, 'name' | 'feature' | 'text'> { name: Localized; feature?: { name: Localized; text: Localized }; text?: Localized }
export interface SrdFeat { id: string; name: Localized; text: Localized; type?: string; src?: ExtraSource }
export interface SrdOrigins {
  species: SrdSpecies[]; subspecies: SrdSubspecies[]; traits: Record<string, SrdTrait>;
  backgrounds: SrdBackground[]; feats: SrdFeat[]; languages: Record<string, Localized>;
  classSkills: Record<string, { choose: number; from: string[] }>; profNames: Record<string, Localized>;
}
/** Ссылки на тексты происхождения в byId.features: 'trait:…', 'feat:…', 'bg:…'. */
export const originRef = { trait: (id: string) => `trait:${id}`, feat: (id: string) => `feat:${id}`, background: (id: string) => `bg:${id}` };
export interface Srd {
  edition: Edition;
  source: 'srd51' | 'srd52';
  subclasses: SrdSubclass[];
  features: SrdFeature[];
  spells: SrdSpell[];
  items: SrdItem[];
  damageTypes: Record<string, Localized>;
  schools: Record<string, Localized>;
  mastery: Record<string, Localized>;
  /** Описания состояний по id (ConditionId). */
  conditions: Record<string, { name: Localized; text: Localized }>;
  /** Расы/виды, подрасы, предыстории, черты (feats) — для мастера создания. */
  origins: SrdOrigins;
  /** Стартовое снаряжение классов и предысторий. */
  startEquip: StartEquip;
  byId: { features: Map<string, SrdFeature>; spells: Map<string, SrdSpell>; items: Map<string, SrdItem> };
}

const dict = (en: Record<string, string>, ru: Record<string, string> = {}) =>
  Object.fromEntries(Object.entries(en).map(([k, v]) => [k, L(v, ru[k])]));

/** Склеить английские данные и русский слой. Чистая функция (для тестов — без import()). */
export function buildSrd(raw: RawSrd, ru: RawSrdRu): Srd {
  const features = raw.features.map((f) => ({ ...f, name: L(f.name, ru.features[f.id]?.name), text: L(f.text, ru.features[f.id]?.text) }));
  const spells = raw.spells.map((s) => {
    const r = ru.spells[s.id] ?? {};
    return {
      ...s,
      name: L(s.name, r.name), text: L(s.text, r.text), time: L(s.time, r.time),
      range: L(s.range, r.range), duration: L(s.duration, r.duration),
      higher: s.higher ? L(s.higher, r.higher) : undefined,
    };
  });
  const items = raw.items.map((i) => ({
    ...i,
    name: L(i.name, ru.items[i.id]?.name),
    text: i.text ? L(i.text, ru.items[i.id]?.text) : undefined,
  }));
  const o = raw.origins, r = ru.origins;
  const origins: SrdOrigins = {
    species: o.species.map(({ text, ...x }) => ({ ...x, name: L(x.name, r.species[x.id]), ...(text ? { text: L(text) } : {}) })),
    subspecies: o.subspecies.map((x) => ({ ...x, name: L(x.name, r.subspecies[x.id]), text: x.text ? L(x.text, r.subspeciesText?.[x.id]) : undefined })),
    traits: Object.fromEntries(Object.entries(o.traits).map(([id, t]) => [id, { ...t, id, name: L(t.name, r.traits[id]), text: L(t.text) }])),
    backgrounds: o.backgrounds.map(({ text, ...b }) => ({
      ...b, name: L(b.name, r.backgrounds[b.id]?.name), ...(text ? { text: L(text) } : {}),
      feature: b.feature ? { name: L(b.feature.name, r.backgrounds[b.id]?.feature), text: L(b.feature.text) } : undefined,
    })),
    feats: o.feats.map((f) => ({ ...f, name: L(f.name, r.feats[f.id]), text: L(f.text) })),
    languages: dict(o.languages, r.languages),
    classSkills: o.classSkills,
    profNames: dict(o.profNames, r.profNames),
  };
  // Тексты черт, черт (feats) и умений предысторий — в общий словарь умений, чтобы лист показывал их описание.
  const text = (id: string, name: Localized, t: Localized) => [id, { id, name, text: t, cls: '' as ClassKey, level: 1 }] as const;
  const originTexts = [
    ...Object.values(origins.traits).filter((t) => t.text.en).map((t) => text(originRef.trait(t.id), t.name, t.text)),
    ...origins.feats.map((f) => text(originRef.feat(f.id), f.name, f.text)),
    ...origins.backgrounds.filter((b) => b.feature).map((b) => text(originRef.background(b.id), b.feature!.name, b.feature!.text)),
  ];
  return {
    edition: raw.edition,
    source: raw.edition === '2014' ? 'srd51' : 'srd52',
    origins,
    startEquip: raw.startEquip ?? { classes: {}, backgrounds: {} },
    subclasses: raw.subclasses.map(({ text, ...s }) => ({ ...s, name: L(s.name, ru.subclasses[s.id]?.name), ...(text ? { text: L(text) } : {}) })),
    features, spells, items,
    damageTypes: dict(raw.damageTypes, ru.damageTypes),
    schools: dict(raw.schools, ru.schools),
    mastery: dict(raw.mastery, ru.mastery),
    conditions: Object.fromEntries(Object.entries(raw.conditions).map(([id, x]) => [id, {
      name: L(x.name, ru.conditions[id]?.name), text: L(x.text, ru.conditions[id]?.text),
    }])),
    byId: {
      features: new Map<string, SrdFeature>([...features.map((x) => [x.id, x] as const), ...originTexts]),
      spells: new Map(spells.map((x) => [x.id, x])),
      items: new Map(items.map((x) => [x.id, x])),
    },
  };
}

// ——— Загрузка ———

const LOADERS: Record<Edition, () => Promise<[RawSrd, RawSrdRu]>> = {
  '2014': () => Promise.all([import('./data/2014.json'), import('./data/2014.ru.json')]).then(([a, b]) => [a.default as unknown as RawSrd, b.default as unknown as RawSrdRu]),
  '2024': () => Promise.all([import('./data/2024.json'), import('./data/2024.ru.json')]).then(([a, b]) => [a.default as unknown as RawSrd, b.default as unknown as RawSrdRu]),
};
const cache = new Map<Edition, Promise<Srd>>();
const ready = new Map<Edition, Srd>();

export function loadSrd(edition: Edition): Promise<Srd> {
  let p = cache.get(edition);
  if (!p) {
    p = LOADERS[edition]().then(([raw, ru]) => {
      const srd = buildSrd(raw, ru);
      ready.set(edition, srd);
      return srd;
    });
    p.catch(() => cache.delete(edition)); // офлайн без кэша — попробуем снова позже
    cache.set(edition, p);
  }
  return p;
}

/** Уже загруженный справочник (или undefined) — для синхронного кода. */
export const srdIfLoaded = (edition: Edition): Srd | undefined => ready.get(edition);

export const srdEditionOf = (source: string | undefined): Edition | undefined =>
  source === 'srd51' ? '2014' : source === 'srd52' ? '2024' : undefined;

// ——— Выборки ———

/** Умения класса (и подкласса, если задан) ровно на этом уровне. */
/** Названия дополнительных источников (пометка в списках и на листе). */
export const EXTRA_SOURCES: Record<ExtraSource, { name: string; publisher: string }> = {
  toh: { name: 'Tome of Heroes', publisher: 'Kobold Press' },
  open5e: { name: 'Open5e Originals', publisher: 'Open5e' },
};
/** Убрать записи дополнительных источников, если они выключены (взятые персонажем — остаются в справочнике). */
export function originsFor(o: SrdOrigins, extra: boolean): SrdOrigins {
  if (extra) return o;
  return {
    ...o,
    species: o.species.filter((x) => !x.src).map((x) => ({ ...x, subs: x.subs.filter((id) => !extraSourceOf(id)) })),
    subspecies: o.subspecies.filter((x) => !x.src),
    backgrounds: o.backgrounds.filter((x) => !x.src),
    feats: o.feats.filter((x) => !x.src),
  };
}
/** Источник записи по id: 'toh_…' → Tome of Heroes. */
export function extraSourceOf(id: string | undefined): ExtraSource | undefined {
  // Ссылки на тексты происхождения: 'feat:toh_…', 'trait:toh_…', 'bg:toh_…'.
  const bare = id?.replace(/^(feat|trait|bg):/, '');
  return bare?.startsWith('toh_') ? 'toh' : bare?.startsWith('open5e_') ? 'open5e' : undefined;
}

/** Подклассы класса: SRD, затем дополнительные источники (если включены). */
export function subclassesOf(srd: Srd | undefined, cls: string, extra: boolean): SrdSubclass[] {
  return (srd?.subclasses ?? []).filter((s) => s.cls === cls && (extra || !s.src));
}

export function classFeaturesAt(srd: Srd, cls: string, level: number, subclassId?: string): SrdFeature[] {
  return srd.features.filter((f) => f.cls === cls && f.level === level && (!f.sub || f.sub === subclassId));
}

/** Умения подкласса до уровня включительно — когда подкласс выбирают (или выбрали с опозданием). */
export function subclassFeaturesUpTo(srd: Srd, subclassId: string, level: number): SrdFeature[] {
  return srd.features.filter((f) => f.sub === subclassId && f.level <= level);
}

// ——— Превращение записей справочника в данные персонажа ———

const pickLang = (l: Localized | undefined, lang: 'ru' | 'en') => l?.[lang] ?? l?.en ?? '';

export function featureFromSrd(srd: Srd, f: SrdFeature, classId?: string): Feature {
  return {
    id: newId(),
    entry: { ref: { source: srd.source, id: f.id }, edition: srd.edition, name: { ...f.name } },
    origin: f.sub ? 'subclass' : 'class',
    ...(classId ? { classId } : {}),
  };
}

export function spellFromSrd(srd: Srd, s: SrdSpell, classId?: string): SpellEntry {
  return {
    id: newId(),
    entry: { ref: { source: srd.source, id: s.id }, edition: srd.edition, name: { ...s.name } },
    level: s.level,
    ...(classId ? { classId } : {}),
    prepared: s.level === 0,
    alwaysPrepared: false,
    concentration: s.concentration,
    ritual: s.ritual,
  };
}

/**
 * Предмет персонажа из справочника. Тип урона и мастерство хранятся строкой
 * на языке интерфейса (так их показывает и правит редактор инвентаря).
 */
export function itemFromSrd(srd: Srd, i: SrdItem, lang: 'ru' | 'en'): Item {
  return Item.parse({
    id: newId(),
    entry: { ref: { source: srd.source, id: i.id }, edition: srd.edition, name: { ...i.name } },
    quantity: 1,
    weight: i.weight,
    ...(i.costGp !== undefined ? { valueGp: i.costGp } : {}),
    requiresAttunement: Boolean(i.attunement),
    ...(i.armor ? { armor: { ...i.armor } } : {}),
    ...(i.weapon
      ? {
          weapon: {
            category: i.weapon.category,
            kind: i.weapon.kind,
            damage: i.weapon.damage,
            damageType: pickLang(srd.damageTypes[i.weapon.damageType], lang) || i.weapon.damageType,
            ...(i.weapon.versatileDamage ? { versatileDamage: i.weapon.versatileDamage } : {}),
            properties: [...i.weapon.properties],
            ...(i.weapon.mastery ? { mastery: pickLang(srd.mastery[i.weapon.mastery], lang) || i.weapon.mastery } : {}),
          },
        }
      : {}),
  });
}

/** Простой поиск по названию на обоих языках, без учёта регистра и «ё». */
export function matches(name: Localized, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replaceAll('ё', 'е');
  const q = norm(query.trim());
  if (!q) return true;
  return [name.en, name.ru].some((n) => n && norm(n).includes(q));
}
