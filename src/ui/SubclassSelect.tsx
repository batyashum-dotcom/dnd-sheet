import { useTranslation } from 'react-i18next';
import { EXTRA_SOURCES, subclassesOf, type ExtraSource, type Srd } from '../content/srd';
import type { Localized } from '../model/schema';
import { useSettings } from './settings';
import { SrdText } from './SrdText';

/**
 * Выбор подкласса: SRD, затем дополнительные источники (OGL) группами с названием книги.
 * Под списком — описание выбранного подкласса (если есть) и пометка источника.
 */
export function SubclassSelect({ srd, cls, value, onChange, empty, label }: {
  srd: Srd | undefined; cls: string; value: string; onChange: (id: string) => void;
  /** Первая пустая строка списка («выбрать позже», «другой…»). */
  empty: { text: string; last?: boolean };
  label: string;
}) {
  const { i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const extra = useSettings((s) => s.extraSources);
  const all = subclassesOf(srd, cls, extra);
  const srdSubs = all.filter((s) => !s.src);
  const bySrc = (Object.keys(EXTRA_SOURCES) as ExtraSource[]).map((src) => ({ src, subs: all.filter((s) => s.src === src) })).filter((g) => g.subs.length);
  const cur = all.find((s) => s.id === value);
  const sorted = <T extends { name: Localized }>(xs: T[]) => [...xs].sort((a, b) => loc(a.name).localeCompare(loc(b.name)));
  const emptyOpt = <option value="">{empty.text}</option>;
  return (
    <>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {!empty.last && emptyOpt}
        {bySrc.length ? <optgroup label="SRD">{srdSubs.map((s) => <option key={s.id} value={s.id}>{loc(s.name)}</option>)}</optgroup>
          : srdSubs.map((s) => <option key={s.id} value={s.id}>{loc(s.name)}</option>)}
        {bySrc.map((g) => (
          <optgroup key={g.src} label={EXTRA_SOURCES[g.src].name}>
            {sorted(g.subs).map((s) => <option key={s.id} value={s.id}>{loc(s.name)}</option>)}
          </optgroup>
        ))}
        {empty.last && emptyOpt}
      </select>
      {cur?.src && <p className="muted small">{EXTRA_SOURCES[cur.src].name} · {EXTRA_SOURCES[cur.src].publisher} · OGL 1.0a</p>}
      {cur?.text && loc(cur.text) && (
        <details className="srd-detail">
          <summary className="small">{loc(cur.name)}</summary>
          <SrdText text={loc(cur.text)} />
        </details>
      )}
    </>
  );
}
