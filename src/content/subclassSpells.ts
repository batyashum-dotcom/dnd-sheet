/**
 * Заклинания подклассов SRD, которые всегда подготовлены (и не считаются в лимит):
 * уровень класса → заклинания. 2014: домен Жизни, клятва Преданности (PHB);
 * 2024: домен Жизни, клятва Преданности, драконье чародейство, покровитель Исчадие (SRD 5.2).
 * Круг Земли (выбор местности) пока не описан.
 */
export const SUBCLASS_SPELLS: Record<string, Record<number, string[]>> = {
  // 2014
  life: {
    1: ['bless', 'cure-wounds'], 3: ['lesser-restoration', 'spiritual-weapon'], 5: ['beacon-of-hope', 'revivify'],
    7: ['death-ward', 'guardian-of-faith'], 9: ['mass-cure-wounds', 'raise-dead'],
  },
  devotion: {
    3: ['protection-from-evil-and-good', 'sanctuary'], 5: ['lesser-restoration', 'zone-of-truth'], 9: ['beacon-of-hope', 'dispel-magic'],
    13: ['freedom-of-movement', 'guardian-of-faith'], 17: ['commune', 'flame-strike'],
  },
  // 2024
  'life-domain': {
    3: ['aid', 'bless', 'cure-wounds', 'lesser-restoration'], 5: ['mass-healing-word', 'revivify'],
    7: ['aura-of-life', 'death-ward'], 9: ['greater-restoration', 'mass-cure-wounds'],
  },
  'oath-of-devotion': {
    3: ['protection-from-evil-and-good', 'shield-of-faith'], 5: ['aid', 'zone-of-truth'], 9: ['beacon-of-hope', 'dispel-magic'],
    13: ['freedom-of-movement', 'guardian-of-faith'], 17: ['commune', 'flame-strike'],
  },
  'draconic-sorcery': {
    3: ['alter-self', 'chromatic-orb', 'command', 'dragons-breath'], 5: ['fear', 'fly'],
    7: ['arcane-eye', 'charm-monster'], 9: ['legend-lore', 'summon-dragon'],
  },
  'fiend-patron': {
    3: ['burning-hands', 'command', 'scorching-ray', 'suggestion'], 5: ['fireball', 'stinking-cloud'],
    7: ['fire-shield', 'wall-of-fire'], 9: ['geas', 'insect-plague'],
  },
};

/**
 * 2014, покровитель Исчадие: расширенный список — эти заклинания колдун может выбирать
 * как известные (по кругу заклинания), но они не подготовлены сами.
 */
export const SUBCLASS_EXPANDED: Record<string, string[]> = {
  fiend: ['burning-hands', 'command', 'blindness-deafness', 'scorching-ray', 'fireball', 'stinking-cloud', 'fire-shield', 'wall-of-fire', 'flame-strike', 'hallow'],
};

/** Заклинания подкласса, положенные к уровню класса level (по возрастанию уровня). */
export function subclassSpellIds(subclassId: string | undefined, level: number): string[] {
  const table = subclassId ? SUBCLASS_SPELLS[subclassId] : undefined;
  if (!table) return [];
  return Object.entries(table).filter(([l]) => Number(l) <= level).flatMap(([, ids]) => ids);
}
