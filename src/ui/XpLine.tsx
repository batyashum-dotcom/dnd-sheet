import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '../model/schema';
import { levelForXp, totalLevel, xpForNextLevel } from '../rules';
import { useSettings } from './settings';
import { useSheet } from './store';

/** Опыт в шапке (если в настройках «по опыту»): сколько есть, сколько до уровня, быстрое добавление. */
export function XpLine({ c, play = false }: { c: Character; play?: boolean }) {
  const { t, i18n } = useTranslation();
  const progression = useSettings((s) => s.progression);
  const mutate = useSheet((s) => s.mutate);
  const [add, setAdd] = useState('');
  if (progression !== 'xp') return null;
  const xp = c.info.xp ?? 0;
  const level = Math.max(1, totalLevel(c));
  const byXp = levelForXp(xp);
  const next = xpForNextLevel(level);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const n = parseInt(add, 10);
  const submit = () => {
    if (!Number.isFinite(n) || n === 0) return;
    mutate((d) => { d.info.xp = Math.max(0, (d.info.xp ?? 0) + n); }, { key: 'toast.xp', params: { n: n > 0 ? `+${n}` : String(n) } });
    setAdd('');
  };
  return (
    <form className="xp-line" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <span>{t('xp.label')} <strong>{fmt(xp)}</strong></span>
      {byXp > level && c.classes.length > 0
        ? <span className="hl">✦ {t('xp.ready', { level: byXp })}</span>
        : <span className="muted small">{next !== undefined ? t('xp.next', { level: level + 1, xp: fmt(next) }) : t('xp.max')}</span>}
      {!play && <>
      <input inputMode="numeric" value={add} onChange={(e) => setAdd(e.target.value)} placeholder={t('xp.addPh')} aria-label={t('xp.add')} />
      <button type="submit" disabled={!Number.isFinite(n) || n === 0}>{t('xp.add')}</button>
      </>}
    </form>
  );
}
