import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASS_CATALOG } from '../content/classes';
import type { Srd } from '../content/srd';
import type { Edition, Localized } from '../model/schema';
import { pickedSpells, type PickedSpells, type SpellPick } from '../rules';
import { SpellFacts } from './SrdPicker';
import { SrdText } from './SrdText';

/**
 * Выбор заклинаний одной группы (класс, черта, раса): поиск, счётчик, описание.
 * Используется мастером создания и мастером повышения уровня.
 */
export function SpellPickGroup({ p, picked, edition, onSet, srd, loc, taken }: {
  p: SpellPick; picked: PickedSpells; edition: Edition; onSet: (key: string, ids: string[]) => void;
  srd: Srd; loc: (l?: Localized) => string; taken: string[];
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const chosen = pickedSpells(picked, p);
  const full = chosen.length >= p.choose;
  const setList = (ids: string[]) => onSet(p.key, ids);
  const q = query.trim().toLowerCase();
  const shown = p.from.filter((id) => {
    if (!q) return true;
    const s = srd.byId.spells.get(id)!;
    return [s.name.ru, s.name.en].some((n) => n?.toLowerCase().includes(q));
  });
  const levels = [...new Set(shown.map((id) => srd.byId.spells.get(id)!.level))];
  const title = p.cantrips ? t('create.spells.cantrips') : p.exactLevel ? t('create.spells.exact', { level: p.exactLevel }) : p.maxLevel > 1 ? t('create.spells.upTo', { max: p.maxLevel }) : t('create.spells.level1');

  return (
    <div className="choice-group spell-pick">
      <h3>{loc(p.label)} · {title} <span className="muted small">({chosen.length}/{p.choose})</span></h3>
      {p.arcanum && <p className="small">{t('create.spells.arcanumHint')}</p>}
      {p.prepared !== undefined && <p className="small">{t('create.spells.book', { count: p.choose, prepared: Math.min(p.prepared, p.choose) })}</p>}
      {p.listChoice && (
        <div className="chips" role="radiogroup" aria-label={t('create.spells.pickList')}>
          <span className="small">{t('create.spells.pickList')}:</span>
          {p.listChoice.options.map((k) => {
            const on = picked.spells?.[p.listChoice!.key]?.[0] === k;
            const def = CLASS_CATALOG[edition].find((x) => x.key === k)!;
            return (
              <label key={k} className={`chip${on ? ' on' : ''}`}>
                <input type="radio" name={p.listChoice!.key} checked={on}
                  onChange={() => onSet(p.listChoice!.key, [k])} />
                {loc(def.name)}
              </label>
            );
          })}
        </div>
      )}
      {p.listChoice && !p.lists.length ? null : (
        <>
          {p.from.length > 12 && (
            <input type="search" className="spell-search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t('create.spells.search')} aria-label={t('create.spells.search')} />
          )}
          {chosen.length > 0 && (
            <p className="small">{t('create.spells.chosen')}: {chosen.map((id) => loc(srd.byId.spells.get(id)?.name)).join(', ')}</p>
          )}
          <div className="spell-pick-list">
            {levels.map((lvl) => (
              <div key={lvl}>
                {!p.cantrips && <h4>{t('sheet.slotLevel', { level: lvl })}</h4>}
                <ul className="list">
                  {shown.filter((id) => srd.byId.spells.get(id)!.level === lvl).map((id) => {
                    const s = srd.byId.spells.get(id)!;
                    const on = chosen.includes(id);
                    const elsewhere = taken.includes(id);
                    return (
                      <li key={id} className="spell-option">
                        <label className="check grow">
                          <input type="checkbox" checked={on} disabled={elsewhere || (!on && full)}
                            onChange={(e) => setList(e.target.checked ? [...chosen, id] : chosen.filter((x) => x !== id))} />
                          <span>{loc(s.name)}{s.concentration && <em className="tag" title={t('srd.conc')}>{t('srd.concTag')}</em>}{s.ritual && <em className="tag" title={t('srd.ritual')}>{t('srd.ritualTag')}</em>}
                            {elsewhere && <span className="muted small"> · {t('create.spells.elsewhere')}</span>}</span>
                        </label>
                        <button type="button" className="link small" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                          {open === id ? '▲' : t('create.spells.about')}
                        </button>
                        {open === id && (
                          <div className="srd-detail wide">
                            <SpellFacts s={s} />
                            <SrdText text={loc(s.text)} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {shown.length === 0 && <p className="muted small">{t('create.spells.nothing')}</p>}
          </div>
        </>
      )}
    </div>
  );
}
