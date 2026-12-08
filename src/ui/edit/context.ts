import type { Draft } from 'immer';
import { useTranslation } from 'react-i18next';
import type { Character, Localized } from '../../model/schema';
import { useSheet } from '../store';

export type Lang = 'ru' | 'en';

/** Всё, что нужно секции редактора: персонаж, правка, переводы. */
export function useEditor() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const c = useSheet((s) => s.current) as Character;
  const mutate = useSheet((s) => s.mutate);
  const loc = (l: Localized | undefined) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  return { c, mutate, t, lang, loc };
}

/**
 * Записать текст в поле текущего языка. Название, введённое игроком на русском,
 * остаётся видимым и в английском интерфейсе (фолбэк в loc).
 */
export function setLocalized(target: Draft<Localized>, lang: Lang, value: string): void {
  if (value) target[lang] = value;
  else delete target[lang];
}
