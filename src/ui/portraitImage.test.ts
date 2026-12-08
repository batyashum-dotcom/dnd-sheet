import { describe, expect, it } from 'vitest';
import { Character } from '../model/schema';
import { char } from '../rules/testkit';
import { cropRect, dataUrlBytes, initials, panCenter, portraitHue } from './portraitImage';

describe('обрезка портрета', () => {
  it('без увеличения — максимальный квадрат по центру', () => {
    expect(cropRect(1000, 600, 1, 0.5, 0.5)).toEqual({ side: 600, sx: 200, sy: 0 });
  });
  it('увеличение уменьшает окно, края не выходят за картинку', () => {
    expect(cropRect(1000, 600, 2, 0.5, 0.5)).toEqual({ side: 300, sx: 350, sy: 150 });
    expect(cropRect(1000, 600, 2, 0, 0)).toEqual({ side: 300, sx: 0, sy: 0 });
    expect(cropRect(1000, 600, 2, 1, 1)).toEqual({ side: 300, sx: 700, sy: 300 });
  });
  it('перетаскивание вправо сдвигает окно влево', () => {
    const c = panCenter(1000, 600, 2, 0.5, 0.5, 100, 0, 300); // 1 экр. пиксель = 1 пиксель исходника
    expect(cropRect(1000, 600, 2, c.cx, c.cy).sx).toBeCloseTo(250);
  });
  it('перетаскивание не уводит за край', () => {
    const c = panCenter(1000, 600, 1, 0.5, 0.5, 0, 5000, 300);
    expect(cropRect(1000, 600, 1, c.cx, c.cy).sy).toBe(0);
  });
});

describe('инициалы и фон', () => {
  it('инициалы', () => {
    expect(initials('Торин Дубощит')).toBe('ТД');
    expect(initials('эйра')).toBe('Э');
    expect(initials('  ')).toBe('?');
    expect(initials('Торин (копия)')).toBe('ТК');
    expect(initials('« »')).toBe('?');
  });
  it('оттенок стабилен и в тёплой гамме', () => {
    expect(portraitHue('Торин')).toBe(portraitHue('Торин'));
    for (const n of ['a', 'Эйра', 'Zed']) expect(portraitHue(n)).toBeGreaterThanOrEqual(10);
  });
  it('размер data URL', () => {
    expect(dataUrlBytes('data:image/jpeg;base64,AAAA')).toBe(3);
    expect(dataUrlBytes('data:image/jpeg;base64,AA==')).toBe(1);
  });
});

describe('схема', () => {
  it('портрет — только картинка data URL', () => {
    const ok = { ...char(), info: { ...char().info, portrait: 'data:image/webp;base64,AAAA' } };
    expect(Character.safeParse(ok).success).toBe(true);
    const bad = { ...char(), info: { ...char().info, portrait: 'javascript:alert(1)' } };
    expect(Character.safeParse(bad).success).toBe(false);
  });
});
