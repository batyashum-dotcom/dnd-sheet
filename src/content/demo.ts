import { createCharacter } from '../model/factory';
import type { Character } from '../model/schema';

/** Демо: паладин 2014 + колдун 2024 на базовой редакции 2014 (смешанный режим). */
export function demoCharacter(): Character {
  return createCharacter('2014', 'Эйра Стальное Сердце', {
    info: { name: 'Эйра Стальное Сердце', alignment: 'Законно-добрый', size: 'medium',
            species: { edition: '2014', name: { ru: 'Человек', en: 'Human' } } },
    abilities: { str: { base: 16 }, dex: { base: 10 }, con: { base: 14 }, int: { base: 8 }, wis: { base: 10 }, cha: { base: 16 } },
    classes: [
      { id: 'paladin', entry: { edition: '2014', name: { ru: 'Паладин', en: 'Paladin' }, ref: { source: 'srd51', id: 'paladin' } },
        level: 5, hitDie: 10, spellcasting: { ability: 'cha', progression: 'half' } },
      { id: 'warlock', entry: { edition: '2024', name: { ru: 'Колдун', en: 'Warlock' }, ref: { source: 'srd52', id: 'warlock' } },
        level: 3, hitDie: 8, spellcasting: { ability: 'cha', progression: 'pact' } },
    ],
    proficiencies: {
      saves: ['wis', 'cha'],
      skills: { athletics: 1, insight: 1, persuasion: 1, religion: 1, intimidation: 1 },
      armor: ['light', 'medium', 'heavy', 'shield'],
      weapons: ['simple', 'martial'],
      languages: ['Общий', 'Небесный'],
    },
    hp: { current: 52 },
    inventory: [
      { id: 'chain', entry: { edition: '2014', name: { ru: 'Кольчуга', en: 'Chain Mail' } }, weight: 55, location: 'equipped',
        armor: { category: 'heavy', baseAC: 16, strRequirement: 13, stealthDisadvantage: true } },
      { id: 'shield', entry: { edition: '2014', name: { ru: 'Щит', en: 'Shield' } }, weight: 6, location: 'equipped',
        armor: { category: 'shield', baseAC: 2 } },
      { id: 'sword', entry: { edition: '2024', name: { ru: 'Длинный меч +1', en: 'Longsword +1' } }, weight: 3, location: 'equipped',
        weapon: { category: 'martial', kind: 'melee', damage: '1d8', versatileDamage: '1d10', damageType: 'рубящий',
                  properties: ['versatile'], mastery: 'Sap', magicBonus: 1 } },
      { id: 'cloak', entry: { edition: '2014', name: { ru: 'Плащ защиты', en: 'Cloak of Protection' } }, location: 'equipped',
        weight: 1, requiresAttunement: true, attuned: true },
      { id: 'pack', entry: { edition: '2014', name: { ru: 'Набор путешественника', en: "Explorer's Pack" } }, weight: 59, location: 'pack' },
    ],
    modifiers: [
      { id: 'cloak-ac', target: 'ac', kind: 'add', value: 1, label: 'Плащ защиты', sourceId: 'cloak' },
      { id: 'cloak-save', target: 'save.all', kind: 'add', value: 1, label: 'Плащ защиты', sourceId: 'cloak' },
    ],
    resources: [
      { id: 'lay', name: { ru: 'Наложение рук', en: 'Lay on Hands' }, max: 'LEVEL(paladin) * 5', recharge: 'long' },
      { id: 'cd', name: { ru: 'Божественный канал', en: 'Channel Divinity' }, max: '1', recharge: 'short' },
      { id: 'sense', name: { ru: 'Божественное чувство', en: 'Divine Sense' }, max: '1 + CHA_MOD', recharge: 'long' },
    ],
    currency: { cp: 0, sp: 14, ep: 0, gp: 87, pp: 2 },
  });
}
