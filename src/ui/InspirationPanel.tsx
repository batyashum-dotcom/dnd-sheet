import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { newId } from '../model/factory';
import type { Character } from '../model/schema';
import { useSheet } from './store';

/**
 * Вдохновение: сколько есть и за что получено (§4.5). Использовать можно
 * любое — обычно самое старое; запись о нём удаляется (отменяется кнопкой ↶).
 */
export function InspirationPanel({ c }: { c: Character }) {
  const { t, i18n } = useTranslation();
  const mutate = useSheet((x) => x.mutate);
  const [adding, setAdding] = useState(false);
  const [reason, setReason] = useState('');
  const list = c.inspirations;
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });

  const add = () => {
    const r = reason.trim();
    mutate((d) => { d.inspirations.push({ id: newId(), reason: r, at: new Date().toISOString() }); },
      { key: 'toast.inspirationGained', params: { n: list.length + 1 } });
    setReason('');
    setAdding(false);
  };
  const use = (id: string) =>
    mutate((d) => { d.inspirations = d.inspirations.filter((x) => x.id !== id); },
      { key: 'toast.inspirationUsed', params: { n: list.length - 1 } });

  return (
    <section className="frame inspiration" aria-labelledby="insp-title">
      <div className="section-head">
        <h2 id="insp-title">{t('insp.title')}: <span className="stat">{list.length}</span></h2>
        <span className="row">
          {list.length > 0 && <button onClick={() => use(list[0]!.id)}>{t('insp.use')}</button>}
          <button onClick={() => setAdding(!adding)} aria-expanded={adding}>+ {t('insp.gain')}</button>
        </span>
      </div>
      {adding && (
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input className="grow" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('insp.reasonPh')} aria-label={t('insp.reason')} autoFocus />
          <button type="submit" className="primary">{t('insp.add')}</button>
        </form>
      )}
      {list.length > 0 && (
        <ul className="list insp-list">
          {list.map((x) => (
            <li key={x.id}>
              <span className="grow">✦ {x.reason || <span className="muted">{t('insp.noReason')}</span>}</span>
              <span className="muted small">{date(x.at)}</span>
              <button className="small" onClick={() => use(x.id)} aria-label={`${t('insp.use')}: ${x.reason}`}>{t('insp.useThis')}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
