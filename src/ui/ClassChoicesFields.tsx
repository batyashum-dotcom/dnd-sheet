import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Localized, Skill } from '../model/schema';
import type { ClassChoiceOption, ClassPicks } from '../rules';
import { SrdText } from './SrdText';

/** Боевой стиль и компетентность: общие поля мастеров создания и повышения уровня. */
export function ClassChoicesFields({ options, picks, onChange, loc, name }: {
  options: ClassChoiceOption[]; picks: ClassPicks | undefined; onChange: (p: ClassPicks) => void;
  loc: (l?: Localized) => string; name: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const cur = picks ?? {};
  return (
    <>
      {options.map((o) => {
        if (o.kind === 'fightingStyle') {
          return (
            <div key="style" className="choice-group">
              <h3>{t('levelUp.fightingStyle')}</h3>
              {o.options.length === 0 && <p className="muted small">{t('levelUp.noStyles')}</p>}
              <ul className="list">
                {o.options.map((s) => (
                  <li key={s.id} className="spell-option">
                    <label className="radio-line grow">
                      <input type="radio" name={`${name}-style`} checked={cur.style === s.id}
                        onChange={() => onChange({ ...cur, style: s.id })} />
                      {loc(s.name)}
                    </label>
                    {s.text && (
                      <button type="button" className="link small" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                        {open === s.id ? '▲' : t('create.spells.about')}
                      </button>
                    )}
                    {open === s.id && s.text && <div className="srd-detail wide"><SrdText text={loc(s.text)} /></div>}
                  </li>
                ))}
              </ul>
            </div>
          );
        }
        const chosen = (cur.expertise ?? []).filter((s) => o.options.includes(s as Skill));
        const full = chosen.length >= o.choose;
        return (
          <div key="expertise" className="choice-group">
            <h3>{t('levelUp.expertise')} <span className="muted small">({chosen.length}/{o.choose})</span></h3>
            <p className="muted small">{t('levelUp.expertiseHint')}</p>
            {o.options.length === 0 && <p className="muted small">{t('levelUp.noExpertise')}</p>}
            <div className="chips">
              {o.options.map((s) => {
                const on = chosen.includes(s);
                return (
                  <label key={s} className={`chip${on ? ' on' : ''}`}>
                    <input type="checkbox" checked={on} disabled={!on && full}
                      onChange={(e) => onChange({ ...cur, expertise: e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s) })} />
                    {t(`skill.${s}`)}
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}
