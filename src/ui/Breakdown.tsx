import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Localized } from '../model/schema';
import type { Computed, Part } from '../rules';

/**
 * Расшифровка числа (§4.3): нажатие на значение открывает окошко
 * «из чего сложилось» — чтобы быстро ответить мастеру.
 */

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export interface ExplainRow { label: ReactNode; value?: string; muted?: boolean }

/** Одно открытое окошко на странице: открытие нового закрывает прежнее. */
let closeOpen: (() => void) | null = null;

export function Explain({ display, title, rows, total, note, className = 'stat', valueText }: {
  display: ReactNode; valueText?: string; title: string; rows: ExplainRow[]; total?: string; note?: ReactNode; className?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const close = () => setOpen(false);
  const toggle = () => {
    if (open) return close();
    closeOpen?.();
    closeOpen = close;
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = pop.current.offsetWidth, h = pop.current.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const below = r.bottom + 6;
    const top = below + h > window.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
    setPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!pop.current?.contains(el) && !btn.current?.contains(el)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.current?.focus(); } };
    const onScroll = () => close();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      if (closeOpen === close) closeOpen = null;
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <button ref={btn} type="button" className={`explain ${className}`} onClick={toggle} aria-expanded={open}
        aria-label={`${title}: ${valueText ?? (typeof display === 'string' || typeof display === 'number' ? display : '')} — ${t('part.how')}`}>
        {display}
      </button>
      {open && (
        <div ref={pop} className="explain-pop" role="dialog" aria-label={title}
          style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden', top: 0, left: 0 }}>
          <div className="explain-title">{title}</div>
          <table>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={r.muted ? 'muted' : ''}><td>{r.label}</td><td className="num">{r.value}</td></tr>
              ))}
              {total !== undefined && <tr className="explain-total"><td>{t('part.total')}</td><td className="num">{total}</td></tr>}
            </tbody>
          </table>
          {note && <p className="small explain-note">{note}</p>}
        </div>
      )}
    </>
  );
}

/** Подпись слагаемого на языке интерфейса. */
export function usePartLabel() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  return (p: Part): string => {
    const name = p.name ? loc(p.name) : '';
    if (!p.key) return name || p.label;
    const base = t(p.key, { ...p.params, name });
    if (p.key.startsWith('ability.') && p.params?.max !== undefined) return `${base} (${t('part.max', { max: p.params.max })})`;
    return base;
  };
}

/** Число из расчёта с расшифровкой по нажатию. */
export function Stat({ c, sign = false, title, extra, suffix }: {
  c: Computed; sign?: boolean; title: string; extra?: ExplainRow[]; suffix?: string;
}) {
  const { t } = useTranslation();
  const label = usePartLabel();
  const fmt = (n: number) => (sign ? signed(n) : String(n));
  const rows: ExplainRow[] = c.parts.map((p, i) => ({ label: label(p), value: i === 0 && !sign && p.value >= 0 ? String(p.value) : signed(p.value) }));
  const note = c.overridden
    ? t('part.overridden', { value: c.value, calculated: fmt(c.calculated) })
    : c.modified ? t('part.modifiedNote') : undefined;
  return (
    <Explain display={<>{fmt(c.value)}{suffix ? ` ${suffix}` : ''}</>} valueText={`${fmt(c.value)}${suffix ? ` ${suffix}` : ''}`} title={title}
      rows={[...rows, ...(extra ?? [])]} total={c.overridden ? undefined : fmt(c.value)} note={note}
      className={c.overridden ? 'stat overridden' : c.modified ? 'stat modified' : 'stat'} />
  );
}
