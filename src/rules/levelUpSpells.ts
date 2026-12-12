import { CLASS_CATALOG, type ClassKey } from '../content/classes';
import type { Srd } from '../content/srd';
import type { Ability, Character, CharacterClass, Edition, SpellEntry } from '../model/schema';
import { ARCANUM_LEVELS, arcanumPick, classSpellCounts, maxSpellLevel, spellIds, withExpanded, type SpellPick } from './creationSpells';

/**
 * Новые заклинания класса при повышении уровня (PHB 2014/2024): заговоры и известные/подготовленные
 * заклинания по таблицам класса, волшебнику — 2 заклинания в книгу. Считаем от того, что уже есть
 * в листе: если заклинаний меньше, чем было положено раньше, — предлагаем только прибавку уровня.
 */

/** Заклинания этого класса в листе (без заклинаний расы, черт и предметов). */
export function classSpellsOf(c: Character, cl: Pick<CharacterClass, 'id'>) {
  const single = c.classes.length <= 1;
  return c.spells.filter((s) => !s.item && !s.alwaysPrepared && !s.freeUses && (s.classId === cl.id || (single && !s.classId)));
}

export function levelUpSpellPicks(
  c: Character, cl: Pick<CharacterClass, 'id' | 'entry'>, key: ClassKey | undefined, edition: Edition,
  newLevel: number, scores: Record<Ability, number>, srd: Srd | undefined, lang: 'ru' | 'en' = 'ru', subclassId?: string,
): SpellPick[] {
  if (!key || !srd || srd.edition !== edition) return [];
  const def = CLASS_CATALOG[edition].find((x) => x.key === key);
  if (!def?.spellcasting) return [];
  const after = classSpellCounts(key, edition, newLevel, scores);
  const before = newLevel > 1 ? classSpellCounts(key, edition, newLevel - 1, scores) : { cantrips: 0, spells: 0 };
  const mine = classSpellsOf(c, cl);
  const haveCantrips = mine.filter((s) => s.level === 0).length;
  const haveSpells = mine.filter((s) => s.level > 0).length;
  const known = new Set(c.spells.map((s) => s.entry.ref?.id).filter(Boolean));
  const fresh = (ids: string[]) => ids.filter((id) => !known.has(id));

  const out: SpellPick[] = [];
  const nC = Math.max(0, after.cantrips - Math.max(haveCantrips, before.cantrips));
  if (nC > 0) {
    out.push({ key: 'lvl:cantrips', source: 'class', label: def.name, cantrips: true, maxLevel: 0, choose: nC, lists: [key], from: fresh(spellIds(srd, [key], true, 0, lang)) });
  }
  const maxLevel = maxSpellLevel(key, edition, newLevel);
  const nS = Math.max(0, after.spells - Math.max(haveSpells, before.spells));
  if (nS > 0 && maxLevel > 0) {
    out.push({
      key: 'lvl:spells', source: 'class', label: def.name, cantrips: false, maxLevel, choose: nS, lists: [key],
      from: fresh(withExpanded(srd, spellIds(srd, [key], false, maxLevel, lang), subclassId, maxLevel)),
      ...(after.prepared !== undefined ? { prepared: after.prepared } : {}),
    });
  }
  // Колдун 11/13/15/17: Таинственный арканум (если такого круга у колдуна ещё нет).
  const circle = key === 'warlock' ? ARCANUM_LEVELS[newLevel] : undefined;
  if (circle) {
    const single = c.classes.length <= 1;
    const has = c.spells.some((s) => s.level === circle && !s.item && (s.classId === cl.id || (single && !s.classId)));
    if (!has) {
      const p = arcanumPick(srd, 'lvl:arcanum', circle, lang);
      out.push({ ...p, from: fresh(p.from) });
    }
  }
  return out;
}

/**
 * Замена при повышении уровня (PHB/SRD): известное заклинание — 2014 бард, чародей, колдун, следопыт;
 * 2024 бард, чародей, колдун. Заговор — только 2024: бард, жрец, друид, чародей, колдун.
 * (Паладин и следопыт 2024, волшебник меняют заклинания после длинного отдыха.)
 */
const SWAP_SPELL: Record<Edition, ClassKey[]> = { 2014: ['bard', 'sorcerer', 'warlock', 'ranger'], 2024: ['bard', 'sorcerer', 'warlock'] };
const SWAP_CANTRIP: Record<Edition, ClassKey[]> = { 2014: [], 2024: ['bard', 'cleric', 'druid', 'sorcerer', 'warlock'] };

export type SwapKind = 'cantrip' | 'spell';
export interface SpellSwapOption {
  kind: SwapKind;
  /** Что можно убрать: заклинания класса в листе. */
  known: SpellEntry[];
  /** На что заменить: id SRD (без уже известных). */
  from: string[];
}

export function levelUpSwaps(
  c: Character, cl: Pick<CharacterClass, 'id'>, key: ClassKey | undefined, edition: Edition,
  newLevel: number, srd: Srd | undefined, lang: 'ru' | 'en' = 'ru', subclassId?: string,
): SpellSwapOption[] {
  if (!key || !srd || srd.edition !== edition || newLevel < 2) return [];
  const mine = classSpellsOf(c, cl);
  const known = new Set(c.spells.map((s) => s.entry.ref?.id).filter(Boolean));
  const out: SpellSwapOption[] = [];
  if (SWAP_CANTRIP[edition].includes(key)) {
    const k = mine.filter((s) => s.level === 0);
    if (k.length) out.push({ kind: 'cantrip', known: k, from: spellIds(srd, [key], true, 0, lang).filter((id) => !known.has(id)) });
  }
  const maxLevel = maxSpellLevel(key, edition, newLevel);
  if (SWAP_SPELL[edition].includes(key) && maxLevel > 0) {
    const k = mine.filter((s) => s.level > 0);
    if (k.length) out.push({ kind: 'spell', known: k, from: withExpanded(srd, spellIds(srd, [key], false, maxLevel, lang), subclassId, maxLevel).filter((id) => !known.has(id)) });
  }
  return out;
}
