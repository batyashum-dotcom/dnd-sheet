import { newId } from '../../model/factory';
import { Modifier, type Item, type Localized, type SpellEntry } from '../../model/schema';
import { itemCharges, itemSpells } from './itemSpells';
import { itemFromSrd, type Srd, type SrdItem } from './index';

/**
 * Магические предметы из справочника (§4.11): эффекты, которые лист
 * может посчитать сам. Они становятся модификаторами с источником-предметом
 * и действуют, только пока предмет надет (и настроен, если нужно).
 * Остальное (преимущества, заряды, заклинания) — в описании предмета.
 */

type Fx = Pick<Modifier, 'target' | 'kind' | 'value'> & Partial<Pick<Modifier, 'max' | 'when'>>;
export interface MagicVariant { id: string; name: Localized; fx: Fx[] }

const add = (target: string, value: number, extra: Partial<Fx> = {}): Fx => ({ target, kind: 'add', value, ...extra });
const atLeast = (target: string, value: number): Fx => ({ target, kind: 'atLeast', value });
const PROTECTION = [add('ac', 1), add('save.all', 1)];
const ioun = (a: string): Fx[] => [add(`ability.${a}`, 2, { max: 20 })];

/** Эффекты по id предмета SRD (без префикса 'magic-'); одинаковы в 2014 и 2024, если не сказано иное. */
const EFFECTS: Record<string, Fx[]> = {
  'amulet-of-health': [atLeast('ability.con', 19)],
  'gauntlets-of-ogre-power': [atLeast('ability.str', 19)],
  'headband-of-intellect': [atLeast('ability.int', 19)],
  'belt-of-giant-strength-hill': [atLeast('ability.str', 21)],
  'belt-of-giant-strength-stone': [atLeast('ability.str', 23)],
  'belt-of-giant-strength-frost': [atLeast('ability.str', 23)],
  'belt-of-giant-strength-fire': [atLeast('ability.str', 25)],
  'belt-of-giant-strength-cloud': [atLeast('ability.str', 27)],
  'belt-of-giant-strength-storm': [atLeast('ability.str', 29)],
  'cloak-of-protection': PROTECTION,
  'ring-of-protection': PROTECTION,
  'bracers-of-defense': [add('ac', 2, { when: 'noArmorNoShield' })],
  'stone-of-good-luck-luckstone': [add('check.all', 1), add('save.all', 1)],
  'luck-blade': [add('save.all', 1)],
  // «Если нет доспеха, базовый КД 15 + Лов» — это +5 к варианту «без доспеха».
  'robe-of-the-archmagi': [add('ac', 5, { when: 'noArmor' }), add('spell.dc', 2), add('spell.attack', 2)],
  'staff-of-power': [add('ac', 2), add('save.all', 2), add('spell.attack', 2)],
  'staff-of-the-magi': [add('spell.attack', 2)],
  'wand-of-the-war-mage-1': [add('spell.attack', 1)],
  'wand-of-the-war-mage-2': [add('spell.attack', 2)],
  'wand-of-the-war-mage-3': [add('spell.attack', 3)],
  'boots-of-striding-and-springing': [atLeast('speed.walk', 30)],
  'ring-of-swimming': [atLeast('speed.swim', 40)],
  'cloak-of-the-manta-ray': [atLeast('speed.swim', 60)],
  'ioun-stone-of-agility': ioun('dex'),
  'ioun-stone-of-fortitude': ioun('con'),
  'ioun-stone-of-insight': ioun('wis'),
  'ioun-stone-of-intellect': ioun('int'),
  'ioun-stone-of-leadership': ioun('cha'),
  'ioun-stone-of-strength': ioun('str'),
  'ioun-stone-of-protection': [add('ac', 1)],
};

const V = (id: string, en: string, ru: string, fx: Fx[]): MagicVariant => ({ id, name: { en, ru }, fx });
/** Предметы 2024, где разновидность выбирается (в 2014 это отдельные предметы). */
const VARIANTS: Record<string, MagicVariant[]> = {
  'belt-of-giant-strength': [
    V('hill', 'hill', 'холмового великана', [atLeast('ability.str', 21)]),
    V('frost', 'frost or stone', 'ледяного или каменного великана', [atLeast('ability.str', 23)]),
    V('fire', 'fire', 'огненного великана', [atLeast('ability.str', 25)]),
    V('cloud', 'cloud', 'облачного великана', [atLeast('ability.str', 27)]),
    V('storm', 'storm', 'штормового великана', [atLeast('ability.str', 29)]),
  ],
  'ioun-stone': [
    V('agility', 'Agility', 'ловкости', ioun('dex')),
    V('fortitude', 'Fortitude', 'стойкости', ioun('con')),
    V('insight', 'Insight', 'проницательности', ioun('wis')),
    V('intellect', 'Intellect', 'интеллекта', ioun('int')),
    V('leadership', 'Leadership', 'лидерства', ioun('cha')),
    V('strength', 'Strength', 'силы', ioun('str')),
    V('protection', 'Protection', 'защиты', [add('ac', 1)]),
    V('other', 'other type', 'другой вид', []),
  ],
};

/** Посохи — магические боевые посохи с бонусом к атаке и урону. */
const STAFF_WEAPON = ['staff-of-power', 'staff-of-striking', 'staff-of-the-magi', 'staff-of-the-woodlands', 'staff-of-thunder-and-lightning'];
/** Бонус к КД в тексте есть, но он не постоянный (Защитник — переносимый, Щит ловли стрел — только от дальнобойных). */
const NO_INHERENT_AC = ['defender', 'arrow-catching-shield'];

const key = (i: SrdItem) => i.id.replace(/^magic-/, '');
const enText = (i: SrdItem) => i.text?.en ?? '';

export interface MagicPlan {
  /** Что за основа нужна: оружие, доспех или щит; null — не нужна. */
  base: 'weapon' | 'armor' | 'shield' | null;
  /** Подходящие основы (обычные оружие/доспехи из справочника). */
  bases: SrdItem[];
  bonus: number;
  variants: MagicVariant[];
  fx: Fx[];
}

/** Что нужно спросить у игрока и что предмет даст. */
export function magicPlan(srd: Srd, i: SrdItem): MagicPlan {
  const k = key(i);
  const text = enText(i);
  const first = text.split('\n')[0] ?? '';
  const paren = (first.match(/\(([^)]*)\)/)?.[1] ?? '').toLowerCase();
  const mundane = srd.items.filter((x) => !x.id.startsWith('magic-'));
  const ammo = /ammunition/i.test(i.name.en ?? '') || /ammunition|arrow/.test(paren);
  let base: MagicPlan['base'] = null;
  if (/^weapon\b/i.test(first) && !ammo) base = 'weapon';
  else if (/^armor\b/i.test(first)) base = paren.includes('shield') ? 'shield' : 'armor';

  const parts = paren.split(/,| or /).map((s) => s.replace(/\b(armor|any|except.*|but not.*|that deals.*)\b/g, '').trim()).filter(Boolean);
  const nm = (x: SrdItem) => (x.name.en ?? '').toLowerCase().replace(/ armor$/, '');
  let bases: SrdItem[] = [];
  if (base === 'shield') bases = mundane.filter((x) => x.armor?.category === 'shield');
  else if (base === 'armor') {
    const all = mundane.filter((x) => x.armor && x.armor.category !== 'shield');
    const cats = (['light', 'medium', 'heavy'] as const).filter((c) => paren.includes(c));
    bases = cats.length
      ? all.filter((x) => cats.includes(x.armor!.category as 'light') && !(/hide/.test(paren) && nm(x) === 'hide'))
      : all.filter((x) => parts.includes(nm(x)));
    if (!bases.length) bases = all;
  } else if (base === 'weapon') {
    const all = mundane.filter((x) => x.weapon);
    const named = all.filter((x) => parts.includes(nm(x)));
    const sword = (x: SrdItem) => /sword/.test(nm(x)) || ['scimitar', 'rapier'].includes(nm(x));
    if (named.length) bases = named;
    else if (/sword|axe/.test(paren)) bases = all.filter((x) => (/sword/.test(paren) && sword(x)) || (/axe/.test(paren) && /axe/.test(nm(x))));
    else if (/melee/.test(paren)) bases = all.filter((x) => x.weapon!.kind === 'melee');
    else bases = all;
    if (/slashing/.test(paren)) bases = bases.filter((x) => x.weapon!.damageType === 'slashing');
    if (!bases.length) bases = all;
  }

  const idBonus = Number(k.match(/^(?:weapon|armor|shield|ammunition)-(\d)$/)?.[1] ?? 0);
  const wBonus = Number(text.match(/\+(\d) bonus to attack (?:rolls )?and damage rolls/i)?.[1] ?? 0);
  const aBonus = NO_INHERENT_AC.includes(k) ? 0 : Number(text.match(/\+(\d) bonus to (?:AC|Armor Class)/i)?.[1] ?? 0);
  const bonus = idBonus || (base === 'weapon' || STAFF_WEAPON.includes(k) ? wBonus : base ? aBonus : 0);
  // Посох — боевой посох без выбора.
  if (STAFF_WEAPON.includes(k)) {
    const qs = mundane.find((x) => nm(x) === 'quarterstaff');
    if (qs) { base = 'weapon'; bases = [qs]; }
  }
  return { base, bases, bonus, variants: VARIANTS[k] ?? [], fx: EFFECTS[k] ?? [] };
}

/** Нужно ли спрашивать игрока (основа или разновидность). */
export const needsSetup = (p: MagicPlan) => (p.base !== null && p.bases.length > 1) || p.variants.length > 0;

const join = (a: Localized, b: Localized, fmt: (x: string, y: string) => string): Localized => ({
  en: fmt(a.en ?? a.ru ?? '', b.en ?? b.ru ?? ''),
  ru: fmt(a.ru ?? a.en ?? '', b.ru ?? b.en ?? ''),
});

/**
 * Предмет и его модификаторы. Основа даёт характеристики оружия/доспеха;
 * бонус «+N» — в бонус атаки оружия или в КД доспеха.
 */
export function buildMagicItem(srd: Srd, i: SrdItem, lang: 'ru' | 'en', choice: { baseId?: string; variantId?: string } = {}): { item: Item; modifiers: Modifier[]; spells: SpellEntry[] } {
  const plan = magicPlan(srd, i);
  const item = itemFromSrd(srd, i, lang);
  const baseItem = plan.base ? (plan.bases.find((b) => b.id === choice.baseId) ?? (plan.bases.length === 1 ? plan.bases[0] : undefined)) : undefined;
  const variant = plan.variants.find((v) => v.id === choice.variantId);

  if (baseItem) {
    const b = itemFromSrd(srd, baseItem, lang);
    item.weight = b.weight;
    if (b.weapon) item.weapon = { ...b.weapon, magicBonus: plan.bonus };
    if (b.armor) {
      item.armor = { ...b.armor, baseAC: b.armor.baseAC + plan.bonus };
      // Мифриловый доспех: без помехи Скрытности и требования Силы.
      if (key(i) === 'mithral-armor') { item.armor.stealthDisadvantage = false; delete item.armor.strRequirement; }
    }
    // «Длинный меч +1» для общих предметов, «Огненный язык (длинный меч)» — для именных.
    const generic = /^(weapon|armor|shield)-\d$/.test(key(i));
    item.entry.name = generic
      ? join(baseItem.name, { en: `+${plan.bonus}`, ru: `+${plan.bonus}` }, (x, y) => `${x} ${y}`)
      : join(i.name, baseItem.name, (x, y) => `${x} (${y.toLowerCase()})`);
  }
  if (variant) item.entry.name = join(i.name, variant.name, (x, y) => `${x} (${y})`);

  const label = item.entry.name[lang] ?? item.entry.name.en ?? item.entry.name.ru ?? '';
  const modifiers = [...plan.fx, ...(variant?.fx ?? [])].map((f) => Modifier.parse({ id: newId(), label, sourceId: item.id, ...f }));
  // Посохи, жезлы, кольца… — заряды и заклинания, которые из них сотворяются.
  if (!item.charges) { const charges = itemCharges(srd, i); if (charges) item.charges = charges; }
  return { item, modifiers, spells: itemSpells(srd, i, item, lang) };
}
