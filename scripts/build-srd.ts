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
const MANUAL_EXTRA = join(ROOT, 'src/content/srd/ru-extra.json');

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
    // Боеприпасы продаются связкой (20 стрел, 50 игл): вес и цена — за штуку.
    const per = e.quantity > 1 ? e.quantity : 1;
    const round = (v: number) => Math.round((v / per) * 1000) / 1000;
    const cost = gp(e.cost);
    const base = { id: e.index, name: e.name, kind, weight: round(e.weight ?? 0), ...(cost !== undefined ? { costGp: round(cost) } : {}) };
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


// ——— Происхождение: расы/виды, подрасы, черты, предыстории, черты (feats), языки ———

const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
/** 'skill-animal-handling' | 'animal-handling' → 'animalHandling'. */
const skillOf = (index: string) => camel(index.replace(/^skill-/, ''));
const SKILL_SET = new Set(['acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleightOfHand', 'stealth', 'survival']);
const isSkill = (index: string) => SKILL_SET.has(skillOf(index)) && (index.startsWith('skill-') || !index.startsWith('tool-'));
const toolOf = (index: string) => index.replace(/^tool-/, '');
const sizeOf = (s: string) => s.toLowerCase();

function choiceOf(pc: Json): { kind: 'skill' | 'tool'; choose: number; from: string[] } | undefined {
  if (!pc) return undefined;
  const opts = (pc.from?.options ?? []).filter((o: Json) => o.option_type === 'reference').map((o: Json) => o.item.index as string);
  if (!opts.length) return undefined;
  const skills = opts.every(isSkill);
  return { kind: skills ? 'skill' : 'tool', choose: pc.choose, from: skills ? opts.map(skillOf) : opts.map(toolOf) };
}

function origins(ed: Ed, spellIds: Set<string>) {
  const profNames: Record<string, string> = {};
  const traits: Record<string, Json> = {};
  for (const t of read(ed, 'en', 'Traits')) {
    if (t.index.startsWith('lineage-spell-')) {
      const spell = t.index.replace('lineage-spell-', '');
      if (spellIds.has(spell)) traits[t.index] = { name: t.name, text: '', spell };
      continue;
    }
    const v: Json = { name: t.name, text: text(t.desc ?? t.description) };
    const profs: string[] = (t.proficiencies ?? []).map((p: Json) => p.index);
    const skills = profs.filter((x) => x.startsWith('skill-')).map(skillOf);
    const tools = (t.proficiencies ?? []).filter((p: Json) => /tools|supplies/.test(p.index));
    const weapons = (t.proficiencies ?? []).filter((p: Json) => !p.index.startsWith('skill-') && !/tools|supplies/.test(p.index));
    if (skills.length) v.skills = skills;
    if (tools.length) { v.tools = tools.map((p: Json) => toolOf(p.index)); for (const p of tools) profNames[toolOf(p.index)] = p.name.replace(/^Tool: /, ''); }
    if (weapons.length) { v.weapons = weapons.map((p: Json) => p.index); for (const p of weapons) profNames[p.index] = p.name; }
    const ch = choiceOf(t.proficiency_choices);
    if (ch) {
      v.choice = ch;
      if (ch.kind === 'tool') for (const o of t.proficiency_choices.from.options) profNames[toolOf(o.item.index)] = o.item.name.replace(/^Tool: /, '');
    }
    if (t.language_options) v.choice = { kind: 'language', choose: t.language_options.choose };
    if (ed === '2024' && t.index === 'versatile') v.choice = { kind: 'feat', choose: 1 };
    if (typeof t.speed === 'number') v.speed = t.speed;
    traits[t.index] = v;
  }

  const bonusesOf = (list: Json[] = []) => {
    const b: Record<string, number> = {};
    for (const x of list) b[x.ability_score.index] = x.bonus;
    return Object.keys(b).length ? b : undefined;
  };

  const subspecies: Json[] = [];
  if (ed === '2014') {
    for (const s of read(ed, 'en', 'Subraces')) {
      subspecies.push({ id: s.index, name: s.name, parent: s.race.index, text: text(s.desc), ...(bonusesOf(s.ability_bonuses) ? { bonuses: bonusesOf(s.ability_bonuses) } : {}), traits: s.racial_traits.map((t: Json) => ({ id: t.index, level: 1 })) });
    }
    // Драконорождённый: происхождение от дракона — тоже выбор «подрасы» (без бонусов).
    for (const t of read(ed, 'en', 'Traits').filter((x) => x.parent?.index === 'draconic-ancestry')) {
      subspecies.push({ id: t.index, name: t.name, parent: 'dragonborn', traits: [{ id: t.index, level: 1 }] });
    }
  } else {
    for (const s of read(ed, 'en', 'Subspecies')) {
      subspecies.push({ id: s.index, name: s.name, parent: s.species.index, traits: s.traits.filter((t: Json) => traits[t.index]).map((t: Json) => ({ id: t.index, level: t.level ?? 1 })) });
    }
  }

  const species: Json[] = read(ed, 'en', ed === '2014' ? 'Races' : 'Species').map((r) => {
    const opts = (r.size_options?.from?.options ?? []).map((o: Json) => sizeOf(o.size));
    const bonusChoice = r.ability_bonus_options ? {
      choose: r.ability_bonus_options.choose,
      amount: r.ability_bonus_options.from.options[0].bonus,
      from: r.ability_bonus_options.from.options.map((o: Json) => o.ability_score.index),
    } : undefined;
    return {
      id: r.index, name: r.name, speed: r.speed,
      sizes: opts.length ? opts : [sizeOf(r.size)],
      ...(bonusesOf(r.ability_bonuses) ? { bonuses: bonusesOf(r.ability_bonuses) } : {}),
      ...(bonusChoice ? { bonusChoice } : {}),
      languages: (r.languages ?? []).map((l: Json) => l.index),
      ...(r.language_options ? { languageChoice: r.language_options.choose } : {}),
      traits: r.traits.map((t: Json) => t.index).filter((id: string) => traits[id]),
      subs: subspecies.filter((s) => s.parent === r.index).map((s) => s.id),
    };
  });

  const backgrounds = read(ed, 'en', 'Backgrounds').map((b) => {
    const profs: Json[] = b.starting_proficiencies ?? b.proficiencies ?? [];
    const tools = profs.filter((p) => p.index.startsWith('tool-'));
    for (const p of tools) profNames[toolOf(p.index)] = p.name.replace(/^Tool: /, '');
    const tc = choiceOf(b.proficiency_choices?.[0]);
    if (tc) for (const o of b.proficiency_choices[0].from.options) profNames[toolOf(o.item.index)] = o.item.name.replace(/^Tool: /, '');
    return {
      id: b.index, name: b.name,
      skills: profs.filter((p) => p.index.startsWith('skill-')).map((p) => skillOf(p.index)),
      tools: tools.map((p) => toolOf(p.index)),
      ...(tc ? { toolChoice: tc } : {}),
      ...(b.language_options ? { languageChoice: b.language_options.choose } : {}),
      ...(b.ability_scores ? { abilities: b.ability_scores.map((a: Json) => a.index) } : {}),
      ...(b.feat ? { feat: b.feat.index, ...(b.feat.note ? { featNote: b.feat.note } : {}) } : {}),
      ...(b.feature ? { feature: { name: b.feature.name, text: text(b.feature.desc) } } : {}),
    };
  });

  const feats = read(ed, 'en', 'Feats').map((f) => ({ id: f.index, name: f.name, text: text(f.desc ?? f.description), ...(f.type ? { type: f.type } : {}) }));
  const languages = Object.fromEntries(read(ed, 'en', 'Languages').map((l) => [l.index, l.name]));

  const classSkills: Record<string, Json> = {};
  for (const c of read(ed, 'en', 'Classes')) {
    const ch = choiceOf(c.proficiency_choices?.[0]);
    if (!ch || ch.kind !== 'skill') throw new Error(`Навыки класса ${c.index}`);
    classSkills[c.index] = { choose: ch.choose, from: ch.from };
  }
  for (const [k, v] of Object.entries(traits)) for (const s of v.skills ?? []) if (!SKILL_SET.has(s)) throw new Error(`Навык ${s} в ${k}`);
  return { species, subspecies, traits, backgrounds, feats, languages, classSkills, profNames };
}

// ——— Дополнительные открытые источники (OGL 1.0a, только 2014) ———

const EXTRA_RAW = join(ROOT, 'data/open5e-raw');
/** Документы Open5e, которые берём: каталог и пометка источника. */
const EXTRA_DOCS = [
  { dir: 'kobold-press/toh', src: 'toh' },
  { dir: 'open5e/open5e', src: 'open5e' },
] as const;
/** Уровень выбора подкласса (2014) — туда же умения без уровня (списки заклинаний, догматы клятв). */
const SUBCLASS_LEVEL_2014: Record<string, number> = {
  barbarian: 3, bard: 3, cleric: 1, druid: 2, fighter: 3, monk: 3, paladin: 3, ranger: 3, rogue: 3, sorcerer: 1, warlock: 1, wizard: 2,
};

/** Подклассы и их умения из Open5e. Нет скачанных данных — пусто (сборка SRD работает и без них). */
function extraSubclasses(): { subclasses: Json[]; features: Json[] } {
  const subclasses: Json[] = [];
  const feats: Json[] = [];
  const readExtra = (dir: string, name: string): Json[] => {
    const p = join(EXTRA_RAW, dir, `${name}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : [];
  };
  // Разметка Open5e: ***Название.*** → **Название.** (как в текстах SRD).
  const md = (v: unknown) => text(v).replace(/\*\*\*(.+?)\*\*\*/g, '**$1**');
  // Опечатки названий в данных Open5e: «Smuggler-s», «Mischeif», точка в конце.
  const nm = (v: string) => v.trim().replace(/\.$/, '').replace(/(\w)-s\b/g, "$1's").replace('Mischeif', 'Mischief');
  for (const { dir, src } of EXTRA_DOCS) {
    const levels = new Map<string, number>(readExtra(dir, 'ClassFeatureItem').map((i) => [i.fields.parent, i.fields.level]));
    const owner = new Map<string, string>();
    for (const c of readExtra(dir, 'CharacterClass')) {
      const cls = String(c.fields.subclass_of ?? '').replace(/^srd_/, '');
      if (!CLASS_KEYS.has(cls)) continue;
      subclasses.push({ id: c.pk, name: nm(c.fields.name), cls, src, text: md(c.fields.desc) });
      owner.set(c.pk, cls);
    }
    for (const f of readExtra(dir, 'ClassFeature')) {
      const cls = owner.get(f.fields.parent);
      if (!cls) continue;
      const level = levels.get(f.pk) ?? SUBCLASS_LEVEL_2014[cls]!;
      feats.push({ id: f.pk, name: nm(f.fields.name), cls, sub: f.fields.parent, level, text: md(f.fields.desc), src });
    }
  }
  // Порядок: по уровню, внутри уровня — как в книге.
  feats.sort((a, b) => a.sub.localeCompare(b.sub) || a.level - b.level);
  return { subclasses, features: feats };
}

// ——— Расы, предыстории и черты из дополнительных источников (OGL, только 2014) ———

const ABIL: Record<string, string> = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', wisdon: 'wis', charisma: 'cha' };
const ALL_AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const slug = (v: string) => v.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const skillByName = (v: string): string | undefined => {
  const id = camel(slug(v.trim()));
  return SKILL_SET.has(id) ? id : undefined;
};
/** Языки, которых нет в SRD: добавляются в справочник языков. */
const EXTRA_LANGS: Record<string, string> = {
  'Machine Speech': 'machine-speech', 'Void Speech': 'void-speech', Minotaur: 'minotaur', Erina: 'erina', Darakhul: 'darakhul', Mushroomfolk: 'mushroomfolk',
};

/** «Your Dexterity score increases by 2…» → бонусы и выбор. */
function parseAsi(t: string): { bonuses: Record<string, number>; bonusChoice?: Json } {
  const s = t.toLowerCase();
  const bonuses: Record<string, number> = {};
  let bonusChoice: Json;
  let m = /(one|two) (?:different )?ability scores? of your choice(?:, other than (\w+),)? increases? by (\d)/.exec(s);
  if (m) bonusChoice = { choose: m[1] === 'two' ? 2 : 1, amount: Number(m[3]), from: ALL_AB.filter((a) => !m![2] || a !== ABIL[m![2]]) };
  m = /your (\w+) or (\w+) score increases by (\d)/.exec(s) ?? /either your (\w+) or (\w+) score by (\d)/.exec(s);
  if (m && ABIL[m[1]!] && ABIL[m[2]!]) bonusChoice = { choose: 1, amount: Number(m[3]), from: [ABIL[m[1]!], ABIL[m[2]!]] };
  for (const x of s.matchAll(/your (\w+) score increases by (\d)/g)) if (ABIL[x[1]!]) bonuses[ABIL[x[1]!]!] = Number(x[2]);
  return { bonuses, ...(bonusChoice ? { bonusChoice } : {}) };
}

/** Языки расы: известные — списком, «на выбор» — числом. */
function parseLangs(t: string, known: Record<string, string>): { languages: string[]; languageChoice?: number } {
  let rest = t;
  let choice = 0;
  for (const re of [/(?:your choice of|either) [^.]*/i, /one of the following[\s\S]*/i, /a language associated with[^.]*/i]) {
    if (re.test(rest)) { choice++; rest = rest.replace(re, ''); }
  }
  const byName = new Map(Object.entries(known).map(([id, n]) => [n.toLowerCase(), id]));
  for (const [n, id] of Object.entries(EXTRA_LANGS)) byName.set(n.toLowerCase(), id);
  const languages = [...byName].filter(([n]) => new RegExp(`\\b${n}\\b`, 'i').test(rest)).map(([, id]) => id);
  return { languages, ...(choice ? { languageChoice: choice } : {}) };
}

function extraOrigins(srdSpeciesIds: Set<string>, langs: Record<string, string>) {
  const readExtra = (dir: string, name: string): Json[] => {
    const p = join(EXTRA_RAW, dir, `${name}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : [];
  };
  const md = (v: unknown) => text(v).replace(/\*\*\*(.+?)\*\*\*/g, '**$1**').replace(/\*\*_(.+?)_\*\*\s*/g, '');
  const SKIP = new Set(['Age', 'Alignment', 'Size', 'Speed', 'Languages', 'Ability Score Increase']);
  const species: Json[] = []; const subspecies: Json[] = []; const traits: Record<string, Json> = {};
  const backgrounds: Json[] = []; const feats: Json[] = []; const profNames: Record<string, string> = {};
  const extraSubsOfSrd: Record<string, string[]> = {};
  for (const { dir, src } of EXTRA_DOCS) {
    const sps = readExtra(dir, 'Species');
    const sts = readExtra(dir, 'SpeciesTrait');
    const traitsOf = (pk: string) => sts.filter((t) => t.fields.parent === pk);
    const named = (pk: string, n: string) => traitsOf(pk).find((t) => t.fields.name === n)?.fields.desc as string | undefined;
    const ownTraits = (pk: string) => traitsOf(pk).filter((t) => !SKIP.has(t.fields.name)).map((t) => {
      const id = `${pk}_${slug(t.fields.name)}`;
      const desc = md(t.fields.desc);
      const sk = /proficiency in the ([\w ]+?) skill/i.exec(desc);
      const skill = sk ? skillByName(sk[1]!) : undefined;
      traits[id] = { name: t.fields.name, text: desc, ...(skill ? { skills: [skill] } : {}) };
      return id;
    });
    // Пустые записи (без черт) — не раса, а шаблон («Тень»): пропускаем.
    for (const x of sps.filter((y) => !y.fields.subspecies_of && traitsOf(y.pk).length > 0)) {
      const asi = parseAsi(named(x.pk, 'Ability Score Increase') ?? '');
      const speed = Number(/(\d+) feet/.exec(named(x.pk, 'Speed') ?? '')?.[1] ?? 30);
      const size = /your size is (small|medium)/i.exec(named(x.pk, 'Size') ?? '')?.[1]?.toLowerCase();
      species.push({
        id: x.pk, name: x.fields.name, src, text: md(x.fields.desc), speed, sizes: size ? [size] : ['small', 'medium'],
        bonuses: asi.bonuses, ...(asi.bonusChoice ? { bonusChoice: asi.bonusChoice } : {}),
        ...parseLangs(named(x.pk, 'Languages') ?? '', langs),
        traits: ownTraits(x.pk), subs: sps.filter((y) => y.fields.subspecies_of === x.pk).map((y) => y.pk),
      });
    }
    for (const x of sps.filter((y) => y.fields.subspecies_of)) {
      const parent = String(x.fields.subspecies_of).replace(/^srd_/, '');
      const asiText = named(x.pk, 'Ability Score Increase') ?? '';
      const asi = parseAsi(md(asiText));
      subspecies.push({
        id: x.pk, name: x.fields.name, parent, src, text: md(x.fields.desc),
        bonuses: asi.bonuses, ...(asi.bonusChoice ? { bonusChoice: asi.bonusChoice } : {}),
        traits: ownTraits(x.pk).map((id) => ({ id, level: 1 })),
      });
      if (srdSpeciesIds.has(parent)) (extraSubsOfSrd[parent] ??= []).push(x.pk);
    }

    const bens = readExtra(dir, 'BackgroundBenefit');
    for (const b of readExtra(dir, 'Background')) {
      const ben = (type: string) => bens.find((x) => x.fields.parent === b.pk && x.fields.type === type)?.fields;
      const skillText = ben('skill_proficiency')?.desc ?? '';
      const plus = /^(.+?) plus one of your choice from among (.+)$/i.exec(skillText.trim());
      const skills = (plus ? plus[1]! : skillText).split(/,| and /).map(skillByName).filter(Boolean);
      const skillChoice = plus ? { kind: 'skill', choose: 1, from: plus[2]!.split(/,| or /).map(skillByName).filter(Boolean) } : undefined;
      const toolText: string = ben('tool_proficiency')?.desc ?? '';
      const tools = /choice|^one\b|^two\b|no additional/i.test(toolText.trim()) && !/,/.test(toolText) ? [] : toolText.split(',')
        .map((x) => x.trim().replace(/^herbalist kit$/i, 'Herbalism kit')).filter((x) => x && !/choice|^one\b|^two\b|no additional/i.test(x))
        .map((x) => { const id = slug(x); profNames[id] = x.charAt(0).toUpperCase() + x.slice(1); return id; });
      const langText: string = ben('language')?.desc ?? '';
      const lc = /\b(one|two)\b[^.]*choice/i.exec(langText);
      const fixedLangs = lc ? [] : parseLangs(langText, langs).languages;
      const feature = ben('feature');
      const eq = ben('equipment')?.desc;
      backgrounds.push({
        id: b.pk, name: b.fields.name, src, skills, tools,
        ...(skillChoice ? { skillChoice } : {}),
        ...(lc ? { languageChoice: lc[1]!.toLowerCase() === 'two' ? 2 : 1 } : {}),
        ...(fixedLangs.length ? { languages: fixedLangs } : {}),
        text: [md(b.fields.desc), toolText && `**Tool Proficiencies.** ${toolText}`, eq && `**Equipment.** ${eq}`].filter(Boolean).join('\n\n'),
        ...(feature ? { feature: { name: feature.name, text: md(feature.desc) } } : {}),
      });
    }

    const fbs = readExtra(dir, 'FeatBenefit');
    for (const f of readExtra(dir, 'Feat')) {
      const pre = String(f.fields.prerequisite ?? '').replace(/\*/g, '').trim();
      const list = fbs.filter((x) => x.fields.parent === f.pk).map((x) => `- ${md(x.fields.desc)}`);
      feats.push({
        id: f.pk, name: f.fields.name, src, type: 'general',
        text: [pre && pre !== 'N/A' ? `*Prerequisite: ${pre}*` : '', md(f.fields.desc), ...list].filter(Boolean).join('\n'),
      });
    }
  }
  return { species, subspecies, traits, backgrounds, feats, profNames, extraSubsOfSrd };
}

// ——— Стартовое снаряжение ———

/**
 * Наборы классов и предысторий: группы, в каждой выбирается один вариант.
 * Вариант — предметы (id × n), выбор из категории (of — id предметов, choose — сколько) и золото.
 * Предметы, которых нет в справочнике, отбрасываются (с предупреждением).
 */
function startEquipment(ed: Ed, itemIds: Set<string>) {
  const cats = new Map<string, string[]>(read(ed, 'en', 'Equipment-Categories').map((c) => [c.index, c.equipment.map((e: Json) => e.index).filter((id: string) => itemIds.has(id))]));
  const miss = new Set<string>();
  const ref = (index: string, n: number): Json => {
    if (cats.has(index) && !itemIds.has(index)) return { cat: index, of: cats.get(index), choose: n };
    if (!itemIds.has(index)) { miss.add(index); return undefined; }
    return { id: index, n };
  };
  const option = (o: Json): Json => {
    const out: Json = { items: [] as Json[], gp: 0 };
    const add = (x: Json) => {
      if (x.option_type === 'counted_reference') { const r = ref(x.of.index, x.count); if (r) out.items.push(r); }
      else if (x.option_type === 'money') out.gp += x.unit === 'gp' ? x.count : x.unit === 'sp' ? x.count / 10 : x.count / 100;
      else if (x.option_type === 'choice') {
        const c = x.choice;
        // Выбор из категории или из нескольких категорий («инструменты ремесленника или музыкальный инструмент»).
        const catsOf = (f: Json): string[] => f.option_set_type === 'equipment_category' ? [f.equipment_category.index]
          : f.option_set_type === 'options_array' && f.options.every((y: Json) => y.option_type === 'choice')
            ? f.options.flatMap((y: Json) => catsOf(y.choice.from)) : (() => { throw new Error(`Снаряжение: вложенный выбор ${c.desc}`); })();
        const list = catsOf(c.from);
        out.items.push({ cat: list.join('|'), of: list.flatMap((i) => cats.get(i) ?? []), choose: c.choose });
      } else if (x.option_type === 'multiple') x.items.forEach(add);
      else throw new Error(`Снаряжение: ${x.option_type}`);
    };
    add(o);
    if (!out.gp) delete out.gp;
    return out;
  };
  const groups = (fixed: Json[] = [], opts: Json[] = []): Json[] => {
    const g: Json[] = [];
    const fx = fixed.map((f) => ref(f.equipment.index, f.quantity)).filter(Boolean);
    if (fx.length) g.push({ options: [{ items: fx }] });
    for (const o of opts) {
      if (o.from.option_set_type === 'equipment_category') {
        const i = o.from.equipment_category.index;
        g.push({ options: [{ items: [{ cat: i, of: cats.get(i) ?? [], choose: o.choose }] }] });
      } else g.push({ options: o.from.options.map(option) });
    }
    return g;
  };
  const classes = Object.fromEntries(read(ed, 'en', 'Classes').map((c) => [c.index, groups(c.starting_equipment, c.starting_equipment_options)]));
  const backgrounds = Object.fromEntries(read(ed, 'en', 'Backgrounds').map((b) => [b.index, groups(b.starting_equipment, b.starting_equipment_options ?? b.equipment_options)]));
  // 2014, Прислужник: «кошель с 15 зм» — в данных 5e-bits только сам кошель.
  if (ed === '2014' && backgrounds.acolyte) backgrounds.acolyte.push({ options: [{ items: [], gp: 15 }] });
  if (miss.size) console.warn(`${ed}: нет в справочнике предметов снаряжения: ${[...miss].join(', ')}`);
  return { classes, backgrounds };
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

function ruLayer(ed: Ed, core: { features: Json[]; spells: Json[]; items: Json[]; subclasses: Json[]; origins: ReturnType<typeof origins> }) {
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
  // Происхождение: ru-данные 5e-bits по id (2014), затем наш словарь по английскому названию.
  const names: Record<string, string> = manual.originNames ?? {};
  const ruBy = (file: string) => new Map(read('2014', 'ru', file).map((x) => [x.index, x.name as string]));
  const ruTraits = ruBy('Traits'), ruSubr = ruBy('Subraces'), ruBg = ruBy('Backgrounds'), ruLang = ruBy('Languages');
  const pick = (by: Map<string, string> | undefined, id: string, en: string) => (ed === '2014' ? by?.get(id) : undefined) ?? names[en];
  const o = core.origins;
  const nameMap = (list: { id: string; name: string }[], by?: Map<string, string>) =>
    Object.fromEntries(list.map((x) => [x.id, pick(by, x.id, x.name)]).filter(([, v]) => v));
  const origin = {
    species: nameMap(o.species),
    subspecies: nameMap(o.subspecies, ruSubr),
    subspeciesText: ed === '2014' ? Object.fromEntries(read('2014', 'ru', 'Subraces').map((x) => [x.index, text(x.desc)])) : {},
    traits: nameMap(Object.entries(o.traits).map(([id, t]) => ({ id, name: t.name })), ruTraits),
    backgrounds: Object.fromEntries(o.backgrounds.map((b: Json) => [b.id, { name: pick(ruBg, b.id, b.name), ...(b.feature && names[b.feature.name] ? { feature: names[b.feature.name] } : {}) }]).filter(([, v]) => (v as Json).name)),
    feats: nameMap(o.feats),
    languages: Object.fromEntries(Object.entries(o.languages).map(([id, en]) => [id, ruLang.get(id) ?? names[en as string]]).filter(([, v]) => v)),
    profNames: Object.fromEntries(Object.entries(o.profNames).map(([id, en]) => [id, ruEq.get(id)?.name ?? names[en]]).filter(([, v]) => v)),
  };
  // Заклинания рас (2024) называются как заклинания.
  for (const [id, t] of Object.entries(o.traits)) if (t.spell && spells[t.spell]?.name) origin.traits[id] = spells[t.spell].name;
  const layer: Json = { spells, items, features, subclasses, damageTypes, schools, mastery: {}, conditions, origins: origin };
  for (const src of [manual.all, manual[ed]]) {
    if (!src) continue;
    for (const [kind, entries] of Object.entries(src as Record<string, Record<string, Json>>)) {
      layer[kind] ??= {};
      for (const [id, v] of Object.entries(entries)) {
        layer[kind][id] = typeof v === 'object' && v !== null && typeof layer[kind][id] === 'object' ? { ...layer[kind][id], ...v } : v;
      }
    }
  }
  // Наш словарь названий (по английскому) — там, где у 5e-bits русского названия нет.
  const dict: Record<string, string> = { ...(manual.originNames ?? {}), ...(manual.names ?? {}) };
  for (const [kind, list] of [['features', core.features], ['subclasses', core.subclasses], ['spells', core.spells], ['items', core.items]] as const) {
    for (const e of list as { id: string; name: string }[]) {
      const ru = dict[e.name];
      if (!ru || layer[kind][e.id]?.name) continue;
      layer[kind][e.id] = { ...(layer[kind][e.id] ?? {}), name: ru };
    }
  }
  for (const [id, en] of Object.entries(o.profNames as Record<string, string>)) if (!origin.profNames[id] && dict[en]) origin.profNames[id] = dict[en];
  for (const [id, en] of Object.entries(o.languages as Record<string, string>)) if (!origin.languages[id] && dict[en]) origin.languages[id] = dict[en];
  // Наш перевод названий Tome of Heroes / Open5e Originals — только для их записей, поверх общего словаря.
  if (ed === '2014' && existsSync(MANUAL_EXTRA)) {
    const x: Record<string, Record<string, string>> = JSON.parse(readFileSync(MANUAL_EXTRA, 'utf8'));
    const isExtra = (id: string) => /^(toh|open5e)_/.test(id);
    const missing: string[] = [];
    const tr = (sec: string, en: string, has?: unknown) => x[sec]?.[en] ?? (has ? undefined : (missing.push(`${sec}: ${en}`), undefined));
    for (const [kind, list] of [['features', core.features], ['subclasses', core.subclasses]] as const) {
      for (const e of list as { id: string; name: string }[]) {
        if (!isExtra(e.id)) continue;
        const ru = tr(kind, e.name, layer[kind][e.id]?.name);
        if (ru) layer[kind][e.id] = { ...(layer[kind][e.id] ?? {}), name: ru };
      }
    }
    for (const sec of ['species', 'subspecies', 'feats'] as const) {
      for (const e of o[sec] as { id: string; name: string }[]) if (isExtra(e.id)) { const ru = tr(sec, e.name, origin[sec][e.id]); if (ru) origin[sec][e.id] = ru; }
    }
    for (const [id, t] of Object.entries(o.traits as Record<string, { name: string }>)) if (isExtra(id)) { const ru = tr('traits', t.name, origin.traits[id]); if (ru) origin.traits[id] = ru; }
    for (const b of o.backgrounds as Json[]) {
      if (!isExtra(b.id)) continue;
      const name = tr('backgrounds', b.name), feature = b.feature ? tr('backgroundFeatures', b.feature.name) : undefined;
      if (name) origin.backgrounds[b.id] = { name, ...(feature ? { feature } : {}) };
    }
    for (const [id, en] of [...Object.entries(o.languages), ...Object.entries(o.profNames)] as [string, string][]) {
      if (x.languages?.[en]) (id in o.languages ? origin.languages : origin.profNames)[id] ??= x.languages[en];
    }
    if (missing.length) console.warn(`ru-extra.json: нет перевода для ${missing.length}:\n  ${missing.join('\n  ')}`);
  }
  return layer;
}

// ——— Сборка ———

mkdirSync(OUT, { recursive: true });
const source = readFileSync(join(RAW, 'SOURCE'), 'utf8').trim();
for (const ed of ['2014', '2024'] as const) {
  const sp = spells(ed);
  const extra = ed === '2014' ? extraSubclasses() : { subclasses: [], features: [] };
  const og = origins(ed, new Set(sp.map((s) => s.id)));
  if (ed === '2014') {
    const x = extraOrigins(new Set(og.species.map((s: Json) => s.id)), og.languages);
    for (const s of og.species) if (x.extraSubsOfSrd[s.id]) s.subs.push(...x.extraSubsOfSrd[s.id]!);
    og.species.push(...x.species);
    og.subspecies.push(...x.subspecies);
    Object.assign(og.traits, x.traits);
    og.backgrounds.push(...x.backgrounds);
    og.feats.push(...x.feats);
    for (const [n, id] of Object.entries(EXTRA_LANGS)) og.languages[id] ??= n;
    for (const [id, n] of Object.entries(x.profNames)) og.profNames[id] ??= n;
  }
  const core = { subclasses: [...subclasses(ed), ...extra.subclasses], features: [...features(ed), ...extra.features], spells: sp, items: items(ed), origins: og };
  const conditions = Object.fromEntries(read(ed, 'en', 'Conditions').map((x) => [x.index, { name: x.name, text: text(x.desc ?? x.description) }]));
  const startEquip = startEquipment(ed, new Set(core.items.map((i: Json) => i.id)));
  const data = { edition: ed, source, ...core, startEquip, conditions, damageTypes: Object.fromEntries(read(ed, 'en', 'Damage-Types').map((d) => [d.index, d.name.toLowerCase()])), schools: Object.fromEntries(read(ed, 'en', 'Magic-Schools').map((d) => [d.index, d.name])), mastery: Object.fromEntries(read(ed, 'en', 'Weapon-Mastery-Properties').map((d) => [d.index, d.name])) };
  writeFileSync(join(OUT, `${ed}.json`), JSON.stringify(data));
  const ru = ruLayer(ed, core);
  writeFileSync(join(OUT, `${ed}.ru.json`), JSON.stringify(ru));
  const n = (o: object) => Object.keys(o).length;
  console.log(`${ed}: рас ${core.origins.species.length}, подрас ${core.origins.subspecies.length}, предысторий ${core.origins.backgrounds.length}, черт ${core.origins.feats.length}; ru: рас ${n(ru.origins.species)}, черт рас ${n(ru.origins.traits)}/${n(core.origins.traits)}, владений ${n(ru.origins.profNames)}/${n(core.origins.profNames)}; умений ${core.features.length}, подклассов ${core.subclasses.length}, заклинаний ${core.spells.length}, предметов ${core.items.length}; ru: заклинаний ${n(ru.spells)}, предметов ${n(ru.items)}, умений ${n(ru.features)}`);
}
