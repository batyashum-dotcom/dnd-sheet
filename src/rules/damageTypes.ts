/**
 * Типы урона SRD на двух языках. Тип урона хранится в предмете строкой на языке,
 * на котором предмет добавили, — при показе переводим известные названия на язык интерфейса.
 * Свои названия игрока («урон тенью») показываем как есть.
 */
export const DAMAGE_TYPES: Record<string, { en: string; ru: string }> = {
  acid: { en: 'acid', ru: 'кислота' },
  bludgeoning: { en: 'bludgeoning', ru: 'дробящий' },
  cold: { en: 'cold', ru: 'холод' },
  fire: { en: 'fire', ru: 'огонь' },
  force: { en: 'force', ru: 'силовой' },
  lightning: { en: 'lightning', ru: 'электричество' },
  necrotic: { en: 'necrotic', ru: 'некротический' },
  piercing: { en: 'piercing', ru: 'колющий' },
  poison: { en: 'poison', ru: 'яд' },
  psychic: { en: 'psychic', ru: 'психический' },
  radiant: { en: 'radiant', ru: 'излучение' },
  slashing: { en: 'slashing', ru: 'рубящий' },
  thunder: { en: 'thunder', ru: 'звук' },
};

const norm = (s: string) => s.trim().toLowerCase().replace(/ё/g, 'е');
const LOOKUP = new Map<string, keyof typeof DAMAGE_TYPES>(
  Object.entries(DAMAGE_TYPES).flatMap(([id, n]) => [[norm(n.en), id], [norm(n.ru), id], [id, id]] as [string, string][]),
);

export function localizeDamageType(value: string, lang: 'ru' | 'en'): string {
  const id = LOOKUP.get(norm(value));
  return id ? DAMAGE_TYPES[id]![lang] : value;
}
