import type { Srd, SrdSpell, SrdSubspecies } from '../content/srd';
import type { Character, SpellEntry } from '../model/schema';
import { spellFromSrd } from '../content/srd';
import { FIXED_TRAIT_SPELLS } from './creationSpells';

/**
 * Заклинания расы по уровню персонажа: линии эльфов, наследия тифлингов и гномов 2024
 * (на 1, 3 и 5-м уровне), Адское наследие тифлинга 2014 (3-й и 5-й). Их добавляет мастер
 * создания и — по мере роста — мастер повышения уровня.
 */

export interface SpeciesSpell {
  spell: SrdSpell;
  /** Сколько раз без ячейки (длинный отдых); нет — обычный заговор. */
  uses?: string;
  /** Уровень персонажа, с которого положено. */
  level: number;
}

/**
 * Подраса/линия персонажа. Новые персонажи хранят её ссылкой; у созданных раньше —
 * угадываем по чертам и заклинаниям, которые она уже дала.
 */
export function subspeciesOfCharacter(c: Character, srd: Srd): SrdSubspecies | undefined {
  const spId = c.info.species?.ref?.id;
  if (!spId) return undefined;
  const subs = srd.origins.subspecies.filter((s) => s.parent === spId);
  const stored = c.info.subspecies?.ref?.id;
  if (stored) return subs.find((s) => s.id === stored);
  const traitRefs = new Set(c.features.map((f) => f.entry.ref?.id).filter(Boolean));
  const spellRefs = new Set(c.spells.map((s) => s.entry.ref?.id).filter(Boolean));
  let best: SrdSubspecies | undefined;
  let bestScore = 0;
  for (const s of subs) {
    const shared = new Set(subs.filter((o) => o !== s).flatMap((o) => o.traits.map((t) => t.id)));
    // Считаем только отличительные черты: общая для всех линий не помогает выбрать.
    const score = s.traits.filter((t) => !shared.has(t.id)).filter((t) => {
      const tr = srd.origins.traits[t.id];
      return tr?.spell ? spellRefs.has(tr.spell) : traitRefs.has(`trait:${t.id}`);
    }).length;
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return best;
}

/** Все заклинания, которые раса даёт персонажу до уровня level включительно. */
export function speciesSpellsUpTo(c: Character, srd: Srd, level: number): SpeciesSpell[] {
  const spId = c.info.species?.ref?.id;
  if (!spId || c.info.species?.ref?.source !== srd.source) return [];
  const sp = srd.origins.species.find((s) => s.id === spId);
  if (!sp) return [];
  const sub = subspeciesOfCharacter(c, srd);
  const traits: { id: string; level: number }[] = [
    ...sp.traits.map((id) => ({ id, level: 1 })),
    ...(sub?.traits ?? []),
  ];
  const out: SpeciesSpell[] = [];
  const add = (sid: string, at: number, uses?: string) => {
    const spell = srd.byId.spells.get(sid);
    if (!spell || at > level || out.some((x) => x.spell.id === sid)) return;
    const free = uses ?? (spell.level > 0 ? '1' : undefined);
    out.push({ spell, level: at, ...(free ? { uses: free } : {}) });
  };
  for (const t of traits) {
    const tr = srd.origins.traits[t.id];
    if (tr?.spell) add(tr.spell, t.level);
    for (const f of FIXED_TRAIT_SPELLS[t.id] ?? []) add(f.id, Math.max(t.level, f.level ?? 1), f.uses);
  }
  return out;
}

/** Заклинания расы, положенные на этом уровне, которых у персонажа ещё нет. */
export function missingSpeciesSpells(c: Character, srd: Srd, level: number): SpeciesSpell[] {
  const have = new Set(c.spells.map((s) => s.entry.ref?.id).filter(Boolean));
  return speciesSpellsUpTo(c, srd, level).filter((x) => !have.has(x.spell.id));
}

/** Запись заклинания расы для листа: всегда подготовлено, с 1-го круга — раз без ячейки. */
export function speciesSpellEntry(srd: Srd, x: SpeciesSpell, from?: string): SpellEntry {
  return {
    ...spellFromSrd(srd, x.spell), prepared: true, alwaysPrepared: true,
    ...(x.uses ? { freeUses: { max: x.uses, used: 0, recharge: 'long' as const, ...(from ? { from } : {}) } } : {}),
  };
}
