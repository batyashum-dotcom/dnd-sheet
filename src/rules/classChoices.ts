import { classChoicesAt, FIGHTING_STYLES_2014, STYLE_EFFECTS, type ClassChoice } from '../content/classChoices';
import type { ClassKey } from '../content/classes';
import type { Srd, SrdFeat } from '../content/srd';
import { newId } from '../model/factory';
import { SKILLS, type Character, type Edition, type Feature, type Localized, type Modifier, type Skill } from '../model/schema';

/** Выбор класса на уровне с готовыми вариантами для мастера. */
export type ClassChoiceOption =
  | { kind: 'fightingStyle'; options: { id: string; name: Localized; text?: Localized }[] }
  | { kind: 'expertise'; choose: number; options: Skill[] };

/** Что выбрал игрок: стиль (id) и навыки для компетентности. */
export interface ClassPicks { style?: string; expertise?: string[] }

const pick = (l: Localized | undefined, lang: 'ru' | 'en') => l?.[lang] ?? l?.en ?? l?.ru ?? '';

/** Стили, которые у персонажа уже есть (по ссылке на черту 2024 или по названию 2014). */
function ownedStyles(c: Character, edition: Edition): Set<string> {
  const out = new Set<string>();
  for (const f of c.features) {
    const ref = f.entry.ref?.id;
    if (ref?.startsWith('feat:')) out.add(ref.slice(5));
    if (edition === '2014') {
      for (const s of FIGHTING_STYLES_2014) if (Object.values(f.entry.name).some((n) => n?.endsWith(`: ${s.name.ru}`) || n?.endsWith(`: ${s.name.en}`))) out.add(s.id);
    }
  }
  return out;
}

/** Варианты выборов класса на уровне классa level. */
export function classChoiceOptions(c: Character, srd: Srd | undefined, edition: Edition, key: ClassKey | undefined, level: number, subclassId?: string): ClassChoiceOption[] {
  const out: ClassChoiceOption[] = [];
  for (const ch of classChoicesAt(edition, key, level, subclassId)) {
    const o = toOption(c, srd, edition, ch);
    if (o) out.push(o);
  }
  return out;
}

function toOption(c: Character, srd: Srd | undefined, edition: Edition, ch: ClassChoice): ClassChoiceOption | undefined {
  if (ch.kind === 'expertise') {
    const options = SKILLS.filter((s) => c.proficiencies.skills[s] === 1 && (!ch.only || ch.only.includes(s)));
    return { kind: 'expertise', choose: ch.choose, options };
  }
  const owned = ownedStyles(c, edition);
  const ids = ch.options.filter((id) => !owned.has(id));
  if (edition === '2014') {
    return { kind: 'fightingStyle', options: FIGHTING_STYLES_2014.filter((s) => ids.includes(s.id)) };
  }
  if (!srd || srd.edition !== edition) return undefined;
  const feats = ids.map((id) => srd.origins.feats.find((f) => f.id === id)).filter((f): f is SrdFeat => Boolean(f));
  return { kind: 'fightingStyle', options: feats.map((f) => ({ id: f.id, name: f.name, text: f.text })) };
}

/**
 * Применить выбор: стиль — умение (2014) или черта (2024) с модификаторами, которые можно посчитать
 * (Стрельба +2 к дальнобойным атакам, Оборона +1 КД в доспехе); компетентность — навыки ×2.
 */
export function applyClassPicks(
  d: Character, options: ClassChoiceOption[], picks: ClassPicks | undefined, srd: Srd | undefined,
  edition: Edition, classId: string, charLevel: number, lang: 'ru' | 'en',
): void {
  if (!picks) return;
  for (const o of options) {
    if (o.kind === 'expertise') {
      const chosen = (picks.expertise ?? []).filter((s): s is Skill => o.options.includes(s as Skill)).slice(0, o.choose);
      for (const s of chosen) d.proficiencies.skills[s] = 2;
      continue;
    }
    const style = o.options.find((s) => s.id === picks.style);
    if (!style) continue;
    const title: Localized = { ru: 'Боевой стиль', en: 'Fighting Style' };
    const feature: Feature = edition === '2024' && srd
      ? { id: newId(), entry: { ref: { source: srd.source, id: `feat:${style.id}` }, edition, name: { ...style.name } }, origin: 'feat', classId, level: charLevel }
      : {
        id: newId(), origin: 'class', classId,
        entry: { edition, name: { ru: `${title.ru}: ${style.name.ru}`, en: `${title.en}: ${style.name.en}` }, ...(style.text ? { text: { ...style.text } } : {}) },
      };
    d.features.push(feature);
    const label = pick(feature.entry.name, lang);
    for (const fx of STYLE_EFFECTS[style.id] ?? []) {
      const m: Modifier = { id: newId(), target: fx.target, kind: 'add', value: fx.value, label, sourceId: feature.id, ...(fx.when ? { when: fx.when } : {}) };
      d.modifiers.push(m);
    }
  }
}

/** Не выбрано: сколько выборов класса пропущено (для подсказки). */
export function missingClassPicks(options: ClassChoiceOption[], picks: ClassPicks | undefined): number {
  let n = 0;
  for (const o of options) {
    if (o.kind === 'fightingStyle') { if (o.options.length && !o.options.some((s) => s.id === picks?.style)) n++; }
    else n += Math.max(0, Math.min(o.choose, o.options.length) - (picks?.expertise ?? []).filter((s) => o.options.includes(s as Skill)).length);
  }
  return n;
}

/** Черты SRD, которые можно взять вместо увеличения характеристик (и эпические дары на 19-м, 2024). */
export function featOptions(srd: Srd | undefined, edition: Edition, key: ClassKey | undefined, epic: boolean, c?: Character): SrdFeat[] {
  if (!srd || srd.edition !== edition) return [];
  const styles = key === 'fighter' || key === 'paladin' || key === 'ranger';
  // Черты SRD не берутся повторно: уже взятые (по ссылке) не предлагаем.
  const owned = new Set((c?.features ?? []).map((f) => f.entry.ref?.id).filter((id) => id?.startsWith('feat:')).map((id) => id!.slice(5)));
  return srd.origins.feats.filter((f) => {
    if (owned.has(f.id)) return false;
    if (f.id === 'ability-score-improvement') return false;
    if (f.type === 'epic-boon') return epic;
    if (f.type === 'fighting-style') return styles;
    return !epic;
  });
}
