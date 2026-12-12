import { create } from 'zustand';
import i18n from '../i18n';

/**
 * Настройки приложения (§4.15): общие для всех персонажей, живут в localStorage.
 * Плюс служебные отметки для напоминания о резервной копии.
 */
export type Lang = 'ru' | 'en';
export type Theme = 'system' | 'light' | 'dark';
export type Progression = 'xp' | 'milestone';
/** Режим листа (§6.2): «Игра» — только отметки за столом, «Правка» — всё редактируется. */
export type SheetMode = 'play' | 'edit';

export interface Settings {
  lang: Lang;
  theme: Theme;
  progression: Progression;
  /** Когда приложение открыли впервые — чтобы не напоминать о копии в первый же день. */
  firstSeenAt: string;
  lastExportAt?: string;
  backupSnoozeUntil?: string;
  /** Выбранный режим листа; нет — по устройству (телефон — «Игра»). */
  sheetMode?: SheetMode;
  /** Дополнительные открытые источники (OGL): подклассы Tome of Heroes и Open5e Originals. */
  extraSources: boolean;
}

const KEY = 'sheet.settings';

export function defaultSettings(navLang = typeof navigator !== 'undefined' ? navigator.language : 'ru', now = new Date()): Settings {
  return { lang: navLang.toLowerCase().startsWith('ru') ? 'ru' : 'en', theme: 'system', progression: 'xp', extraSources: true, firstSeenAt: now.toISOString() };
}

/** Прочитать сохранённые настройки; мусор и старые версии не роняют приложение. */
export function parseSettings(raw: string | null, fallback: Settings): Settings {
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as Partial<Settings>;
    return {
      lang: v.lang === 'en' || v.lang === 'ru' ? v.lang : fallback.lang,
      theme: v.theme === 'light' || v.theme === 'dark' || v.theme === 'system' ? v.theme : fallback.theme,
      progression: v.progression === 'milestone' ? 'milestone' : 'xp',
      extraSources: v.extraSources !== false,
      firstSeenAt: typeof v.firstSeenAt === 'string' ? v.firstSeenAt : fallback.firstSeenAt,
      ...(typeof v.lastExportAt === 'string' ? { lastExportAt: v.lastExportAt } : {}),
      ...(typeof v.backupSnoozeUntil === 'string' ? { backupSnoozeUntil: v.backupSnoozeUntil } : {}),
      ...(v.sheetMode === 'play' || v.sheetMode === 'edit' ? { sheetMode: v.sheetMode } : {}),
    };
  } catch {
    return fallback;
  }
}

const DAY = 24 * 60 * 60 * 1000;
export const BACKUP_REMIND_DAYS = 7;

/**
 * Пора ли напомнить о резервной копии: есть изменения после последнего экспорта,
 * и с экспорта (или с первого запуска) прошла неделя, и напоминание не отложено.
 */
export function shouldRemindBackup(s: Settings, lastChangeAt: string | undefined, now = new Date()): boolean {
  if (!lastChangeAt) return false;
  if (s.backupSnoozeUntil && now < new Date(s.backupSnoozeUntil)) return false;
  if (s.lastExportAt && new Date(lastChangeAt) <= new Date(s.lastExportAt)) return false;
  const since = new Date(s.lastExportAt ?? s.firstSeenAt);
  return now.getTime() - since.getTime() >= BACKUP_REMIND_DAYS * DAY;
}

function applyToDocument(s: Settings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (s.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = s.theme;
  root.lang = s.lang;
  if (i18n.language !== s.lang) void i18n.changeLanguage(s.lang);
}

interface SettingsState extends Settings {
  set: (patch: Partial<Settings>) => void;
  markExported: () => void;
  snoozeBackup: () => void;
}

const load = (): Settings => {
  const fallback = defaultSettings();
  try {
    return parseSettings(localStorage.getItem(KEY), fallback);
  } catch {
    return fallback;
  }
};

export const useSettings = create<SettingsState>((setState, get) => {
  const initial = load();
  applyToDocument(initial);
  const write = (s: Settings) => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* приватный режим — живём без сохранения */ }
  };
  const save = (patch: Partial<Settings>) => {
    setState(patch);
    const { set: _s, markExported: _m, snoozeBackup: _z, ...rest } = get();
    write(rest);
    applyToDocument(rest);
  };
  // Записать firstSeenAt при первом запуске. Здесь состояния стора ещё нет — пишем загруженное.
  write(initial);
  return {
    ...initial,
    set: save,
    markExported: () => save({ lastExportAt: new Date().toISOString(), backupSnoozeUntil: undefined }),
    snoozeBackup: () => save({ backupSnoozeUntil: new Date(Date.now() + 3 * DAY).toISOString() }),
  };
});

/** Режим по устройству: телефон (узкий экран или палец вместо мыши) — «Игра», компьютер — «Правка». */
export function autoSheetMode(): SheetMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'edit';
  return window.matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 'play' : 'edit';
}

/** Текущий режим листа: выбранный или по устройству. */
export function useSheetMode(): SheetMode {
  const chosen = useSettings((s) => s.sheetMode);
  return chosen ?? autoSheetMode();
}

/** true — режим «Игра»: правка листа скрыта. */
export const usePlayMode = () => useSheetMode() === 'play';
