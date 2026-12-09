import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CONDITIONS, type Character, type ConditionId, type Localized } from '../model/schema';
import { ruleEdition, type DerivedSheet } from '../rules';
import { SrdText } from './SrdText';
import { useSheet } from './store';
import { useSrd } from './useSrd';

/** Состояния (кроме истощения — у него свой счётчик) и концентрация (§4.6). */
export function ConditionsPanel({ c, s }: { c: Character; s: DerivedSheet }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const mutate = useSheet((x) => x.mutate);
  const edition = ruleEdition(c, 'conditions');
  const srd = useSrd(edition);
  const [open, setOpen] = useState<ConditionId | null>(null);
  const [concDraft, setConcDraft] = useState('');
  const [ref, setRef] = useState(false);
  const condText = (id: ConditionId) => {
    const x = srd?.conditions[id];
    if (!x) return <p className="muted small">{t('srd.loading')}</p>;
    return (
      <>
        {lang === 'ru' && !x.text.ru && <p className="muted small">{t('srd.notTranslated')}</p>}
        <SrdText text={loc(x.text)} />
      </>
    );
  };

  const active: ConditionId[] = c.conditions.map((x) => x.id).filter((id) => id !== 'exhaustion');
  const available = CONDITIONS.filter((id) => id !== 'exhaustion' && !active.includes(id));
  const name = (id: ConditionId) => t(`condition.${id}`);
  const concSpells = c.spells.filter((sp) => sp.concentration).map((sp) => loc(sp.entry.name)).filter(Boolean);

  const add = (id: ConditionId) => {
    const breaks = s.conditions.incapacitated === false && ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'].includes(id) && Boolean(c.concentration);
    mutate((d) => {
      d.conditions.push({ id });
      if (breaks) delete d.concentration;
    }, { key: breaks ? 'toast.concLost' : 'toast.condOn', params: { name: name(id) } });
  };
  const remove = (id: ConditionId) =>
    mutate((d) => { d.conditions = d.conditions.filter((x) => x.id !== id); }, { key: 'toast.condOff', params: { name: name(id) } });
  const startConc = (spell: string) => {
    const v = spell.trim();
    if (!v) return;
    mutate((d) => { d.concentration = v; }, { key: 'toast.concOn', params: { name: v } });
    setConcDraft('');
  };

  return (
    <section className="frame conditions">
      <div className="section-head">
        <h2>{t('cond.title')}</h2>
        {available.length > 0 && (
          <select value="" aria-label={t('cond.add')} onChange={(e) => e.target.value && add(e.target.value as ConditionId)}>
            <option value="">{t('cond.add')}</option>
            {available.map((id) => <option key={id} value={id}>{name(id)}</option>)}
          </select>
        )}
      </div>

      {active.length === 0 ? <p className="muted small">{t('cond.none')}</p> : (
        <div className="chips">
          {active.map((id) => (
            <span key={id} className={`chip${open === id ? ' open' : ''}`}>
              <button className="link" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>{name(id)}</button>
              <button className="link x" onClick={() => remove(id)} aria-label={t('cond.remove', { name: name(id) })} title={t('cond.remove', { name: name(id) })}>×</button>
            </span>
          ))}
        </div>
      )}
      {(s.conditions.speedZero || s.conditions.incapacitated || s.saves.str.autoFail) && (
        <p className="warn small">
          {[
            s.conditions.speedZero ? t('cond.speed0', { name: name(s.conditions.speedZero) }) : '',
            s.saves.str.autoFail ? `${t('sheet.saves')} ${t('abbr.str')}/${t('abbr.dex')}: ${t('cond.autoFail')}` : '',
            s.conditions.incapacitated ? t('cond.incapacitated') : '',
          ].filter(Boolean).join(' · ')}
        </p>
      )}
      {open && active.includes(open) && (
        <div className="srd-detail">{condText(open)}</div>
      )}
      <button className="link small" aria-expanded={ref} onClick={() => setRef(!ref)}>{ref ? '▾' : '▸'} {t('cond.reference')}</button>
      {ref && (
        <div className="cond-ref">
          {CONDITIONS.map((id) => (
            <details key={id}>
              <summary>{name(id)}{active.includes(id) || (id === 'exhaustion' && s.exhaustion.level > 0) ? ' ●' : ''}</summary>
              <div className="srd-detail">{condText(id)}</div>
            </details>
          ))}
        </div>
      )}

      <h3>{t('cond.conc')}</h3>
      {c.concentration ? (
        <div className="row wrap conc">
          <strong>◎ {c.concentration}</strong>
          <button onClick={() => mutate((d) => { delete d.concentration; }, { key: 'toast.concOff' })}>{t('cond.concEnd')}</button>
          <p className="muted small grow">{t('cond.concDC', { cap: ruleEdition(c, 'concentrationDC') === '2024' ? t('cond.concCap') : '' })}</p>
        </div>
      ) : (
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); startConc(concDraft); }}>
          <input className="grow" list="conc-spells" value={concDraft} onChange={(e) => setConcDraft(e.target.value)}
            placeholder={t('cond.concPh')} aria-label={t('cond.concOn')} />
          <datalist id="conc-spells">{concSpells.map((n) => <option key={n} value={n} />)}</datalist>
          <button type="submit" disabled={!concDraft.trim()}>{t('cond.concOn')}</button>
        </form>
      )}
      {c.concentration && s.conditions.incapacitated && <p className="warn small">{t('cond.concBroken')}</p>}
    </section>
  );
}
