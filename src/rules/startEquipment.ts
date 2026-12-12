import type { Character, Item, Localized } from '../model/schema';
import { itemFromSrd, type Srd, type StartEntry, type StartGroup } from '../content/srd';

/**
 * Стартовое снаряжение (§4.1.1): наборы класса и предыстории из SRD.
 * В каждой группе выбирается вариант; «выбор из категории» (воинское оружие, святой символ…)
 * — конкретные предметы. Вариант «только золото» (2024) — тоже вариант группы.
 */

/** Выбор в группе: номер варианта и для категорий — выбранные id предметов (по номеру записи). */
export interface GroupPick { opt: number; picks?: Record<number, string[]> }
export type GroupPicks = Record<number, GroupPick>;

export interface StartEquipPicks {
  /** Выборы действуют, только пока класс и предыстория те же (сменили класс — выборы по умолчанию). */
  clsKey?: string;
  cls?: GroupPicks;
  bgKey?: string;
  bg?: GroupPicks;
  /** 2014: золото вместо снаряжения класса (сумма по броску из таблицы). */
  classGold?: number;
}

export function startGroups(srd: Srd | undefined, kind: 'classes' | 'backgrounds', key: string | undefined): StartGroup[] {
  return (key && srd?.startEquip[kind][key]) || [];
}

/** Названия категорий выбора (cat может быть «a|b» — из нескольких категорий). */
const CATS: Record<string, Localized> = {
  'simple-weapons': { ru: 'простое оружие', en: 'simple weapon' },
  'simple-melee-weapons': { ru: 'простое рукопашное оружие', en: 'simple melee weapon' },
  'martial-weapons': { ru: 'воинское оружие', en: 'martial weapon' },
  'martial-melee-weapons': { ru: 'воинское рукопашное оружие', en: 'martial melee weapon' },
  'holy-symbols': { ru: 'святой символ', en: 'holy symbol' },
  'arcane-foci': { ru: 'магическая фокусировка', en: 'arcane focus' },
  'druidic-foci': { ru: 'друидическая фокусировка', en: 'druidic focus' },
  'musical-instruments': { ru: 'музыкальный инструмент', en: 'musical instrument' },
  'artisans-tools': { ru: 'инструменты ремесленника', en: "artisan's tools" },
  'gaming-sets': { ru: 'игровой набор', en: 'gaming set' },
};
export function categoryName(cat: string, lang: 'ru' | 'en'): string {
  return cat.split('|').map((c) => CATS[c]?.[lang] ?? c).join(lang === 'ru' ? ' или ' : ' or ');
}

const isCat = (e: StartEntry): e is Extract<StartEntry, { cat: string }> => 'cat' in e;

/** Сколько выборов из категорий ещё не сделано. */
export function missingStartPicks(groups: StartGroup[], picks: GroupPicks = {}): number {
  let n = 0;
  groups.forEach((g, gi) => {
    const p = picks[gi] ?? { opt: 0 };
    g.options[p.opt]?.items.forEach((e, ei) => { if (isCat(e) && (p.picks?.[ei]?.length ?? 0) < e.choose) n++; });
  });
  return n;
}

/** Что даёт выбор: предметы (id × n) и золото. Невыбранные категории пропускаются. */
export function resolveStart(groups: StartGroup[], picks: GroupPicks = {}): { items: { id: string; n: number }[]; gp: number } {
  const items: { id: string; n: number }[] = [];
  let gp = 0;
  groups.forEach((g, gi) => {
    const p = picks[gi] ?? { opt: 0 };
    const o = g.options[p.opt] ?? g.options[0];
    if (!o) return;
    gp += o.gp ?? 0;
    o.items.forEach((e, ei) => {
      if (!isCat(e)) { items.push({ id: e.id, n: e.n }); return; }
      for (const id of (p.picks?.[ei] ?? []).slice(0, e.choose)) if (e.of.includes(id)) items.push({ id, n: 1 });
    });
  });
  return { items, gp };
}

/** Выборы для текущих класса и предыстории (чужие — сброшены). */
export function currentPicks(picks: StartEquipPicks, classKey: string | undefined, bgId: string | undefined): StartEquipPicks {
  const sameCls = picks.clsKey === classKey;
  return {
    clsKey: classKey, bgKey: bgId,
    ...(sameCls && picks.cls ? { cls: picks.cls } : {}),
    ...(sameCls && picks.classGold !== undefined ? { classGold: picks.classGold } : {}),
    ...(picks.bgKey === bgId && picks.bg ? { bg: picks.bg } : {}),
  };
}

/**
 * Положить снаряжение в инвентарь: одинаковые предметы складываются, доспех, щит и оружие —
 * сразу «надеты» (первый доспех и первый щит), остальное — при себе. Золото — в кошель.
 */
export function addStartEquipment(c: Character, srd: Srd, picks: StartEquipPicks, classKey: string | undefined, bgId: string | undefined, lang: 'ru' | 'en'): void {
  const p = currentPicks(picks, classKey, bgId);
  const cls = p.classGold !== undefined ? { items: [], gp: Math.max(0, Math.floor(p.classGold)) } : resolveStart(startGroups(srd, 'classes', classKey), p.cls);
  const bg = resolveStart(startGroups(srd, 'backgrounds', bgId), p.bg);
  const counts = new Map<string, number>();
  for (const x of [...cls.items, ...bg.items]) counts.set(x.id, (counts.get(x.id) ?? 0) + x.n);
  let armor = c.inventory.some((i) => i.location === 'equipped' && i.armor && i.armor.category !== 'shield');
  let shield = c.inventory.some((i) => i.location === 'equipped' && i.armor?.category === 'shield');
  for (const [id, n] of counts) {
    const s = srd.byId.items.get(id);
    if (!s) continue;
    const it: Item = { ...itemFromSrd(srd, s, lang), quantity: n };
    if (it.armor && it.armor.category !== 'shield' && !armor) { it.location = 'equipped'; armor = true; }
    else if (it.armor?.category === 'shield' && !shield) { it.location = 'equipped'; shield = true; }
    else if (it.weapon) it.location = 'equipped';
    c.inventory.push(it);
  }
  const gp = cls.gp + bg.gp;
  // Монеты — целые: дробная часть идёт серебром и медью.
  c.currency.gp += Math.floor(gp);
  const rest = Math.round((gp - Math.floor(gp)) * 100);
  c.currency.sp += Math.floor(rest / 10);
  c.currency.cp += rest % 10;
}
