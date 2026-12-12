import { useState } from 'react';
import { EXTRA_SOURCES, extraSourceOf } from '../content/srd';
import { usePlayMode } from './settings';
import { useTranslation } from 'react-i18next';
import type { Character, Feature, Localized, SpellEntry } from '../model/schema';
import { isSourceActive, type DerivedSheet } from '../rules';
import { Pips } from './Pips';

type FeatureGroup = 'class' | 'species' | 'background' | 'feat' | 'dm' | 'other';
import { SpellFacts } from './SrdPicker';
import { EntryText, useEntryLabel, useSrdRecord } from './SrdText';
import { useSheet } from './store';
import { EditBlockButton, type Block } from './edit/BlockEditor';

/** Умения и заклинания на листе: названия, описание по нажатию, подготовка заклинаний. */
export function SheetLists({ c, s: sheet, onEdit }: { c: Character; s: DerivedSheet; onEdit: (b: Block) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  // Заклинание предмета: имя, заряды и доступно ли (предмет надет и настроен).
  const itemOf = (sp: SpellEntry): ItemLink | undefined => {
    if (!sp.item) return undefined;
    const it = c.inventory.find((x) => x.id === sp.item!.id);
    if (!it) return undefined;
    const active = isSourceActive(c, it.id);
    return {
      id: it.id, name: loc(it.entry.name), charges: it.charges, active,
      ...(active ? {} : { reason: it.location !== 'equipped' ? 'notEquipped' as const : 'notAttuned' as const }),
    };
  };
  // Фильтры списка заклинаний (§4.10): круг, подготовленные, концентрация, ритуал. Живут в сессии.
  const [flt, setFlt] = useState<SpellFilter>(loadFilter);
  const setFilter = (f: SpellFilter) => { setFlt(f); try { sessionStorage.setItem(FILTER_KEY, JSON.stringify(f)); } catch { /* ничего */ } };
  const levelsAll = [...new Set(c.spells.map((x) => x.level))].sort((a, b) => a - b);
  const shown = c.spells.filter((x) => (flt.level === undefined || x.level === flt.level)
    && (!flt.prepared || x.level === 0 || x.prepared || x.alwaysPrepared)
    && (!flt.conc || x.concentration) && (!flt.ritual || x.ritual));
  const filtered = Boolean(flt.level !== undefined || flt.prepared || flt.conc || flt.ritual);
  const byLevel = new Map<number, SpellEntry[]>();
  for (const s of [...shown].sort((a, b) => loc(a.entry.name).localeCompare(loc(b.entry.name)))) {
    byLevel.set(s.level, [...(byLevel.get(s.level) ?? []), s]);
  }
  const className = (id?: string) => loc(c.classes.find((x) => x.id === id)?.entry.name);

  // Группы: классовые, расовые, предыстория, черты и повышения (по уровню), от мастера, прочее.
  const GROUPS: { key: FeatureGroup; of: Feature['origin'][] }[] = [
    { key: 'class', of: ['class', 'subclass'] },
    { key: 'species', of: ['species'] },
    { key: 'background', of: ['background'] },
    { key: 'feat', of: ['feat'] },
    { key: 'dm', of: ['dm'] },
    { key: 'other', of: ['other'] },
  ];
  // Повышения характеристик, сделанные до того, как они стали записываться в черты.
  const legacyAsi = [...c.modifiers.filter((m) => !m.sourceId && /^(Увеличение характеристик|Ability Score Improvement)/.test(m.label))
    .reduce((acc, m) => acc.set(m.label, [...(acc.get(m.label) ?? []), `${t(`abbr.${m.target.split('.')[1]}`)} +${m.value}`]), new Map<string, string[]>())]
    .map(([label, xs]) => ({ label, text: xs.join(', ') }));
  const classOrder = (f: Feature) => c.classes.findIndex((x) => x.id === f.classId);
  const groups = GROUPS.map((g) => {
    let items = c.features.filter((f) => g.of.includes(f.origin));
    if (g.key === 'feat') items = [...items].sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    if (g.key === 'class') items = [...items].sort((a, b) => classOrder(a) - classOrder(b));
    return { ...g, items };
  }).filter((g) => g.items.length || (g.key === 'feat' && legacyAsi.length));

  return (
    <div className="cols">
      <section className="frame features-panel" id="sec-features">
        <div className="section-head"><h2>{t('sheet.features')}</h2><EditBlockButton block="features" onEdit={onEdit} /></div>
        {c.features.length === 0 && legacyAsi.length === 0 ? <p className="muted">{t('sheet.noFeatures')}</p> : groups.map((g) => (
          <div key={g.key} className="feature-group">
            <h3>{t(`featGroup.${g.key}`)}</h3>
            <ul className="list entries">
              {g.items.map((f) => (
                <FeatureRow key={f.id} f={f} label={loc(f.entry.name)}
                  sub={[g.key === 'feat' ? (f.level ? t('sheet.atLevel', { level: f.level }) : '') : g.key === 'class' ? className(f.classId) : '',
                    EXTRA_SOURCES[extraSourceOf(f.entry.ref?.id)!]?.name].filter(Boolean).join(' · ')} />
              ))}
              {g.key === 'feat' && legacyAsi.map((a) => (
                <li key={a.label}><span>{a.label}: {a.text}</span></li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="frame" id="sec-spells">
        <div className="section-head"><h2>{t('sheet.spells')}</h2><EditBlockButton block="spells" onEdit={onEdit} /></div>
        {c.spells.length > 4 && (
          <div className="spell-filters" role="group" aria-label={t('spellFilter.label')}>
            <select value={flt.level ?? ''} aria-label={t('spellFilter.level')}
              onChange={(e) => setFilter({ ...flt, level: e.target.value === '' ? undefined : Number(e.target.value) })}>
              <option value="">{t('spellFilter.allLevels')}</option>
              {levelsAll.map((l) => <option key={l} value={l}>{l === 0 ? t('sheet.cantrips') : t('sheet.slotLevel', { level: l })}</option>)}
            </select>
            {(['prepared', 'conc', 'ritual'] as const).map((k) => (
              <button key={k} type="button" className={`chip${flt[k] ? ' on' : ''}`} aria-pressed={Boolean(flt[k])}
                onClick={() => setFilter({ ...flt, [k]: !flt[k] })}>{t(`spellFilter.${k}`)}</button>
            ))}
            {filtered && <button type="button" className="link small" onClick={() => setFilter({})}>{t('spellFilter.reset')}</button>}
          </div>
        )}
        {filtered && shown.length === 0 && c.spells.length > 0 && <p className="muted small">{t('spellFilter.nothing')}</p>}
        {c.spells.length === 0 ? <p className="muted">{t('sheet.noSpells')}</p> : (
          [...byLevel.keys()].sort((a, b) => a - b).map((lvl) => (
            <div key={lvl}>
              <h3>{lvl === 0 ? t('sheet.cantrips') : t('sheet.slotLevel', { level: lvl })}</h3>
              <ul className="list entries">
                {byLevel.get(lvl)!.map((s) => <SpellRow key={s.id} s={s} label={loc(s.entry.name)} uses={sheet.spellUses[s.id]} item={itemOf(s)} />)}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

const FILTER_KEY = 'sheet.spellFilter';
interface SpellFilter { level?: number; prepared?: boolean; conc?: boolean; ritual?: boolean }
function loadFilter(): SpellFilter {
  try { return JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? '{}') as SpellFilter; } catch { return {}; }
}

function FeatureRow({ f, label: stored, sub }: { f: Feature; label: string; sub: string }) {
  const label = useEntryLabel(f.entry, 'features') || stored;
  return (
    <li>
      <details>
        <summary>{label || '—'} <span className="muted small">{sub}</span></summary>
        <EntryText entry={f.entry} kind="features" />
      </details>
    </li>
  );
}

interface ItemLink { id: string; name: string; charges?: { max: number; used: number }; active: boolean; reason?: 'notEquipped' | 'notAttuned' }

function SpellRow({ s, label: stored, uses, item }: { s: SpellEntry; label: string; uses?: DerivedSheet['spellUses'][string]; item?: ItemLink }) {
  const label = useEntryLabel(s.entry, 'spells') || stored;
  const { t } = useTranslation();
  const mutate = useSheet((x) => x.mutate);
  const { record } = useSrdRecord(s.entry, 'spells');
  const togglable = s.level > 0 && !s.alwaysPrepared;
  const play = usePlayMode();
  const cost = s.item?.cost ?? 0;
  const left = item?.charges ? item.charges.max - item.charges.used : 0;
  const castFromItem = () => mutate((d) => {
    const x = d.inventory.find((y) => y.id === item!.id);
    if (x?.charges) x.charges.used = Math.min(x.charges.max, x.charges.used + cost);
  }, { key: 'toast.itemCast', params: { name: label, item: item!.name, n: cost, left: Math.max(0, left - cost), max: item!.charges?.max ?? 0 } });
  return (
    <li className={item && !item.active ? 'inactive' : undefined}>
      {s.level > 0 && (
        <input type="checkbox" className="prep" checked={s.prepared || s.alwaysPrepared} disabled={!togglable || play}
          aria-label={t('spell.prepared')} title={s.alwaysPrepared ? t('spell.always') : t('spell.prepared')}
          onChange={(e) => mutate((d) => { const x = d.spells.find((y) => y.id === s.id); if (x) x.prepared = e.target.checked; },
            { key: 'toast.prepared', params: { name: label } })} />
      )}
      <details>
        <summary>
          {label || '—'}
          {s.concentration && <em className="tag" title={t('srd.conc')}>{t('srd.concTag')}</em>}
          {s.ritual && <em className="tag" title={t('srd.ritual')}>{t('srd.ritualTag')}</em>}
          {s.item?.castLevel && <em className="tag" title={t('spell.castLevel', { level: s.item.castLevel })}>{t('spell.castLevelTag', { level: s.item.castLevel })}</em>}
          {s.note && <span className="entry-note">{s.note}</span>}
        </summary>
        {record && <SpellFacts s={record} />}
        <EntryText entry={s.entry} kind="spells" />
        {record?.higher && <><p><strong>{t('srd.higher')}</strong></p><EntryText entry={{ ...s.entry, text: record.higher }} kind="spells" noNote /></>}
      </details>
      {item && (
        <span className="item-spell">
          <span className="free-uses-label">
            ⚜ {item.name}
            {s.item?.dc !== undefined && <span className="muted"> · {t('spell.itemDc', { dc: s.item.dc })}</span>}
            {s.item?.attack !== undefined && <span className="muted"> · {t('spell.itemAttack', { n: s.item.attack })}</span>}
            {!item.active
              ? <span className="warn"> · {t(`spell.item.${item.reason}`)}</span>
              : cost > 0
                ? <span className="muted"> · {t('spell.itemCost', { count: cost })}{item.charges ? ` · ${t('spell.itemCharges', { left, max: item.charges.max })}` : ''}</span>
                : !s.freeUses && <span className="muted"> · {t('spell.atWill')}</span>}
          </span>
          {item.active && cost > 0 && item.charges && (
            <button className="small" disabled={left < cost} onClick={castFromItem}>{t('spell.castFromItem', { count: cost })}</button>
          )}
        </span>
      )}
      {uses && s.freeUses && (!item || item.active) && (
        <span className="free-uses" title={t('spell.freeUsesHint', { left: Math.max(0, uses.max - uses.used), max: uses.max, recharge: t(`recharge.${s.freeUses.recharge}`) })}>
          <span className="free-uses-label">
            {t('spell.free')}{s.freeUses.from ? ` · ${s.freeUses.from}` : ''}
            <span className="muted"> {Math.max(0, uses.max - uses.used)}/{uses.max}</span>
          </span>
          {uses.error ? <span className="warn small">{t('edit.formulaError')}</span> : (
            <Pips total={uses.max} used={Math.min(uses.max, uses.used)} label={`${label}: ${t('spell.free')}`}
              onChange={(u) => mutate((d) => { const x = d.spells.find((y) => y.id === s.id); if (x?.freeUses) x.freeUses.used = Math.max(0, u); },
                { key: 'toast.freeUse', params: { name: label, left: Math.max(0, uses.max - Math.max(0, u)), max: uses.max } })} />
          )}
        </span>
      )}
    </li>
  );
}
