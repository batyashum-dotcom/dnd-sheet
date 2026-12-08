import { newId } from '../../model/factory';
import { Item, type Edition, type Feature, type Localized, type SpellEntry } from '../../model/schema';
import type { ClassKey } from '../classes';

/**
 * Справочник SRD (§4.13). Данные собирает scripts/build-srd.ts в ./data/*.json;
 * каждая редакция грузится отдельным куском по требованию (loadSrd).
 * В персонажа пишется ссылка (ref) и названия; тексты берутся отсюда при показе.
 */

// ——— Формат файлов ./data (см. build-srd.ts) ———

interface RawFeature { id: string; name: string; cls: ClassKey; sub?: string; level: number; text: string }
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
export interface RawSrd {
  edition: Edition; source: string;
  subclasses: { id: string; name: string; cls: ClassKey }[];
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
}

// ——— Справочник в приложении: строки — Localized ———

const L = (en: string, ru?: string): Localized => (ru ? { en, ru } : { en });

export interface SrdFeature extends Omit<RawFeature, 'name' | 'text'> { name: Localized; text: Localized }
export interface SrdSpell extends Omit<RawSpell, 'name' | 'text' | 'time' | 'range' | 'duration' | 'higher'> {
  name: Localized; text: Localized; time: Localized; range: Localized; duration: Localized; higher?: Localized;
}
export interface SrdItem extends Omit<RawItem, 'name' | 'text'> { name: Localized; text?: Localized }
export interface Srd {
  edition: Edition;
  source: 'srd51' | 'srd52';
  subclasses: { id: string; name: Localized; cls: ClassKey }[];
  features: SrdFeature[];
  spells: SrdSpell[];
  items: SrdItem[];
  damageTypes: Record<string, Localized>;
  schools: Record<string, Localized>;
  mastery: Record<string, Localized>;
  /** Описания состояний по id (ConditionId). */
  conditions: Record<string, { name: Localized; text: Localized }>;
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
  return {
    edition: raw.edition,
    source: raw.edition === '2014' ? 'srd51' : 'srd52',
    subclasses: raw.subclasses.map((s) => ({ ...s, name: L(s.name, ru.subclasses[s.id]?.name) })),
    features, spells, items,
    damageTypes: dict(raw.damageTypes, ru.damageTypes),
    schools: dict(raw.schools, ru.schools),
    mastery: dict(raw.mastery, ru.mastery),
    conditions: Object.fromEntries(Object.entries(raw.conditions).map(([id, x]) => [id, {
      name: L(x.name, ru.conditions[id]?.name), text: L(x.text, ru.conditions[id]?.text),
    }])),
    byId: {
      features: new Map(features.map((x) => [x.id, x])),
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
