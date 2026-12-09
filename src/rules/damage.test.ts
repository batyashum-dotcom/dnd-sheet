import { describe, expect, it } from 'vitest';
import { damageCharacter, healCharacter } from './damage';
import { char, cls, scores } from './testkit';

// Волшебник 1, Тел 10: максимум 6 хитов.
const wizard = () => char('2024', { classes: [cls('wizard', 1, { hitDie: 6 })], abilities: scores(10, 10, 10, 10, 10, 10), hp: { current: 6 } });

describe('урон по персонажу', () => {
  it('падение до 0: «Без сознания» и конец концентрации', () => {
    const c = { ...wizard(), concentration: 'Fly' };
    const r = damageCharacter(c, 6);
    expect(r.outcome).toBe('down');
    expect(r.concentrationLost).toBe('Fly');
    expect(r.concentrationDC).toBeUndefined();
    expect(r.character.concentration).toBeUndefined();
    expect(r.character.conditions.map((x) => x.id)).toContain('unconscious');
  });

  it('в сознании — подсказка Сл концентрации, концентрация остаётся', () => {
    const r = damageCharacter({ ...wizard(), concentration: 'Fly' }, 2);
    expect(r.outcome).toBe('hurt');
    expect(r.concentrationDC).toBe(10);
    expect(r.character.concentration).toBe('Fly');
  });

  it('мгновенная смерть от большого урона', () => {
    expect(damageCharacter(wizard(), 12).outcome).toBe('dead');
  });

  it('лечение с 0 снимает «Без сознания»', () => {
    const down = damageCharacter(wizard(), 6).character;
    const up = healCharacter(down, 2);
    expect(up.hp.current).toBe(2);
    expect(up.conditions.map((x) => x.id)).not.toContain('unconscious');
  });
});
