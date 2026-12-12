import { CLASS_CATALOG, type ClassKey } from '../content/classes';
import type { Srd } from '../content/srd';
import type { Ability, Character, CharacterClass, Edition } from '../model/schema';
import { classSpellCounts, maxSpellLevel, spellIds, withExpanded, type SpellPick } from './creationSpells';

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
  return out;
}
