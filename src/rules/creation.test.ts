import { describe, expect, it } from 'vitest';
import raw14 from '../content/srd/data/2014.json';
import ru14 from '../content/srd/data/2014.ru.json';
import raw24 from '../content/srd/data/2024.json';
import ru24 from '../content/srd/data/2024.ru.json';
import { buildSrd, type RawSrd, type RawSrdRu } from '../content/srd';
import { Character } from '../model/schema';
import {
  abilitiesComplete, buildCharacter, canRaise, classSkillOptions, finalScores, fixedSkills, missingChoices,
  newDraft, originBonuses, originChoices, originTraitIds, pointBuySpent, unusedStandard, type CreationDraft,
} from './creation';
import { deriveSheet } from './derive';

const srd14 = buildSrd(raw14 as unknown as RawSrd, ru14 as unknown as RawSrdRu);
const srd24 = buildSrd(raw24 as unknown as RawSrd, ru24 as unknown as RawSrdRu);

const standard = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };

describe('характеристики', () => {
  it('покупка очков: стоимость и предел 27', () => {
    expect(pointBuySpent({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })).toBe(0);
    expect(pointBuySpent({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 })).toBe(27);
    const full = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 };
    expect(canRaise(full, 'int')).toBe(false);
    expect(canRaise({ ...full, con: 14 }, 'int')).toBe(true);
    expect(canRaise({ ...full, str: 15 }, 'str')).toBe(false); // выше 15 нельзя
  });

  it('стандартный набор: каждое значение один раз', () => {
    const d = newDraft('2014');
    expect(unusedStandard(d.scores)).toEqual([15, 14, 13, 12, 10, 8]);
    expect(abilitiesComplete(d)).toBe(false);
    d.scores = { ...standard };
    expect(unusedStandard(d.scores)).toEqual([]);
    expect(abilitiesComplete(d)).toBe(true);
    d.scores = { ...standard, cha: 15 }; // 15 дважды, 8 не использовано
    expect(abilitiesComplete(d)).toBe(false);
  });
});

describe('происхождение 2014', () => {
  const draft = (patch: Partial<CreationDraft>): CreationDraft => ({ ...newDraft('2014'), scores: { ...standard }, ...patch });

  it('холмовой дварф: +2 Тел., +1 Мдр., скорость 25, черты', () => {
    const d = draft({ speciesId: 'dwarf', subspeciesId: 'hill-dwarf' });
    expect(originBonuses(d, srd14)).toEqual([
      { ability: 'con', value: 2, source: 'species' }, { ability: 'wis', value: 1, source: 'species' },
    ]);
    expect(finalScores(d, srd14)).toMatchObject({ con: 15, wis: 11 });
    expect(originTraitIds(d, srd14)).toEqual(expect.arrayContaining(['darkvision', 'dwarven-toughness', 'tool-proficiency']));
    expect(originChoices(d, srd14).map((c) => c.key)).toContain('trait:tool-proficiency');
  });

  it('полуэльф: две характеристики +1 на выбор (кроме Хар.), два навыка', () => {
    const d = draft({ speciesId: 'half-elf', speciesBonusPicks: ['str', 'cha', 'dex'] });
    expect(originBonuses(d, srd14)).toEqual([
      { ability: 'cha', value: 2, source: 'species' }, { ability: 'str', value: 1, source: 'species' },
    ]);
    const skills = originChoices(d, srd14).find((c) => c.key === 'trait:skill-versatility')!;
    expect(skills).toMatchObject({ kind: 'skill', choose: 2 });
    expect(skills.from).toHaveLength(18);
  });

  it('эльф получает Восприятие, Послушник — Проницательность и Религию', () => {
    expect(fixedSkills(draft({ speciesId: 'elf', backgroundId: 'acolyte' }), srd14).sort()).toEqual(['insight', 'perception', 'religion']);
  });

  it('боец 1-го уровня: хиты, спасброски, навыки, языки, умения', () => {
    const d = draft({
      name: 'Брун', cls: { kind: 'catalog', key: 'fighter' }, speciesId: 'dwarf', subspeciesId: 'hill-dwarf',
      backgroundId: 'acolyte', classSkills: ['athletics', 'perception'],
      choices: { 'trait:tool-proficiency': ['smiths-tools'], 'lang:background': ['elvish', 'giant'] },
    });
    expect(missingChoices(d, srd14)).toEqual({ classSkills: 0, choices: [], spells: [] });
    const c = buildCharacter(d, srd14, 'ru');
    expect(() => Character.parse(c)).not.toThrow();
    const s = deriveSheet(c);
    expect(s.abilities.con.value).toBe(15);
    // 10 (кость) + 2 (Тел.) + 1 (дварфийская живучесть)
    expect(s.hp.max.value).toBe(13);
    expect(s.hp.max.parts.map((p) => p.key)).toContain('part.dwarvenToughness');
    expect(c.resources.map((r) => r.name.ru)).toEqual(['Второе дыхание']);
    expect(c.hp.current).toBe(s.hp.max.value);
    expect([...c.proficiencies.saves].sort()).toEqual(['con', 'str']);
    expect(Object.keys(c.proficiencies.skills).sort()).toEqual(['athletics', 'insight', 'perception', 'religion']);
    expect(c.movement.walk).toBe(25);
    expect(c.info.species?.name.ru).toBe('Холмовой дварф');
    expect(c.info.background?.name.ru).toBe('Послушник');
    expect(c.proficiencies.languages).toEqual(expect.arrayContaining(['Общий', 'Дварфийский', 'Эльфийский', 'Великаний']));
    expect(c.proficiencies.tools.map((t) => t.name)).toHaveLength(1);
    expect(c.proficiencies.weapons).toEqual(expect.arrayContaining(['боевые топоры']));
    expect(c.features.some((f) => f.origin === 'class' && f.entry.name.en === 'Second Wind')).toBe(true);
    expect(c.features.some((f) => f.origin === 'species' && f.entry.ref?.id === 'trait:darkvision')).toBe(true);
    expect(c.features.some((f) => f.origin === 'background' && f.entry.ref?.id === 'bg:acolyte')).toBe(true);
    expect(c.modifiers.map((m) => m.label)).toEqual(['Раса: Холмовой дварф', 'Раса: Холмовой дварф']);
  });

  it('стартовый уровень 3: подкласс и умения до 3-го уровня, средние хиты', () => {
    const d = draft({ cls: { kind: 'catalog', key: 'fighter' }, level: 3, subclassId: 'champion' });
    const c = buildCharacter(d, srd14, 'en');
    expect(c.classes[0]).toMatchObject({ level: 3, subclass: { ref: { id: 'champion' } } });
    expect(c.features.some((f) => f.entry.name.en === 'Improved Critical')).toBe(true);
    expect(deriveSheet(c).hp.max.value).toBe(10 + 1 + 2 * (6 + 1)); // Тел. 13 → +1
    expect(c.resources.map((r) => r.name.en)).toEqual(['Second Wind', 'Action Surge']);
  });

  it('снятые галочки: умение не добавляется', () => {
    const c = buildCharacter(draft({ cls: { kind: 'catalog', key: 'fighter' }, skipFeatures: ['second-wind'] }), srd14, 'en');
    expect(c.features.some((f) => f.entry.ref?.id === 'second-wind')).toBe(false);
  });

  it('свой класс и своя раса без справочника', () => {
    const c = buildCharacter(draft({ cls: { kind: 'custom', name: 'Охотник за ведьмами', hitDie: 10 }, customSpecies: 'Кенку' }), undefined, 'ru');
    expect(c.classes[0]).toMatchObject({ level: 1, hitDie: 10, entry: { name: { ru: 'Охотник за ведьмами' } } });
    expect(c.info.species?.name.ru).toBe('Кенку');
    expect(c.hp.current).toBe(11);
  });
});

describe('происхождение 2024', () => {
  const draft = (patch: Partial<CreationDraft>): CreationDraft => ({ ...newDraft('2024'), scores: { ...standard }, ...patch });

  it('предыстория: +2/+1 только к её характеристикам, +1/+1/+1', () => {
    const d = draft({ backgroundId: 'soldier', bgBonus: { mode: 'twoOne', plus2: 'str', plus1: 'cha' } });
    expect(originBonuses(d, srd24)).toEqual([{ ability: 'str', value: 2, source: 'background' }]); // Хар. не из списка
    d.bgBonus = { mode: 'oneOneOne' };
    expect(originBonuses(d, srd24).map((b) => b.ability)).toEqual(['str', 'dex', 'con']);
  });

  it('дроу: тёмное зрение 120 вместо 60, заклинания по уровню', () => {
    const d = draft({ speciesId: 'elf', subspeciesId: 'elven-lineage-drow', level: 3, cls: { kind: 'catalog', key: 'rogue' } });
    const ids = originTraitIds(d, srd24);
    expect(ids).toContain('darkvision-120');
    expect(ids).not.toContain('darkvision-60');
    expect(ids).toContain('lineage-spell-faerie-fire');
    expect(ids).not.toContain('lineage-spell-darkness'); // с 5-го уровня
    const c = buildCharacter(d, srd24, 'en');
    expect(c.spells.map((s) => s.entry.ref?.id).sort()).toEqual(['dancing-lights', 'faerie-fire']);
    expect(c.info.species?.name.en).toBe('Elf (Drow)');
  });

  it('человек: навык и черта на выбор, размер', () => {
    const d = draft({ speciesId: 'human', size: 'small', backgroundId: 'sage', bgBonus: { mode: 'twoOne', plus2: 'int', plus1: 'wis' },
      choices: { 'trait:skillful': ['stealth'], 'trait:versatile': ['alert'], 'lang:origin': ['elvish', 'dwarvish'] } });
    const keys = originChoices(d, srd24).map((c) => c.key);
    expect(keys).toEqual(['trait:skillful', 'trait:versatile', 'lang:origin']);
    const c = buildCharacter(d, srd24, 'ru');
    expect(c.info.size).toBe('small');
    expect(c.proficiencies.skills).toMatchObject({ stealth: 1, arcana: 1, history: 1 });
    expect(c.features.filter((f) => f.origin === 'feat').map((f) => f.entry.name.ru)).toEqual(['Посвящённый в магию (Волшебник)', 'Бдительный']);
    expect(c.proficiencies.languages).toEqual(['Общий', 'Эльфийский', 'Дварфийский']);
    expect(deriveSheet(c).abilities.int.value).toBe(14);
  });

  it('навыки класса из справочника', () => {
    expect(classSkillOptions(draft({ cls: { kind: 'catalog', key: 'rogue' } }), srd24)).toMatchObject({ choose: 4 });
    expect(classSkillOptions(draft({ cls: { kind: 'custom', name: 'X', hitDie: 8 } }), srd24)).toBeUndefined();
  });
});
