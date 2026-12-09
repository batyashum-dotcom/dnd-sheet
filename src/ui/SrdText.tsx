import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { srdEditionOf, type Srd, type SrdFeature, type SrdItem, type SrdSpell } from '../content/srd';
import type { Entry, Localized } from '../model/schema';
import { useSrd } from './useSrd';

export type SrdKind = 'features' | 'spells' | 'items';

/**
 * Текст SRD: абзацы через \n, строки «- …» — список, строки «| … |» — таблица.
 * Разметку **жирный** показываем жирным. Никакого HTML из данных не вставляем.
 */
export function SrdText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith('|')) {
        const cells = lines[i]!.split('|').slice(1, -1).map((s) => s.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      blocks.push(
        <table key={i} className="srd-table"><tbody>
          {rows.map((r, j) => <tr key={j}>{r.map((c, k) => (j === 0 ? <th key={k}>{inline(c)}</th> : <td key={k}>{inline(c)}</td>))}</tr>)}
        </tbody></table>,
      );
    } else if (/^[-•*] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-•*] /.test(lines[i]!)) items.push(lines[i++]!.slice(2));
      blocks.push(<ul key={i}>{items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>);
    } else {
      blocks.push(<p key={i}>{inline(line.replace(/^#+\s*/, ''))}</p>);
      i++;
    }
  }
  return <div className="srd-text">{blocks}</div>;
}

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, i) =>
    part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong>
    : part.startsWith('*') && part.length > 2 ? <em key={i}>{part.slice(1, -1)}</em>
    : part,
  );
}

/** Запись справочника по ссылке персонажа (если справочник загружен). */
export function useSrdRecord<K extends SrdKind>(entry: Entry, kind: K):
  { srd?: Srd; record?: { features: SrdFeature; spells: SrdSpell; items: SrdItem }[K] } {
  const srd = useSrd(srdEditionOf(entry.ref?.source));
  const id = entry.ref?.id;
  if (!srd || !id) return { srd };
  const record = (srd.byId[kind] as Map<string, unknown>).get(id) as { features: SrdFeature; spells: SrdSpell; items: SrdItem }[K] | undefined;
  return { srd, record };
}

/**
 * Название записи на языке интерфейса. Персонажи, созданные до перевода справочника,
 * хранят только английское название — тогда берём русское из справочника по ссылке.
 */
export function useEntryLabel(entry: Entry, kind: SrdKind): string {
  const { i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const { record } = useSrdRecord(entry, kind);
  const own = entry.name[lang];
  if (own) return own;
  const fromSrd = (record as { name?: Localized } | undefined)?.name?.[lang];
  // У предметов имя может быть составным («Длинный меч +1»): справочное берём, только если английские совпадают.
  if (fromSrd && (!entry.name.en || entry.name.en === (record as { name?: Localized }).name?.en)) return fromSrd;
  return entry.name.en ?? entry.name.ru ?? '';
}

/** Описание: из справочника или текст, введённый игроком. */
export function EntryText({ entry, kind, noNote }: { entry: Entry; kind: SrdKind; noNote?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const { record } = useSrdRecord(entry, kind);
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const text = entry.text ? loc(entry.text) : record?.text ? loc(record.text) : '';
  if (!text && entry.ref && !record) return <p className="muted small">{t('srd.loading')}</p>;
  if (!text) return null;
  const notTranslated = !noNote && lang === 'ru' && !entry.text?.ru && record?.text && !record.text.ru;
  return (
    <>
      {notTranslated && <p className="muted small">{t('srd.notTranslated')}</p>}
      <SrdText text={text} />
    </>
  );
}
