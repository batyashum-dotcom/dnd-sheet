import { describe, expect, it } from 'vitest';
import { levelForXp, xpForNextLevel } from '../rules/core';
import { defaultSettings, parseSettings, shouldRemindBackup, type Settings } from './settings';

const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString();

describe('настройки', () => {
  it('язык по умолчанию — по языку браузера', () => {
    expect(defaultSettings('ru-RU').lang).toBe('ru');
    expect(defaultSettings('en-GB').lang).toBe('en');
    expect(defaultSettings('de').lang).toBe('en');
  });
  it('мусор в localStorage не ломает настройки', () => {
    const fb = defaultSettings('ru');
    expect(parseSettings('{нет', fb)).toEqual(fb);
    expect(parseSettings(JSON.stringify({ lang: 'fr', theme: 'pink', progression: 'milestone' }), fb))
      .toEqual({ ...fb, progression: 'milestone' });
    expect(parseSettings(JSON.stringify({ theme: 'dark', lastExportAt: day(1) }), fb)).toMatchObject({ theme: 'dark', lastExportAt: day(1) });
  });
});

describe('напоминание о резервной копии', () => {
  const s: Settings = { lang: 'ru', theme: 'system', progression: 'xp', extraSources: true, firstSeenAt: day(0) };
  const at = (n: number) => new Date(day(n));
  it('не в первую неделю', () => expect(shouldRemindBackup(s, day(1), at(3))).toBe(false));
  it('через неделю без экспорта — да', () => expect(shouldRemindBackup(s, day(1), at(8))).toBe(true));
  it('нет персонажей — нет напоминания', () => expect(shouldRemindBackup(s, undefined, at(30))).toBe(false));
  it('после экспорта ничего не менялось — нет', () =>
    expect(shouldRemindBackup({ ...s, lastExportAt: day(5) }, day(4), at(30))).toBe(false));
  it('изменения после экспорта и прошла неделя — да', () =>
    expect(shouldRemindBackup({ ...s, lastExportAt: day(5) }, day(6), at(13))).toBe(true));
  it('отложено — нет', () =>
    expect(shouldRemindBackup({ ...s, backupSnoozeUntil: day(20) }, day(6), at(15))).toBe(false));
});

describe('опыт', () => {
  it('уровень по опыту', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(299)).toBe(1);
    expect(levelForXp(300)).toBe(2);
    expect(levelForXp(6500)).toBe(5);
    expect(levelForXp(999999)).toBe(20);
  });
  it('порог следующего уровня', () => {
    expect(xpForNextLevel(1)).toBe(300);
    expect(xpForNextLevel(4)).toBe(6500);
    expect(xpForNextLevel(20)).toBeUndefined();
  });
});

describe('сохранение настроек', () => {
  it('загрузка приложения не затирает сохранённые настройки', async () => {
    const { vi } = await import('vitest');
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    const saved = { lang: 'ru', theme: 'dark', progression: 'milestone', firstSeenAt: day(0) };
    store.set('sheet.settings', JSON.stringify(saved));
    vi.resetModules();
    const { useSettings } = await import('./settings');
    expect(useSettings.getState()).toMatchObject(saved);
    expect(JSON.parse(store.get('sheet.settings')!)).toEqual({ ...saved, extraSources: true });
    useSettings.getState().set({ theme: 'light' });
    expect(JSON.parse(store.get('sheet.settings')!)).toEqual({ ...saved, extraSources: true, theme: 'light' });
    vi.unstubAllGlobals();
  });
});

describe('режим листа', () => {
  const fb = defaultSettings('ru', new Date('2026-01-01'));
  it('сохраняется только «play» или «edit»', () => {
    expect(parseSettings(JSON.stringify({ sheetMode: 'play' }), fb).sheetMode).toBe('play');
    expect(parseSettings(JSON.stringify({ sheetMode: 'edit' }), fb).sheetMode).toBe('edit');
    expect(parseSettings(JSON.stringify({ sheetMode: 'view' }), fb).sheetMode).toBeUndefined();
  });
});

describe('дополнительные источники', () => {
  const fb = defaultSettings('ru', new Date('2026-01-01'));
  it('включены по умолчанию, выключаются явно', () => {
    expect(fb.extraSources).toBe(true);
    expect(parseSettings('{}', fb).extraSources).toBe(true);
    expect(parseSettings(JSON.stringify({ extraSources: false }), fb).extraSources).toBe(false);
  });
});
