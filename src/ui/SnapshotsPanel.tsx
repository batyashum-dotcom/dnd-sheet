import { askConfirm } from './confirm';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Localized, Snapshot } from '../model/schema';
import { deriveSheet } from '../rules';
import { useSheet } from './store';

/** Снимки персонажа: сохранить вручную, посмотреть (только чтение), восстановить (§4.16). */
export function SnapshotsPanel({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l: Localized) => l[lang] ?? l.en ?? l.ru ?? '';
  const { snapshots, takeSnapshot, restoreSnapshot } = useSheet();
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [label, setLabel] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(async () => setList(await snapshots()), [snapshots]);
  useEffect(() => { void reload(); }, [reload]);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <section className="frame snapshots">
      <div className="section-head">
        <h2>{t('snapshots.title')}</h2>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>
      <p className="muted small">{t('snapshots.hint')}</p>
      <form className="row wrap" onSubmit={async (e) => {
        e.preventDefault();
        await takeSnapshot(label.trim() || t('snapshots.defaultLabel'));
        setLabel('');
        await reload();
      }}>
        <input className="grow" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('snapshots.labelPh')} aria-label={t('snapshots.label')} />
        <button type="submit" className="primary">{t('snapshots.save')}</button>
      </form>

      {list === null ? <p className="muted">{t('list.loading')}</p> : list.length === 0 ? <p className="muted">{t('snapshots.empty')}</p> : (
        <ul className="list">
          {list.map((snap) => {
            const expanded = open === snap.id;
            const d = expanded ? deriveSheet(snap.data) : null;
            return (
              <li key={snap.id} className="snapshot">
                <div className="snap-row">
                  <span>
                    <strong>{snap.label}</strong>{' '}
                    <span className="muted small">{fmt(snap.createdAt)} · {snap.auto ? t('snapshots.auto') : t('snapshots.manual')}</span>
                  </span>
                  <span className="row push">
                    <button onClick={() => setOpen(expanded ? null : snap.id)} aria-expanded={expanded}>{t('snapshots.view')}</button>
                    <button onClick={async () => {
                      if (!(await askConfirm({ message: t('snapshots.restoreConfirm', { label: snap.label }), confirm: t('snapshots.restore') }))) return;
                      await restoreSnapshot(snap.id);
                      await reload();
                    }}>{t('snapshots.restore')}</button>
                  </span>
                </div>
                {d && (
                  <p className="snap-preview small">
                    {snap.data.info.name || t('list.unnamed')} · {snap.data.classes.map((cl) => `${loc(cl.entry.name)} ${cl.level}`).join(' / ') || t('list.noClass')}
                    {' · '}{t('sheet.ac')} {d.armorClass.value} · {t('sheet.hp')} {d.hp.current}/{d.hp.max.value}
                    {' · '}{(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((a) => `${t(`abbr.${a}`)} ${d.abilities[a].value}`).join(', ')}
                    {' · '}{t('snapshots.items', { count: snap.data.inventory.length })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
