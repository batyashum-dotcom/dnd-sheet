/**
 * Сборка справочника SRD из сырых JSON (scripts/fetch-srd.sh → data/srd-raw/)
 * в компактные файлы приложения: src/content/srd/data/{2014,2024}.json и
 * русский слой {2014,2024}.ru.json.
 *
 * Запуск: node scripts/build-srd.ts   (Node ≥ 23: TypeScript без компиляции)
 *
 * Тексты SRD 5.1 / 5.2 — CC-BY-4.0 (Wizards of the Coast). Данные — 5e-bits (MIT).
 * Русские названия из 5e-bits — черновик: имена, не входящие в SRD (Мельф,
 * Бигби, …), вырезаются; ручные правки и наш перевод — в src/content/srd/ru-manual.json.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data/srd-raw');
const OUT = join(ROOT, 'src/content/srd/data');
const MANUAL = join(ROOT, 'src/content/srd/ru-manual.json');

type Json = any; // сырые данные 5e-bits не типизируем
type Ed = '2014' | '2024';

const read = (ed: Ed, lang: 'en' | 'ru', name: string): Json[] => {
  const p = join(RAW, ed, lang, `${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : [];
};

const CLASS_KEYS = new Set(['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard']);
/** Свойства оружия SRD → ключи приложения (WeaponStats.properties). Прочие (special, monk) не храним. */
const PROP: Record<string, string> = {
  finesse: 'finesse', light: 'light', heavy: 'heavy', thrown: 'thrown', 'two-handed': 'twoHanded',
  versatile: 'versatile', reach: 'reach', ammunition: 'ammunition', loading: 'loading',
};
/** Имена собственные, которых нет в SRD: вырезаются из русских названий заклинаний. */
const NON_SRD_NAMES = ['Мельфа', 'Бигби', 'Морденкайнена', 'Нистула', 'Эварда', 'Тензера', 'Отилюка', 'Таши', 'Дромиджа', 'Отто', 'Леомунда', 'Рэри'];

/** Текст: абзацы через \n, без лишних пробелов. */
function text(v: unknown): string {
  const parts = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  return parts
    .flatMap((p: string) => String(p).split('\n'))
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
}

const gp = (cost: Json): number | undefined => {
  if (!cost) return undefined;
  const k: Record<string, number> = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 };
  return Math.round(cost.quantity * (k[cost.unit] ?? 1) * 100) / 100;
};

function scrubRu(name: string): string {
  const words = name.split(' ');
  return words.length > 1 && NON_SRD_NAMES.includes(words.at(-1)!) ? words.slice(0, -1).join(' ') : name;
}

// ——— Классы: подклассы и умения ———

function subclasses(ed: Ed) {
  return read(ed, 'en', 'Subclasses').map((s) => ({ id: s.index, name: s.name, cls: s.class.index }));
}

function features(ed: Ed) {
  const out = [];
  for (const f of read(ed, 'en', 'Features')) {
    if (f.parent) continue; // варианты выбора (стили боя, круги земли) — часть родительского умения
    if (/^Ability Score Improvement/.test(f.name) || f.name === 'Epic Boon') continue; // мастер уровня выбирает сам
    if (/ feature$/i.test(f.name)) continue; // «Martial Archetype feature» — заглушка, умения подкласса придут из подкласса
    const level = typeof f.level === 'number' ? f.level : Number(String(f.level.index).split('-').pop());
    if (!CLASS_KEYS.has(f.class.index) || !(level >= 1 && level <= 20)) throw new Error(`Умение ${f.index}: класс/уровень`);
    out.push({
      id: f.index,
      name: f.name,
      cls: f.class.index,
      ...(f.subclass ? { sub: f.subclass.index } : {}),
      level,
      text: text(f.desc ?? f.description),
    });
  }
  return out.sort((a, b) => a.cls.localeCompare(b.cls) || a.level - b.level);
}

// ——— Заклинания ———

function spells(ed: Ed) {
  return read(ed, 'en', 'Spells').map((s) => ({
    id: s.index,
    name: s.name,
    level: s.level,
    school: s.school.index,
    classes: (s.classes ?? []).map((c: Json) => c.index).filter((c: string) => CLASS_KEYS.has(c)),
    time: s.casting_time,
    range: s.range,
    components: s.components.join(', '),
    ...(s.material ? { material: s.material } : {}),
    duration: s.duration,
    concentration: Boolean(s.concentration),
    ritual: Boolean(s.ritual),
    text: text(s.desc ?? s.description),
    ...(s.higher_level?.length ? { higher: text(s.higher_level) } : {}),
  })).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

// ——— Снаряжение ———

function itemKindOf(ed: Ed, e: Json): 'weapon' | 'armor' | 'gear' {
  if (ed === '2014') return e.equipment_category.index === 'weapon' ? 'weapon' : e.equipment_category.index === 'armor' ? 'armor' : 'gear';
  const cats = new Set(e.equipment_categories.map((c: Json) => c.index));
  return cats.has('weapons') ? 'weapon' : cats.has('armor') || cats.has('shields') ? 'armor' : 'gear';
}

function armorCategory(ed: Ed, e: Json): 'light' | 'medium' | 'heavy' | 'shield' {
  if (ed === '2014') return e.armor_category.toLowerCase();
  const cats = new Set(e.equipment_categories.map((c: Json) => c.index));
  for (const [k, v] of [['light-armor', 'light'], ['medium-armor', 'medium'], ['heavy-armor', 'heavy'], ['shields', 'shield']] as const) {
    if (cats.has(k)) return v;
  }
  throw new Error(`Доспех без категории: ${e.index}`);
}

function items(ed: Ed) {
  const out: Json[] = [];
  for (const e of read(ed, 'en', 'Equipment')) {
    const kind = itemKindOf(ed, e);
    const base = { id: e.index, name: e.name, kind, weight: e.weight ?? 0, ...(gp(e.cost) !== undefined ? { costGp: gp(e.cost) } : {}) };
    const desc = text(e.desc ?? e.description);
    if (kind === 'armor') {
      const category = armorCategory(ed, e);
      out.push({
        ...base,
        armor: {
          category,
          baseAC: e.armor_class.base,
          ...(e.str_minimum ? { strRequirement: e.str_minimum } : {}),
          stealthDisadvantage: Boolean(e.stealth_disadvantage),
        },
      });
    } else if (kind === 'weapon') {
      const cats = new Set((e.equipment_categories ?? []).map((c: Json) => c.index));
      const category = ed === '2014' ? e.weapon_category.toLowerCase() : cats.has('martial-weapons') ? 'martial' : 'simple';
      const wkind = ed === '2014' ? e.weapon_range.toLowerCase() : cats.has('ranged-weapons') ? 'ranged' : 'melee';
      if (!e.damage) continue; // сеть и т. п. — без урона, как обычное снаряжение не нужно
      out.push({
        ...base,
        weapon: {
          category,
          kind: wkind,
          damage: e.damage.damage_dice,
          damageType: e.damage.damage_type.index,
          ...(e.two_handed_damage ? { versatileDamage: e.two_handed_damage.damage_dice } : {}),
          properties: (e.properties ?? []).map((p: Json) => PROP[p.index]).filter(Boolean),
          ...(e.mastery ? { mastery: e.mastery.index } : {}),
          ...(e.range?.long ? { range: [e.range.normal, e.range.long] } : e.throw_range ? { range: [e.throw_range.normal, e.throw_range.long] } : {}),
        },
        ...(desc ? { text: desc } : {}),
      });
    } else {
      out.push({ ...base, ...(desc ? { text: desc } : {}) });
    }
  }
  for (const m of read(ed, 'en', 'Magic-Items')) {
    if (m.variants?.length) continue; // обобщённая запись («Оружие +1») — берём конкретные варианты
    const desc = text(m.desc);
    const attune = typeof m.attunement === 'boolean' ? m.attunement : /requires attunement/i.test(m.desc?.[0] ?? '');
    out.push({
      id: `magic-${m.index}`,
      name: m.name,
      kind: 'gear',
      weight: 0,
      magic: true,
      rarity: m.rarity?.name,
      ...(attune ? { attunement: true } : {}),
      text: desc,
    });
  }
  return out;
}

// ——— Русский слой ———

const CAST_TIME_RU: [RegExp, string][] = [
  [/^(1 )?action$/i, '1 действие'],
  [/^(1 )?bonus action$/i, '1 бонусное действие'],
  [/^(1 )?reaction$/i, '1 реакция'],
  [/^1 minute$/i, '1 минута'],
  [/^10 minutes$/i, '10 минут'],
  [/^1 hour$/i, '1 час'],
  [/^8 hours$/i, '8 часов'],
  [/^12 hours$/i, '12 часов'],
  [/^24 hours$/i, '24 часа'],
];

function ruLayer(ed: Ed, core: { features: Json[]; spells: Json[]; items: Json[]; subclasses: Json[] }) {
  const byIdx = (name: string) => new Map(read('2014', 'ru', name).map((x) => [x.index, x]));
  const enByIdx = (name: string) => new Map(read('2014', 'en', name).map((x) => [x.index, x]));
  const ruSpells = byIdx('Spells'), enSpells = enByIdx('Spells');
  const ruEq = byIdx('Equipment');
  const ruSub = byIdx('Subclasses');
  // Умения 2024 названы иначе (barbarian-rage) — сопоставляем по классу и английскому названию.
  const ruFeat = new Map<string, string>();
  const enFeat14 = enByIdx('Features');
  for (const r of read('2014', 'ru', 'Features')) {
    const en = enFeat14.get(r.index);
    if (en) { ruFeat.set(`${en.class.index}|${en.name}`, r.name); if (!ruFeat.has(`*|${en.name}`)) ruFeat.set(`*|${en.name}`, r.name); }
  }

  const spells: Record<string, Json> = {};
  for (const s of core.spells) {
    const r = ruSpells.get(s.id), e = enSpells.get(s.id);
    const v: Json = {};
    if (r) v.name = scrubRu(r.name);
    // Дистанцию и длительность берём, только если английский текст совпадает (в 2024 многое изменилось).
    if (r?.range && e?.range === s.range) v.range = r.range;
    if (r?.duration && e?.duration === s.duration) v.duration = r.duration;
    const t = CAST_TIME_RU.find(([re]) => re.test(s.time));
    if (t) v.time = t[1];
    if (Object.keys(v).length) spells[s.id] = v;
  }
  const items: Record<string, Json> = {};
  for (const i of core.items) {
    const r = ruEq.get(i.id);
    if (r) items[i.id] = { name: r.name };
  }
  const features: Record<string, Json> = {};
  for (const f of core.features) {
    const n = ruFeat.get(`${f.cls}|${f.name}`) ?? ruFeat.get(`*|${f.name}`);
    if (n) features[f.id] = { name: n };
  }
  const subclasses: Record<string, Json> = {};
  for (const s of core.subclasses) {
    const r = ruSub.get(s.id);
    if (r) subclasses[s.id] = { name: r.name };
  }
  const damageTypes = Object.fromEntries(read('2014', 'ru', 'Damage-Types').map((d) => [d.index, d.name.toLowerCase()]));
  const schools = Object.fromEntries(read('2014', 'ru', 'Magic-Schools').map((d) => [d.index, d.name]));

  // Ручные правки поверх (наш перевод): { "2014": { spells: { id: { name, text } } }, "all": {...} }
  const manual = existsSync(MANUAL) ? JSON.parse(readFileSync(MANUAL, 'utf8')) : {};
  // Состояния: русский текст 5e-bits — по правилам 2014; для 2024 берём только название.
  const conditions = Object.fromEntries(read('2014', 'ru', 'Conditions').map((x) => [x.index, ed === '2014' ? { name: x.name, text: text(x.desc) } : { name: x.name }]));
  const layer: Json = { spells, items, features, subclasses, damageTypes, schools, mastery: {}, conditions };
  for (const src of [manual.all, manual[ed]]) {
    if (!src) continue;
    for (const [kind, entries] of Object.entries(src as Record<string, Record<string, Json>>)) {
      layer[kind] ??= {};
      for (const [id, v] of Object.entries(entries)) {
        layer[kind][id] = typeof v === 'object' && v !== null && typeof layer[kind][id] === 'object' ? { ...layer[kind][id], ...v } : v;
      }
    }
  }
  return layer;
}

// ——— Сборка ———

mkdirSync(OUT, { recursive: true });
const source = readFileSync(join(RAW, 'SOURCE'), 'utf8').trim();
for (const ed of ['2014', '2024'] as const) {
  const core = { subclasses: subclasses(ed), features: features(ed), spells: spells(ed), items: items(ed) };
  const conditions = Object.fromEntries(read(ed, 'en', 'Conditions').map((x) => [x.index, { name: x.name, text: text(x.desc ?? x.description) }]));
  const data = { edition: ed, source, ...core, conditions, damageTypes: Object.fromEntries(read(ed, 'en', 'Damage-Types').map((d) => [d.index, d.name.toLowerCase()])), schools: Object.fromEntries(read(ed, 'en', 'Magic-Schools').map((d) => [d.index, d.name])), mastery: Object.fromEntries(read(ed, 'en', 'Weapon-Mastery-Properties').map((d) => [d.index, d.name])) };
  writeFileSync(join(OUT, `${ed}.json`), JSON.stringify(data));
  const ru = ruLayer(ed, core);
  writeFileSync(join(OUT, `${ed}.ru.json`), JSON.stringify(ru));
  const n = (o: object) => Object.keys(o).length;
  console.log(`${ed}: умений ${core.features.length}, подклассов ${core.subclasses.length}, заклинаний ${core.spells.length}, предметов ${core.items.length}; ru: заклинаний ${n(ru.spells)}, предметов ${n(ru.items)}, умений ${n(ru.features)}`);
}
