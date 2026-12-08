import { useTranslation } from 'react-i18next';
import type { Character, Feature, Localized, SpellEntry } from '../model/schema';
import { SpellFacts } from './SrdPicker';
import { EntryText, useSrdRecord } from './SrdText';
import { useSheet } from './store';
import { EditBlockButton, type Block } from './edit/BlockEditor';

/** Умения и заклинания на листе: названия, описание по нажатию, подготовка заклинаний. */
export function SheetLists({ c, onEdit }: { c: Character; onEdit: (b: Block) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const byLevel = new Map<number, SpellEntry[]>();
  for (const s of [...c.spells].sort((a, b) => loc(a.entry.name).localeCompare(loc(b.entry.name)))) {
    byLevel.set(s.level, [...(byLevel.get(s.level) ?? []), s]);
  }
  const className = (id?: string) => loc(c.classes.find((x) => x.id === id)?.entry.name);

  return (
    <div className="cols">
      <section className="frame">
        <div className="section-head"><h2>{t('sheet.features')}</h2><EditBlockButton block="features" onEdit={onEdit} /></div>
        {c.features.length === 0 ? <p className="muted">{t('sheet.noFeatures')}</p> : (
          <ul className="list entries">
            {c.features.map((f) => <FeatureRow key={f.id} f={f} label={loc(f.entry.name)} sub={f.classId ? className(f.classId) : t(`origin.${f.origin}`)} />)}
          </ul>
        )}
      </section>
      <section className="frame">
        <div className="section-head"><h2>{t('sheet.spells')}</h2><EditBlockButton block="spells" onEdit={onEdit} /></div>
        {c.spells.length === 0 ? <p className="muted">{t('sheet.noSpells')}</p> : (
          [...byLevel.keys()].sort((a, b) => a - b).map((lvl) => (
            <div key={lvl}>
              <h3>{lvl === 0 ? t('sheet.cantrips') : t('sheet.slotLevel', { level: lvl })}</h3>
              <ul className="list entries">
                {byLevel.get(lvl)!.map((s) => <SpellRow key={s.id} s={s} label={loc(s.entry.name)} />)}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function FeatureRow({ f, label, sub }: { f: Feature; label: string; sub: string }) {
  return (
    <li>
      <details>
        <summary>{label || '—'} <span className="muted small">{sub}</span></summary>
        <EntryText entry={f.entry} kind="features" />
      </details>
    </li>
  );
}

function SpellRow({ s, label }: { s: SpellEntry; label: string }) {
  const { t } = useTranslation();
  const mutate = useSheet((x) => x.mutate);
  const { record } = useSrdRecord(s.entry, 'spells');
  const togglable = s.level > 0 && !s.alwaysPrepared;
  return (
    <li>
      {s.level > 0 && (
        <input type="checkbox" className="prep" checked={s.prepared || s.alwaysPrepared} disabled={!togglable}
          aria-label={t('spell.prepared')} title={s.alwaysPrepared ? t('spell.always') : t('spell.prepared')}
          onChange={(e) => mutate((d) => { const x = d.spells.find((y) => y.id === s.id); if (x) x.prepared = e.target.checked; },
            { key: 'toast.prepared', params: { name: label } })} />
      )}
      <details>
        <summary>
          {label || '—'}
          {s.concentration && <em className="tag" title={t('srd.conc')}>{t('srd.concTag')}</em>}
          {s.ritual && <em className="tag" title={t('srd.ritual')}>{t('srd.ritualTag')}</em>}
        </summary>
        {record && <SpellFacts s={record} />}
        <EntryText entry={s.entry} kind="spells" />
        {record?.higher && <><p><strong>{t('srd.higher')}</strong></p><EntryText entry={{ ...s.entry, text: record.higher }} kind="spells" /></>}
      </details>
    </li>
  );
}
