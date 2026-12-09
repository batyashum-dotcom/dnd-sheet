import { describe, expect, it } from 'vitest';
import { deriveSheet } from './derive';
import { encumbrance } from './encumbrance';
import { exhaustionEffects } from './exhaustion';
import { char, cls, item, scores } from './testkit';

const chainMail = item('Кольчуга', {
  location: 'equipped', weight: 55,
  armor: { category: 'heavy', baseAC: 16, strRequirement: 13, stealthDisadvantage: true },
});
const leather = item('Кожаный', { location: 'equipped', weight: 10, armor: { category: 'light', baseAC: 11 } });
const halfPlate = item('Полулаты', { location: 'equipped', weight: 40, armor: { category: 'medium', baseAC: 15, stealthDisadvantage: true } });
const shield = item('Щит', { location: 'equipped', weight: 6, armor: { category: 'shield', baseAC: 2 } });
const rapier = item('Рапира', {
  location: 'equipped', weight: 2,
  weapon: { category: 'martial', kind: 'melee', damage: '1d8', damageType: 'колющий', properties: ['finesse'] },
});
const longbow = item('Длинный лук', {
  location: 'equipped', weight: 2,
  weapon: { category: 'martial', kind: 'ranged', damage: '1d8', damageType: 'колющий', magicBonus: 1, mastery: 'slow' },
});

describe('навыки и спасброски', () => {
  const c = char('2024', {
    abilities: scores(8, 16, 14, 10, 12, 15),
    classes: [cls('rogue', 5)],
    proficiencies: { saves: ['dex', 'int'], skills: { stealth: 2, perception: 1 } },
  });
  const s = deriveSheet(c);

  it('БМ по общему уровню', () => expect(s.proficiencyBonus).toBe(3));
  it('компетентность удваивает БМ', () => expect(s.skills.stealth.value).toBe(3 + 6));
  it('владение', () => expect(s.skills.perception.value).toBe(1 + 3));
  it('без владения — только модификатор', () => expect(s.skills.athletics.value).toBe(-1));
  it('спасброски', () => {
    expect(s.saves.dex).toMatchObject({ value: 6, proficient: true });
    expect(s.saves.str).toMatchObject({ value: -1, proficient: false });
  });
  it('пассивное Восприятие', () => expect(s.passive.perception.value).toBe(14));
  it('инициатива', () => expect(s.initiative.value).toBe(3));
  it('проверки характеристик: модификатор + check.<abil>/check.all', () => {
    expect(s.checks.con.value).toBe(2);
    const b = deriveSheet({ ...c, modifiers: [
      { id: 'a', target: 'check.con', kind: 'add', value: 1, label: 'x' },
      { id: 'b', target: 'check.all', kind: 'add', value: 1, label: 'y' },
    ] });
    expect([b.checks.con.value, b.checks.str.value]).toEqual([4, 0]);
  });

  it('Мастер на все руки: половина БМ к навыкам без владения и к инициативе', () => {
    const b = deriveSheet({ ...c, proficiencies: { ...c.proficiencies, jackOfAllTrades: true } });
    expect(b.skills.athletics.value).toBe(-1 + 1);
    expect(b.skills.stealth.value).toBe(9);
    expect(b.initiative.value).toBe(4);
  });

  it('модификаторы бонусов характеристик пересчитывают всё зависимое', () => {
    const b = deriveSheet({
      ...c,
      modifiers: [{ id: 'm', target: 'ability.dex', kind: 'add', value: 2, label: 'Предыстория' }],
    });
    expect(b.abilities.dex).toMatchObject({ value: 18, modifier: 4 });
    expect(b.skills.stealth.value).toBe(10);
  });

  it('характеристика не выше 30', () => {
    const b = deriveSheet({ ...c, modifiers: [{ id: 'm', target: 'ability.str', kind: 'add', value: 40, label: 'x' }] });
    expect(b.abilities.str.value).toBe(30);
  });
});

describe('класс доспеха', () => {
  const base = { abilities: scores(14, 16, 16, 10, 14, 10), proficiencies: { armor: ['light', 'medium', 'heavy', 'shield'] } };

  it('без доспеха: 10 + Лов', () => expect(deriveSheet(char('2024', base)).armorClass.value).toBe(13));
  it('лёгкий: база + Лов', () => expect(deriveSheet(char('2024', { ...base, inventory: [leather] })).armorClass.value).toBe(14));
  it('средний: Лов не больше +2', () => expect(deriveSheet(char('2024', { ...base, inventory: [halfPlate] })).armorClass.value).toBe(17));

  it('тяжёлый + щит; помеха на Скрытность; Сил ниже требования режет скорость', () => {
    const s = deriveSheet(char('2024', { ...base, abilities: scores(12, 16, 16, 10, 14, 10), inventory: [chainMail, shield] }));
    expect(s.armorClass).toMatchObject({ value: 18, stealthDisadvantage: true, strTooLow: true, untrainedArmor: false });
    expect(s.speed.walk?.value).toBe(20);
  });

  it('доспех в рюкзаке не учитывается', () => {
    expect(deriveSheet(char('2024', { ...base, inventory: [{ ...chainMail, location: 'pack' }] })).armorClass.value).toBe(13);
  });

  it('предупреждение о доспехе без владения', () => {
    expect(deriveSheet(char('2024', { abilities: base.abilities, inventory: [leather] })).armorClass.untrainedArmor).toBe(true);
  });

  it('защита варвара (Лов+Тел) работает со щитом, монаха (Лов+Мдр) — нет', () => {
    const barb = char('2024', { ...base, classes: [cls('barbarian', 1, { unarmoredDefense: 'barbarian' })], inventory: [shield] });
    expect(deriveSheet(barb).armorClass.value).toBe(10 + 3 + 3 + 2);
    const monk = char('2024', { ...base, classes: [cls('monk', 1, { unarmoredDefense: 'monk' })] });
    expect(deriveSheet(monk).armorClass.value).toBe(10 + 3 + 2);
    expect(deriveSheet({ ...monk, inventory: [shield] }).armorClass.value).toBe(13 + 2);
  });

  it('ручная замена КД', () => {
    const s = deriveSheet(char('2024', { ...base, modifiers: [{ id: 'm', target: 'ac', kind: 'set', value: 21, label: 'Вручную' }] }));
    expect(s.armorClass).toMatchObject({ value: 21, calculated: 13, overridden: true });
  });
});

describe('атаки', () => {
  const c = char('2024', { abilities: scores(10, 16, 10, 10, 10, 10), classes: [cls('ranger', 5)], inventory: [rapier, longbow] });
  const s = deriveSheet(c);

  it('фехтовальное оружие берёт лучшую характеристику', () => {
    expect(s.attacks[0]).toMatchObject({ ability: 'dex', damage: '1d8+3' });
    expect(s.attacks[0]!.toHit.value).toBe(6);
  });
  it('магический бонус в атаке и уроне, приём оружия 2024', () => {
    expect(s.attacks[1]).toMatchObject({ damage: '1d8+4', mastery: 'slow' });
    expect(s.attacks[1]!.toHit.value).toBe(7);
  });
  it('безоружный удар: в 2024 есть Сл захвата/толчка', () => {
    expect(s.unarmed).toMatchObject({ damage: '1', grappleShoveDC: 11 });
    expect(s.unarmed.toHit.value).toBe(3);
    expect(deriveSheet({ ...c, baseEdition: '2014' }).unarmed.grappleShoveDC).toBeUndefined();
  });
});

describe('истощение', () => {
  const ex = (edition: '2014' | '2024', level: number) =>
    exhaustionEffects(char(edition, { conditions: [{ id: 'exhaustion', level }] }));

  it('2024: −2 к d20 и −5 фт за уровень', () => {
    expect(ex('2024', 3)).toMatchObject({ d20Penalty: -6, speedPenalty: 15, dead: false });
    expect(ex('2024', 6).dead).toBe(true);
  });
  it('2014: накопительная таблица', () => {
    expect(ex('2014', 1)).toMatchObject({ checkDisadvantage: true, attackSaveDisadvantage: false, speedMultiplier: 1 });
    expect(ex('2014', 2).speedMultiplier).toBe(0.5);
    expect(ex('2014', 3).attackSaveDisadvantage).toBe(true);
    expect(ex('2014', 4).hpMaxHalved).toBe(true);
    expect(ex('2014', 5).speedMultiplier).toBe(0);
  });

  it('эффекты попадают в цифры листа', () => {
    const c24 = char('2024', { classes: [cls('a', 1)], conditions: [{ id: 'exhaustion', level: 2 }], proficiencies: { skills: { stealth: 1 } } });
    const s24 = deriveSheet(c24);
    expect(s24.skills.stealth.value).toBe(2 - 4);
    expect(s24.speed.walk?.value).toBe(20);
    const s14 = deriveSheet({ ...c24, baseEdition: '2014' });
    expect(s14.skills.stealth).toMatchObject({ value: 2, disadvantage: true });
    expect(s14.speed.walk?.value).toBe(15);
    expect(s14.passive.perception.value).toBe(5);
  });
});

describe('грузоподъёмность', () => {
  it('Сил × 15, размер, вариантная загруженность', () => {
    const c = char('2014', { inventory: [chainMail, item('Рюкзак', { weight: 30 })], settings: { variantEncumbrance: true } });
    expect(encumbrance(c, 10)).toMatchObject({ carried: 85, capacity: 150, variant: 'encumbered', speedPenalty: 10 });
    expect(encumbrance({ ...c, info: { ...c.info, size: 'large' } }, 10)).toMatchObject({ capacity: 300, variant: 'none' });
  });
  it('вес монет — опционально, 50 монет = 1 фунт', () => {
    const c = char('2024', { currency: { cp: 0, sp: 0, ep: 0, gp: 100, pp: 0 } });
    expect(encumbrance(c, 10).carried).toBe(0);
    expect(encumbrance({ ...c, settings: { ...c.settings, coinWeight: true } }, 10).carried).toBe(2);
  });
  it('предметы на хранении не весят', () => {
    expect(encumbrance(char('2024', { inventory: [{ ...chainMail, location: 'stored' }] }), 10).carried).toBe(0);
  });
});

describe('смешанный режим: сквозной пример', () => {
  // Базовая редакция 2014; паладин 2014 + колдун 2024.
  const c = char('2014', {
    abilities: scores(16, 10, 14, 8, 10, 16),
    classes: [
      cls('paladin', 5, { edition: '2014', hitDie: 10, spellcasting: { ability: 'cha', progression: 'half' } }),
      cls('warlock', 3, { edition: '2024', hitDie: 8, spellcasting: { ability: 'cha', progression: 'pact' } }),
    ],
    proficiencies: { saves: ['wis', 'cha'], armor: ['light', 'medium', 'heavy', 'shield'] },
    inventory: [chainMail, shield],
    resources: [
      { id: 'lay', name: { ru: 'Наложение рук' }, max: 'LEVEL(paladin) * 5', recharge: 'long' },
      { id: 'cd', name: { ru: 'Канал' }, max: 'max(1, CHA_MOD)', recharge: 'short' },
      { id: 'bad', name: { ru: 'Сломано' }, max: 'PB +', recharge: 'long' },
    ],
  });
  const s = deriveSheet(c);

  it('уровень 8, БМ +3', () => expect([s.totalLevel, s.proficiencyBonus]).toEqual([8, 3]));
  it('паладин 2014 сам по себе использует свою таблицу; колдун — договор', () => {
    expect(s.slots).toMatchObject({ casterLevel: 3, slots: [4, 2], pact: { count: 2, level: 2 } });
  });
  it('Сл заклинаний для каждого класса', () => {
    expect(s.spellcasting.map((x) => x.saveDC.value)).toEqual([14, 14]);
  });
  it('хиты: 10 + 4×6 + 3×5 + Тел 2×8', () => expect(s.hp.max.value).toBe(10 + 24 + 15 + 16));
  it('КД 18', () => expect(s.armorClass.value).toBe(18));
  it('ресурсы по формулам, ошибка формулы не роняет лист', () => {
    expect(s.resources.map((r) => r.max)).toEqual([25, 3, 0]);
    expect(s.resources[2]!.error).toBeTruthy();
  });
  it('Сл концентрации: 2014 без верхнего предела, 2024 — до 30', () => {
    expect(s.concentrationDC(100)).toBe(50);
    expect(deriveSheet({ ...c, baseEdition: '2024' }).concentrationDC(100)).toBe(30);
    expect(s.concentrationDC(6)).toBe(10);
  });
});

describe('модификаторы с формулой и условием доспеха', () => {
  const studded = item('Проклёпанная кожа', { location: 'equipped', armor: { category: 'light', baseAC: 12 } });
  const chain = item('Кольчуга', { location: 'equipped', armor: { category: 'heavy', baseAC: 16 } });
  const mods = [
    { id: 'blade', target: 'ac', kind: 'add' as const, value: 0, formula: 'CHA_MOD', when: 'lightOrNoArmor' as const, label: 'Отблеск' },
    { id: 'def', target: 'ac', kind: 'add' as const, value: 1, when: 'armored' as const, label: 'Оборона' },
  ];

  it('Харизма к КД в лёгком доспехе, +1 за стиль «Оборона»', () => {
    const c = char('2014', { abilities: scores(8, 14, 14, 11, 12, 20), inventory: [studded], modifiers: mods });
    const s = deriveSheet(c);
    // 12 + Лов 2 + Хар 5 + Оборона 1
    expect(s.armorClass.value).toBe(20);
    expect(s.armorClass.parts.find((p) => p.label === 'Отблеск')).toMatchObject({ key: 'part.formula', value: 5, params: { formula: 'CHA_MOD' } });
  });

  it('в тяжёлом доспехе Харизма не добавляется; без доспеха нет «Обороны»', () => {
    const heavy = deriveSheet(char('2014', { abilities: scores(8, 14, 14, 11, 12, 20), inventory: [chain], modifiers: mods }));
    expect(heavy.armorClass.value).toBe(17);
    const none = deriveSheet(char('2014', { abilities: scores(8, 14, 14, 11, 12, 20), modifiers: mods }));
    expect(none.armorClass.value).toBe(10 + 2 + 5);
  });

  it('формулы с уровнем и бонусом мастерства; ошибка формулы даёт 0', () => {
    const c = char('2024', {
      classes: [cls('fighter', 5)],
      modifiers: [
        { id: 'a', target: 'initiative', kind: 'add', value: 0, formula: 'PB', label: 'Бдительность' },
        { id: 'b', target: 'hp.max', kind: 'add', value: 0, formula: 'LEVEL * 2', label: 'Крепкий' },
        { id: 'c', target: 'ac', kind: 'add', value: 0, formula: 'NOPE', label: 'Опечатка' },
        // Характеристика не может зависеть от модификаторов характеристик.
        { id: 'd', target: 'ability.str', kind: 'add', value: 0, formula: 'STR_MOD', label: 'Петля' },
      ],
    });
    const s = deriveSheet(c);
    expect(s.initiative.value).toBe(3);
    expect(s.hp.max.parts.at(-1)).toMatchObject({ value: 10 });
    expect(s.armorClass.value).toBe(10);
    expect(s.armorClass.parts.at(-1)).toMatchObject({ key: 'part.formulaError', value: 0 });
    expect(s.abilities.str.value).toBe(10);
  });
});
