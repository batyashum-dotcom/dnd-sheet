import { describe, expect, it } from 'vitest';
import { localizeDamageType } from './damageTypes';

describe('localizeDamageType', () => {
  it('переводит известные типы в обе стороны', () => {
    expect(localizeDamageType('рубящий', 'en')).toBe('slashing');
    expect(localizeDamageType('Slashing', 'ru')).toBe('рубящий');
    expect(localizeDamageType('piercing', 'en')).toBe('piercing');
  });
  it('свои названия не трогает', () => {
    expect(localizeDamageType('урон тенью', 'en')).toBe('урон тенью');
    expect(localizeDamageType('', 'ru')).toBe('');
  });
});
