import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASS_CATALOG } from '../content/classes';
import { matches, type Srd, type SrdFeature, type SrdItem, type SrdSpell } from '../content/srd';
import { EDITIONS, type Edition, type Localized } from '../model/schema';
import { SrdText, type SrdKind } from './SrdText';
import { useSrd } from './useSrd';

type Rec = SrdFeature | SrdSpell | SrdItem;
const LIMIT = 60;

/**
 * Выбор записей из справочника SRD: поиск, фильтры, описание по нажатию.
 * Остаётся открытым, чтобы добавить несколько записей подряд.
 */
export function SrdPicker<K extends SrdKind>({ kind, edition: initial, classKey, onPick, onClose }: {
  kind: K;
  edition: Edition;
  /** Начальный фильтр по классу (для умений и заклинаний). */
  classKey?: string;
  onPick: (srd: Srd, rec: { features: SrdFeature; spells: SrdSpell; items: SrdItem }[K]) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const [edition, setEdition] = useState<Edition>(initial);
  const srd = useSrd(edition);
  const [q, setQ] = useState('');
  const [cls, setCls] = useState(classKey ?? '');
  const [level, setLevel] = useState('');
  const [itemKind, setItemKind] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const title = t(`srd.title.${kind as SrdKind}`);
  const [added, setAdded] = useState<Record<string, number>>({});

  const list: Rec[] = useMemo(() => {
    if (!srd) return [];
    const all: Rec[] = srd[kind];
    return all.filter((r) => {
      if (!matches(r.name, q)) return false;
      if (kind === 'spells') {
        const s = r as SrdSpell;
        if (cls && !s.classes.includes(cls as never)) return false;
        if (level !== '' && s.level !== Number(level)) return false;
      } else if (kind === 'features') {
        if (cls && (r as SrdFeature).cls !== cls) return false;
      } else {
        const i = r as SrdItem;
        if (itemKind === 'magic' ? !i.magic : itemKind ? i.kind !== itemKind || i.magic : false) return false;
      }
      return true;
    });
  }, [srd, kind, q, cls, level, itemKind]);

  const meta = (r: Rec): string => {
    if (kind === 'spells') {
      const s = r as SrdSpell;
      return [s.level === 0 ? t('srd.cantrip') : t('sheet.slotLevel', { level: s.level }), loc(srd?.schools[s.school]),
        s.concentration ? t('srd.conc') : '', s.ritual ? t('srd.ritual') : ''].filter(Boolean).join(' · ');
    }
    if (kind === 'features') {
      const f = r as SrdFeature;
      const clsName = CLASS_CATALOG[edition].find((d) => d.key === f.cls)?.name;
      const sub = f.sub ? srd?.subclasses.find((s) => s.id === f.sub)?.name : undefined;
      return `${loc(clsName)} ${f.level}${sub ? ` · ${loc(sub)}` : ''}`;
    }
    const i = r as SrdItem;
    if (i.weapon) return `${i.weapon.damage}${i.weapon.versatileDamage ? `/${i.weapon.versatileDamage}` : ''} ${loc(srd?.damageTypes[i.weapon.damageType])} · ${i.weight} ${t('sheet.lb')}`;
    if (i.armor) return `${i.armor.category === 'shield' ? '+' : t('sheet.ac') + ' '}${i.armor.baseAC} · ${t(`armor.${i.armor.category}`)} · ${i.weight} ${t('sheet.lb')}`;
    return [i.rarity, i.attunement ? t('edit.requiresAttunement') : '', i.weight ? `${i.weight} ${t('sheet.lb')}` : '', i.costGp !== undefined ? `${i.costGp} ${t('coin.gp')}` : ''].filter(Boolean).join(' · ');
  };

  return (
    <div className="srd-picker frame" role="dialog" aria-label={title}>
      <div className="section-head">
        <h3>{title}</h3>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>
      <div className="row wrap filters">
        <input className="grow" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('srd.search')} aria-label={t('srd.search')} autoFocus />
        <select value={edition} onChange={(e) => setEdition(e.target.value as Edition)} aria-label={t('edit.edition')}>
          {EDITIONS.map((e) => <option key={e} value={e}>SRD {e === '2014' ? '5.1' : '5.2'} ({e})</option>)}
        </select>
        {kind !== 'items' && (
          <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label={t('edit.class')}>
            <option value="">{t('srd.allClasses')}</option>
            {CLASS_CATALOG[edition].map((d) => <option key={d.key} value={d.key}>{loc(d.name)}</option>)}
          </select>
        )}
        {kind === 'spells' && (
          <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t('srd.level')}>
            <option value="">{t('srd.allLevels')}</option>
            {Array.from({ length: 10 }, (_, n) => <option key={n} value={n}>{n === 0 ? t('srd.cantrip') : t('sheet.slotLevel', { level: n })}</option>)}
          </select>
        )}
        {kind === 'items' && (
          <select value={itemKind} onChange={(e) => setItemKind(e.target.value)} aria-label={t('srd.itemKind')}>
            <option value="">{t('srd.allItems')}</option>
            {(['weapon', 'armor', 'gear'] as const).map((k) => <option key={k} value={k}>{t(`itemKind.${k}`)}</option>)}
            <option value="magic">{t('srd.magic')}</option>
          </select>
        )}
      </div>

      {!srd ? <p className="muted">{t('srd.loading')}</p> : (
        <>
          <p className="muted small">{t('srd.found', { count: list.length })}{list.length > LIMIT ? ` — ${t('srd.refine', { n: LIMIT })}` : ''}</p>
          <ul className="list srd-results">
            {list.slice(0, LIMIT).map((r) => {
              const expanded = open === r.id;
              const text = 'text' in r && r.text ? loc(r.text) : '';
              return (
                <li key={r.id} className="srd-row">
                  <div className="srd-row-head">
                    <button className="link srd-name" onClick={() => setOpen(expanded ? null : r.id)} aria-expanded={expanded}>
                      {loc(r.name)}
                      {lang === 'ru' && r.name.ru && r.name.en && <span className="muted small"> · {r.name.en}</span>}
                    </button>
                    <span className="muted small">{meta(r)}</span>
                    <button onClick={() => { onPick(srd, r as never); setAdded((a) => ({ ...a, [r.id]: (a[r.id] ?? 0) + 1 })); }}>
                      {added[r.id] ? `✓ ${t('srd.addMore')}` : `+ ${t('srd.add')}`}
                    </button>
                  </div>
                  {expanded && (
                    <div className="srd-detail">
                      {kind === 'spells' && <SpellFacts s={r as SrdSpell} />}
                      {lang === 'ru' && text && !(r as { text?: Localized }).text?.ru && <p className="muted small">{t('srd.notTranslated')}</p>}
                      {text ? <SrdText text={text} /> : <p className="muted small">{t('srd.noText')}</p>}
                      {kind === 'spells' && (r as SrdSpell).higher && <p><strong>{t('srd.higher')}</strong></p>}
                      {kind === 'spells' && (r as SrdSpell).higher && <SrdText text={loc((r as SrdSpell).higher)} />}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="muted small">{t('srd.license')}</p>
    </div>
  );
}

/** Время, дистанция, компоненты, длительность заклинания. */
export function SpellFacts({ s }: { s: SrdSpell }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? '';
  const comps = lang === 'ru' ? s.components.replace('V', 'В').replace('S', 'С').replace('M', 'М') : s.components;
  return (
    <dl className="spell-facts">
      <dt>{t('srd.time')}</dt><dd>{loc(s.time)}{s.ritual ? ` (${t('srd.ritual')})` : ''}</dd>
      <dt>{t('srd.range')}</dt><dd>{loc(s.range)}</dd>
      <dt>{t('srd.components')}</dt><dd>{comps}{s.material ? ` (${s.material})` : ''}</dd>
      <dt>{t('srd.duration')}</dt><dd>{loc(s.duration)}</dd>
    </dl>
  );
}
