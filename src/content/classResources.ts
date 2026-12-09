import type { Character, Edition, Localized, Recharge, Resource } from '../model/schema';
import type { ClassKey } from './classes';

/**
 * Ресурсы классов SRD (использования умений), которые появляются на листе сами
 * при создании персонажа и повышении уровня. Максимум — формула от уровня класса,
 * поэтому растёт сам. Источники: SRD 5.1 (2014) и SRD 5.2 (2024), CC-BY 4.0.
 *
 * Где умение в 2024 «восстанавливает одно использование на коротком отдыхе»,
 * указан длинный отдых (лист не умеет частичное восстановление), это сказано в подсказке.
 */
export interface ClassResourceDef {
  id: string;
  cls: ClassKey;
  editions: Edition[];
  /** Уровень класса, с которого ресурс есть. */
  level: number;
  name: Localized;
  max: string;
  /** Восстановление; может меняться с уровнем (Вдохновение барда на 5-м). */
  recharge: Recharge | ((classLevel: number) => Recharge);
}

const L = (ru: string, en: string): Localized => ({ ru, en });
const both: Edition[] = ['2014', '2024'];

export const CLASS_RESOURCES: ClassResourceDef[] = [
  // Варвар
  { id: 'rage', cls: 'barbarian', editions: both, level: 1, name: L('Ярость', 'Rage'),
    max: 'step(LEVEL(barbarian), 1, 2, 3, 3, 6, 4, 12, 5, 17, 6)', recharge: 'long' },
  // Бард
  { id: 'bardic-inspiration', cls: 'bard', editions: both, level: 1, name: L('Вдохновение барда', 'Bardic Inspiration'),
    max: 'max(1, CHA_MOD)', recharge: (l) => (l >= 5 ? 'short' : 'long') },
  // Жрец
  { id: 'channel-divinity-cleric', cls: 'cleric', editions: ['2014'], level: 2, name: L('Божественный канал', 'Channel Divinity'),
    max: 'step(LEVEL(cleric), 2, 1, 6, 2, 18, 3)', recharge: 'short' },
  { id: 'channel-divinity-cleric', cls: 'cleric', editions: ['2024'], level: 2, name: L('Божественный канал', 'Channel Divinity'),
    max: 'step(LEVEL(cleric), 2, 2, 6, 3, 18, 4)', recharge: 'short' },
  // Друид
  { id: 'wild-shape', cls: 'druid', editions: ['2014'], level: 2, name: L('Дикий облик', 'Wild Shape'),
    max: '2', recharge: 'short' },
  { id: 'wild-shape', cls: 'druid', editions: ['2024'], level: 2, name: L('Дикий облик', 'Wild Shape'),
    max: 'step(LEVEL(druid), 2, 2, 6, 3, 17, 4)', recharge: 'long' },
  // Воин
  { id: 'second-wind', cls: 'fighter', editions: ['2014'], level: 1, name: L('Второе дыхание', 'Second Wind'),
    max: '1', recharge: 'short' },
  { id: 'second-wind', cls: 'fighter', editions: ['2024'], level: 1, name: L('Второе дыхание', 'Second Wind'),
    max: 'step(LEVEL(fighter), 1, 2, 4, 3, 10, 4)', recharge: 'long' },
  { id: 'action-surge', cls: 'fighter', editions: both, level: 2, name: L('Всплеск действий', 'Action Surge'),
    max: 'step(LEVEL(fighter), 2, 1, 17, 2)', recharge: 'short' },
  { id: 'indomitable', cls: 'fighter', editions: both, level: 9, name: L('Упорный', 'Indomitable'),
    max: 'step(LEVEL(fighter), 9, 1, 13, 2, 17, 3)', recharge: 'long' },
  // Монах
  { id: 'ki', cls: 'monk', editions: ['2014'], level: 2, name: L('Ци', 'Ki'), max: 'LEVEL(monk)', recharge: 'short' },
  { id: 'focus', cls: 'monk', editions: ['2024'], level: 2, name: L('Очки сосредоточенности', 'Focus Points'), max: 'LEVEL(monk)', recharge: 'short' },
  // Паладин
  { id: 'divine-sense', cls: 'paladin', editions: ['2014'], level: 1, name: L('Божественное чувство', 'Divine Sense'),
    max: 'max(1, 1 + CHA_MOD)', recharge: 'long' },
  { id: 'lay-on-hands', cls: 'paladin', editions: both, level: 1, name: L('Наложение рук', 'Lay on Hands'),
    max: '5 * LEVEL(paladin)', recharge: 'long' },
  { id: 'channel-divinity-paladin', cls: 'paladin', editions: ['2014'], level: 3, name: L('Божественный канал', 'Channel Divinity'),
    max: '1', recharge: 'short' },
  { id: 'channel-divinity-paladin', cls: 'paladin', editions: ['2024'], level: 3, name: L('Божественный канал', 'Channel Divinity'),
    max: 'step(LEVEL(paladin), 3, 2, 11, 3)', recharge: 'short' },
  // Следопыт
  { id: 'favored-enemy', cls: 'ranger', editions: ['2024'], level: 1, name: L('Избранный враг (Метка охотника)', "Favored Enemy (Hunter's Mark)"),
    max: 'step(LEVEL(ranger), 1, 2, 5, 3, 9, 4, 13, 5, 17, 6)', recharge: 'long' },
  // Чародей
  { id: 'innate-sorcery', cls: 'sorcerer', editions: ['2024'], level: 1, name: L('Врождённое чародейство', 'Innate Sorcery'),
    max: '2', recharge: 'long' },
  { id: 'sorcery-points', cls: 'sorcerer', editions: both, level: 2, name: L('Очки чародейства', 'Sorcery Points'),
    max: 'LEVEL(sorcerer)', recharge: 'long' },
  // Колдун
  { id: 'magical-cunning', cls: 'warlock', editions: ['2024'], level: 2, name: L('Магическая хитрость', 'Magical Cunning'),
    max: '1', recharge: 'long' },
  // Волшебник
  { id: 'arcane-recovery', cls: 'wizard', editions: both, level: 1, name: L('Магическое восстановление', 'Arcane Recovery'),
    max: '1', recharge: 'long' },
];

export const classResourceSource = (id: string) => `class-res:${id}`;

/** Ресурсы, положенные персонажу по его классам и уровням. */
export function classResourcesFor(c: Character): { def: ClassResourceDef; recharge: Recharge }[] {
  const out: { def: ClassResourceDef; recharge: Recharge }[] = [];
  for (const cl of c.classes) {
    const key = cl.entry.ref?.id;
    if (!key) continue;
    for (const def of CLASS_RESOURCES) {
      if (def.cls !== key || !def.editions.includes(cl.entry.edition) || cl.level < def.level) continue;
      out.push({ def, recharge: typeof def.recharge === 'function' ? def.recharge(cl.level) : def.recharge });
    }
  }
  return out;
}

/**
 * Добавляет недостающие ресурсы классов и обновляет восстановление уже добавленных
 * (бард с 5-го уровня — короткий отдых). Ресурсы, созданные игроком, не трогает.
 * Возвращает число добавленных.
 */
export function syncClassResources(resources: Resource[], c: Character, newId: () => string): number {
  let added = 0;
  for (const { def, recharge } of classResourcesFor(c)) {
    const sourceId = classResourceSource(def.id);
    // Заведённый вручную ресурс с тем же названием считаем тем же самым и привязываем.
    const same = (r: Resource) => [r.name.ru, r.name.en].some((n) => n && [def.name.ru, def.name.en].some((m) => m?.toLowerCase() === n.trim().toLowerCase()));
    const have = resources.find((r) => r.sourceId === sourceId) ?? resources.find((r) => !r.sourceId && same(r));
    if (have) have.sourceId = sourceId;
    if (have) {
      have.recharge = recharge;
      continue;
    }
    resources.push({ id: newId(), name: { ...def.name }, max: def.max, used: 0, recharge, sourceId });
    added++;
  }
  return added;
}

/** Сколько ресурсов классов не хватает на листе (для кнопки «Добавить ресурсы классов»). */
export function missingClassResources(c: Character): number {
  return syncClassResources(c.resources.map((r) => ({ ...r })), c, () => '');
}
