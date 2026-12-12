import type { Edition, Item, SpellEntry } from '../../model/schema';
import { spellFromSrd, type Srd, type SrdItem } from './index';

/**
 * Заклинания магических предметов SRD: что можно сотворить из предмета и как.
 * use: 'will' — по желанию; 'dawn' — раз до рассвета (отметка «без ячейки», восстанавливается
 * на длинном отдыхе); число — сколько зарядов предмета тратит сотворение.
 * Предметы со случайным набором (Ожерелье молитвенных бусин, Жезл чудес…) не описаны.
 */
type Use = 'will' | 'dawn' | number;
interface Def { id: string; use: Use; ed?: Edition; at?: number }
interface ItemDef { charges?: number | Record<Edition, number>; spells: Def[] }

const will = (...ids: string[]): Def[] => ids.map((id) => ({ id, use: 'will' }));
const dawn = (id: string, ed?: Edition): Def => ({ id, use: 'dawn', ...(ed ? { ed } : {}) });
const ch = (id: string, cost: number, extra: Partial<Def> = {}): Def => ({ id, use: cost, ...extra });

export const ITEM_SPELLS: Record<string, ItemDef> = {
  'amulet-of-the-planes': { spells: will('plane-shift') },
  'boots-of-levitation': { spells: will('levitate') },
  'cape-of-the-mountebank': { spells: [dawn('dimension-door')] },
  'chime-of-opening': { charges: 10, spells: [ch('knock', 1, { ed: '2024' })] },
  'circlet-of-blasting': { spells: [dawn('scorching-ray')] },
  'cloak-of-arachnida': { spells: [dawn('web')] },
  'cloak-of-the-bat': { spells: [dawn('polymorph')] },
  'crystal-ball': { spells: will('scrying') },
  'crystal-ball-of-mind-reading': { spells: will('scrying', 'detect-thoughts') },
  'crystal-ball-of-telepathy': { spells: [...will('scrying'), dawn('suggestion')] },
  'crystal-ball-of-true-seeing': { spells: will('scrying') },
  'cube-of-force': { charges: 10, spells: [ch('mage-armor', 1), ch('shield', 1), ch('tiny-hut', 3), ch('private-sanctum', 4), ch('resilient-sphere', 4), ch('wall-of-force', 5)].map((d) => ({ ...d, ed: '2024' as const })) },
  'eyes-of-charming': { charges: 3, spells: [ch('charm-person', 1)] },
  'hat-of-disguise': { spells: will('disguise-self') },
  'helm-of-comprehending-languages': { spells: will('comprehend-languages') },
  'helm-of-telepathy': { spells: [{ id: 'detect-thoughts', use: 'will', ed: '2014' }, dawn('detect-thoughts', '2024'), dawn('suggestion')] },
  'helm-of-teleportation': { charges: 3, spells: [ch('teleport', 1)] },
  'medallion-of-thoughts': { charges: { 2014: 3, 2024: 5 }, spells: [ch('detect-thoughts', 1)] },
  'ring-of-animal-influence': { charges: 3, spells: [ch('animal-friendship', 1), ch('fear', 1), ch('speak-with-animals', 1)] },
  'ring-of-jumping': { spells: will('jump') },
  'ring-of-shooting-stars': { charges: 6, spells: [...will('dancing-lights', 'light'), ch('faerie-fire', 1)] },
  'ring-of-telekinesis': { spells: will('telekinesis') },
  'ring-of-water-walking': { spells: [{ id: 'water-walk', use: 'will', ed: '2024' }] },
  'robe-of-stars': { charges: 6, spells: [ch('magic-missile', 1, { at: 5 })] },
  'rod-of-alertness': { spells: will('detect-evil-and-good', 'detect-magic', 'detect-poison-and-disease', 'see-invisibility') },
  'sending-stones': { spells: [dawn('sending')] },
  'staff-of-charming': { charges: 10, spells: [ch('charm-person', 1), ch('command', 1), ch('comprehend-languages', 1)] },
  'staff-of-fire': { charges: 10, spells: [ch('burning-hands', 1), ch('fireball', 3), ch('wall-of-fire', 4)] },
  'staff-of-frost': { charges: 10, spells: [ch('fog-cloud', 1), ch('ice-storm', 4), ch('wall-of-ice', 4), ch('cone-of-cold', 5)] },
  'staff-of-healing': { charges: 10, spells: [ch('cure-wounds', 1), ch('lesser-restoration', 2), ch('mass-cure-wounds', 5)] },
  'staff-of-power': { charges: 20, spells: [ch('magic-missile', 1), ch('ray-of-enfeeblement', 1), ch('levitate', 2), ch('fireball', 5, { at: 5 }), ch('lightning-bolt', 5, { at: 5 }), ch('cone-of-cold', 5), ch('hold-monster', 5), ch('wall-of-force', 5), ch('globe-of-invulnerability', 6)] },
  'staff-of-swarming-insects': { charges: 10, spells: [ch('giant-insect', 4), ch('insect-plague', 5)] },
  'staff-of-the-magi': {
    charges: 50,
    spells: [
      ...will('arcane-lock', 'detect-magic', 'enlarge-reduce', 'light', 'mage-hand', 'protection-from-evil-and-good'),
      ch('flaming-sphere', 2), ch('invisibility', 2), ch('knock', 2), ch('web', 2), ch('dispel-magic', 3), ch('ice-storm', 4), ch('wall-of-fire', 4),
      ch('passwall', 5), ch('telekinesis', 5), ch('conjure-elemental', 7), ch('fireball', 7, { at: 7 }), ch('lightning-bolt', 7, { at: 7 }), ch('plane-shift', 7),
    ],
  },
  'staff-of-the-woodlands': {
    charges: { 2014: 10, 2024: 6 },
    spells: [ch('animal-friendship', 1), ch('speak-with-animals', 1), ch('barkskin', 2), ch('locate-animals-or-plants', 2),
      { id: 'pass-without-trace', use: 'will', ed: '2014' }, ch('pass-without-trace', 2, { ed: '2024' }),
      ch('speak-with-plants', 3), ch('awaken', 5), ch('wall-of-thorns', 6)],
  },
  'trident-of-fish-command': { charges: 3, spells: [ch('dominate-beast', 1)] },
  'wand-of-binding': { charges: 7, spells: [ch('hold-person', 2), ch('hold-monster', 5)] },
  'wand-of-fear': { charges: 7, spells: [ch('command', 1), ch('fear', 3, { ed: '2024' })] },
  'wand-of-fireballs': { charges: 7, spells: [ch('fireball', 1)] },
  'wand-of-lightning-bolts': { charges: 7, spells: [ch('lightning-bolt', 1)] },
  'wand-of-magic-detection': { charges: 3, spells: [ch('detect-magic', 1)] },
  'wand-of-magic-missiles': { charges: 7, spells: [ch('magic-missile', 1)] },
  'wand-of-polymorph': { charges: 7, spells: [ch('polymorph', 1)] },
  'wand-of-web': { charges: 7, spells: [ch('web', 1)] },
  'wind-fan': { spells: [dawn('gust-of-wind')] },
};

const keyOf = (id: string) => id.replace(/^magic-/, '');

/** Описание предмета в таблице (только для его редакции). */
export function itemSpellDef(srd: Srd, itemId: string): { charges?: number; spells: Def[] } | undefined {
  const def = ITEM_SPELLS[keyOf(itemId)];
  if (!def) return undefined;
  const spells = def.spells.filter((d) => (!d.ed || d.ed === srd.edition) && srd.byId.spells.has(d.id));
  if (!spells.length) return undefined;
  const charges = typeof def.charges === 'number' ? def.charges : def.charges?.[srd.edition];
  return { ...(charges ? { charges } : {}), spells };
}

/** Сл спасброска и бонус атаки, указанные в описании предмета («save DC 15», «+5 to hit»). */
function fixedNumbers(text: string | undefined): { dc?: number; attack?: number } {
  if (!text) return {};
  const dc = /save DC (\d+)/i.exec(text)?.[1];
  const atk = /\(\+(\d+) to hit\)|attack bonus of \+(\d+)/i.exec(text);
  const attack = atk?.[1] ?? atk?.[2];
  return { ...(dc ? { dc: Number(dc) } : {}), ...(attack ? { attack: Number(attack) } : {}) };
}

/**
 * Заклинания предмета для листа: привязаны к item.id, всегда «подготовлены»;
 * «раз до рассвета» — отметка без ячейки (восстанавливается на длинном отдыхе).
 */
export function itemSpells(srd: Srd, i: SrdItem, item: Item, lang: 'ru' | 'en'): SpellEntry[] {
  const def = itemSpellDef(srd, i.id);
  if (!def) return [];
  const fixed = fixedNumbers(i.text?.en);
  const from = item.entry.name[lang] ?? item.entry.name.en ?? item.entry.name.ru ?? '';
  return def.spells.map((d) => {
    const spell = srd.byId.spells.get(d.id)!;
    return {
      ...spellFromSrd(srd, spell),
      prepared: true,
      alwaysPrepared: true,
      item: { id: item.id, ...(typeof d.use === 'number' ? { cost: d.use } : {}), ...fixed, ...(d.at ? { castLevel: d.at } : {}) },
      ...(d.use === 'dawn' ? { freeUses: { max: '1', used: 0, recharge: 'long' as const, ...(from ? { from } : {}) } } : {}),
    };
  });
}

/**
 * Сколько зарядов предмет восполняет на рассвете/закате, по тексту SRD:
 * «regains 1d6 + 1 expended charges daily at dawn» → '1d6+1'; «regains all expended charges» → 'all'.
 */
export function itemRegain(text: string | undefined): string | undefined {
  if (!text) return undefined;
  if (/regains? all (?:of its )?expended charges/i.test(text)) return 'all';
  const m = /(\d+d\d+(?:\s*\+\s*\d+)?)\s+(?:expended charges|removed stars|charges)/i.exec(text);
  return m ? m[1]!.replace(/\s+/g, '') : undefined;
}

/** Заряды предмета по таблице (если в предмете их ещё нет). */
export function itemCharges(srd: Srd, i: SrdItem): Item['charges'] {
  const n = itemSpellDef(srd, i.id)?.charges;
  const regain = itemRegain(i.text?.en);
  return n ? { max: n, used: 0, ...(regain ? { regain } : {}) } : undefined;
}
