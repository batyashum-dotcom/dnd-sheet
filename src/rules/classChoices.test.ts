import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import type { ClassKey } from '../content/classes';
import type { Character } from '../model/schema';
import { newItem } from '../model/factory';
import { buildCharacter, creationClassChoices, newDraft, type CreationDraft } from './creation';
import { deriveSheet } from './derive';
import { applyLevelUp, previewLevelUp, type LevelUpChoice } from './levelup';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);
const scores = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
const draft = (ed: '2014' | '2024', key: ClassKey, level: number, extra: Partial<CreationDraft> = {}): CreationDraft =>
  ({ ...newDraft(ed), scores, level, cls: { kind: 'catalog', key }, speciesId: 'human', ...extra });
const ch = (c: Character, extra: Partial<LevelUpChoice> = {}): LevelUpChoice =>
  ({ target: { kind: 'existing', classId: c.classes[0]!.id }, hp: { mode: 'average' }, addProficiencies: false, ...extra });

describe('боевой стиль', () => {
  it('воин 2014 при создании: Оборона даёт +1 КД в доспехе', () => {
    const d = draft('2014', 'fighter', 1);
    const [g] = creationClassChoices(d, srd14);
    expect(g!.options[0]).toMatchObject({ kind: 'fightingStyle' });
    const c = buildCharacter({ ...d, classPicks: { 1: { style: 'defense' } }, }, srd14, 'ru');
    expect(c.features.some((f) => f.entry.name.ru === 'Боевой стиль: Оборона')).toBe(true);
    expect(c.modifiers.find((m) => m.target === 'ac')).toMatchObject({ value: 1, when: 'armored' });
  });

  it('паладин 2024, 1 → 2: Стрельба — черта SRD, +2 к дальнобойным атакам', () => {
    const c = buildCharacter(draft('2024', 'paladin', 1), srd24, 'ru');
    const p = previewLevelUp(c, ch(c), srd24);
    const style = p.classChoices.find((o) => o.kind === 'fightingStyle')!;
    expect(style.kind === 'fightingStyle' && style.options.map((s) => s.id)).toEqual(['archery', 'defense', 'great-weapon-fighting', 'two-weapon-fighting']);
    const next = applyLevelUp(c, ch(c, { classPicks: { style: 'archery' } }), 'ru', srd24);
    expect(next.features.find((f) => f.entry.ref?.id === 'feat:archery')).toMatchObject({ origin: 'feat', level: 2 });
    const bow = { ...newItem('2024', 'weapon'), id: 'bow', location: 'equipped' as const, weapon: { category: 'simple' as const, kind: 'ranged' as const, damage: '1d6', damageType: 'piercing', properties: [], magicBonus: 0, proficient: true } };
    const withBow: Character = { ...next, inventory: [...next.inventory.filter((i) => !i.weapon), bow] };
    const sheet = deriveSheet(withBow);
    const atk = sheet.attacks.find((a) => a.itemId === 'bow')!;
    expect(atk.toHit.parts.some((x) => x.value === 2 && x.label.includes('Стрельба'))).toBe(true);
  });

  it('Чемпион 2014, 9 → 10: второй стиль, уже взятый не предлагается', () => {
    const c = buildCharacter({ ...draft('2014', 'fighter', 9, { subclassId: 'champion' }), classPicks: { 1: { style: 'defense' } } }, srd14, 'ru');
    const style = previewLevelUp(c, ch(c), srd14).classChoices.find((o) => o.kind === 'fightingStyle')!;
    expect(style.kind === 'fightingStyle' && style.options.map((s) => s.id)).not.toContain('defense');
  });
});

describe('компетентность', () => {
  it('плут 2014 при создании: два навыка с владением → компетентность', () => {
    const d = draft('2014', 'rogue', 1, { classSkills: ['stealth', 'perception', 'acrobatics', 'deception'] });
    const opts = creationClassChoices(d, srd14).flatMap((g) => g.options);
    const ex = opts.find((o) => o.kind === 'expertise')!;
    expect(ex.kind === 'expertise' && ex.options).toContain('stealth');
    const c = buildCharacter({ ...d, classPicks: { 1: { expertise: ['stealth', 'perception', 'athletics'] } } }, srd14, 'ru');
    expect(c.proficiencies.skills.stealth).toBe(2);
    expect(c.proficiencies.skills.perception).toBe(2);
    // Навык без владения не становится компетентным.
    expect(c.proficiencies.skills.athletics ?? 0).not.toBe(2);
  });

  it('волшебник 2024, 1 → 2: Учёный — только из своего списка', () => {
    const c = buildCharacter(draft('2024', 'wizard', 1, { classSkills: ['arcana', 'insight'] }), srd24, 'ru');
    const ex = previewLevelUp(c, ch(c), srd24).classChoices.find((o) => o.kind === 'expertise')!;
    expect(ex.kind === 'expertise' && ex.options).toEqual(['arcana']);
    const next = applyLevelUp(c, ch(c, { classPicks: { expertise: ['arcana'] } }), 'ru', srd24);
    expect(next.proficiencies.skills.arcana).toBe(2);
  });
});

describe('черта и эпический дар', () => {
  it('воин 2024, 3 → 4: черта SRD вместо увеличения характеристик', () => {
    const c = buildCharacter(draft('2024', 'fighter', 3), srd24, 'ru');
    const p = previewLevelUp(c, ch(c), srd24);
    expect(p.feats.map((f) => f.id)).toContain('grappler');
    expect(p.feats.some((f) => f.type === 'epic-boon' || f.id === 'ability-score-improvement')).toBe(false);
    const next = applyLevelUp(c, ch(c, { asi: { mode: 'feat', name: '', featId: 'grappler' } }), 'ru', srd24);
    expect(next.features.find((f) => f.entry.ref?.id === 'feat:grappler')).toMatchObject({ origin: 'feat', level: 4 });
  });

  it('2024, 18 → 19: эпический дар', () => {
    const c = buildCharacter(draft('2024', 'wizard', 18), srd24, 'ru');
    const p = previewLevelUp(c, ch(c), srd24);
    expect(p.boons.length).toBeGreaterThan(0);
    const next = applyLevelUp(c, ch(c, { epicBoonId: 'boon-of-fate' }), 'ru', srd24);
    expect(next.features.some((f) => f.entry.ref?.id === 'feat:boon-of-fate')).toBe(true);
  });
});
