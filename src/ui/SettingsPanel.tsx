import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings, type Lang, type Progression, type Theme } from './settings';

/** Настройки приложения (§4.15): язык, тема, опыт или вехи. Меняются сразу. */
export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const st = useSettings();
  const group = <T extends string>(name: string, value: T, options: T[], label: (v: T) => string, onChange: (v: T) => void) => (
    <div className="row wrap" role="radiogroup">
      {options.map((o) => (
        <label key={o} className="radio-line">
          <input type="radio" name={name} checked={value === o} onChange={() => onChange(o)} /> {label(o)}
        </label>
      ))}
    </div>
  );
  return (
    <section className="frame levelup settings" aria-labelledby="settings-title">
      <div className="section-head">
        <h2 id="settings-title">{t('settings.title')}</h2>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>
      <fieldset>
        <legend>{t('settings.lang')}</legend>
        {group<Lang>('s-lang', st.lang, ['ru', 'en'], (v) => (v === 'ru' ? 'Русский' : 'English'), (lang) => st.set({ lang }))}
      </fieldset>
      <fieldset>
        <legend>{t('settings.theme')}</legend>
        {group<Theme>('s-theme', st.theme, ['system', 'light', 'dark'], (v) => t(`settings.themes.${v}`), (theme) => st.set({ theme }))}
      </fieldset>
      <fieldset>
        <legend>{t('settings.progression')}</legend>
        {group<Progression>('s-prog', st.progression, ['xp', 'milestone'], (v) => t(`settings.prog.${v}`), (progression) => st.set({ progression }))}
        <p className="muted small">{t('settings.progressionHint')}</p>
      </fieldset>
      <fieldset>
        <legend>{t('settings.extra')}</legend>
        <label className="radio-line">
          <input type="checkbox" checked={st.extraSources} onChange={(e) => st.set({ extraSources: e.target.checked })} /> {t('settings.extraOn')}
        </label>
        <p className="muted small">{t('settings.extraHint')}</p>
        <details className="small">
          <summary>{t('settings.licenses')}</summary>
          <p className="muted small">{t('srd.license')}</p>
          <p className="muted small">{t('settings.oglNotice')}</p>
        </details>
      </fieldset>
      <p className="muted small">{t('settings.units')}</p>
      <div className="row"><button className="primary" onClick={onClose}>{t('settings.done')}</button></div>
    </section>
  );
}

/** Кнопки в шапке: быстрый переключатель языка и ⚙ — настройки поверх страницы. */
export function HeaderTools() {
  const { t } = useTranslation();
  const lang = useSettings((s) => s.lang);
  const set = useSettings((s) => s.set);
  const [open, setOpen] = useState(false);
  return (
    <div className="header-tools">
      <button className="lang" onClick={() => set({ lang: lang === 'ru' ? 'en' : 'ru' })}
        aria-label={t('settings.switchLang')} title={t('settings.switchLang')}>
        <b>{lang === 'ru' ? 'RU' : 'EN'}</b><span className="lang-other">/{lang === 'ru' ? 'EN' : 'RU'}</span>
      </button>
      <button className="lang" onClick={() => setOpen(true)} aria-label={t('settings.open')} title={t('settings.open')}>⚙</button>
      {open && (
        <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
          <SettingsPanel onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
