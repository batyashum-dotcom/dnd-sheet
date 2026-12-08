import { shouldRemindBackup, useSettings } from './settings';
import { askConfirm } from './confirm';
import { HeaderTools } from './SettingsPanel';
import { Portrait } from './Portrait';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Edition, Localized } from '../model/schema';
import type { CharacterSummary } from '../storage/repo';
import { downloadJson } from './download';
import { sheetHref } from './router';
import { useSheet } from './store';

export function CharacterList() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l: Localized) => l[lang] ?? l.en ?? l.ru ?? '';
  const { list, trash, create, duplicate, remove, restore, purge, exportFile, importFile } = useSheet();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [edition, setEdition] = useState<Edition>('2024');
  const [showTrash, setShowTrash] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const classes = (c: CharacterSummary) =>
    c.classes.length ? c.classes.map((cl) => `${loc(cl.name)} ${cl.level}`).join(' / ') : t('list.noClass');

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = await create(edition, name);
    setCreating(false);
    setName('');
    location.hash = sheetHref(id);
  };

  const settings = useSettings();
  const snoozeBackup = useSettings((x) => x.snoozeBackup);
  const lastChange = list.reduce<string | undefined>((m, x) => (!m || x.updatedAt > m ? x.updatedAt : m), undefined);
  const remind = shouldRemindBackup(settings, lastChange);

  const onExport = async (ids: string[]) => {
    const f = await exportFile(ids);
    downloadJson(f.name, f.json);
  };

  const onImport = async (file: File) => {
    try {
      const { outcome, errors } = await importFile(await file.text(), (existing) =>
        askConfirm({ message: t('list.conflict', { name: existing.info.name || t('list.unnamed') }), confirm: t('list.replace'), cancel: t('list.asCopy') })
          .then((ok) => (ok ? 'replace' : 'copy')),
      );
      const parts = [t('list.imported', { count: outcome.length })];
      if (errors.length) parts.push(t('list.importErrors', { count: errors.length, names: errors.map((e) => e.name ?? `#${e.index + 1}`).join(', ') }));
      setMessage({ kind: errors.length ? 'error' : 'ok', text: parts.join(' ') });
    } catch (e) {
      setMessage({ kind: 'error', text: (e as Error).message });
    }
  };

  return (
    <main className="sheet">
      <header className="frame head">
        <h1>{t('list.title')}</h1>
        <HeaderTools />
      </header>

      <div className="row wrap">
        <button className="primary" onClick={() => setCreating(true)}>+ {t('list.new')}</button>
        <button onClick={() => fileInput.current?.click()}>{t('list.import')}</button>
        {list.length > 0 && <button onClick={() => void onExport(list.map((c) => c.id))}>{t('list.exportAll')}</button>}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void onImport(f);
          }}
        />
      </div>

      {message && (
        <p className={`frame note ${message.kind}`} role="status">
          {message.text} <button className="link" onClick={() => setMessage(null)}>×</button>
        </p>
      )}

      {creating && (
        <form className="frame create" onSubmit={(e) => void onCreate(e)}>
          <label>
            {t('list.name')}
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('list.unnamed')} />
          </label>
          <fieldset>
            <legend>{t('list.baseEdition')}</legend>
            {(['2024', '2014'] as const).map((ed) => (
              <label key={ed} className="radio">
                <input type="radio" name="edition" checked={edition === ed} onChange={() => setEdition(ed)} /> {ed}
              </label>
            ))}
            <p className="muted small">{t('list.editionHint')}</p>
          </fieldset>
          <div className="row">
            <button type="submit" className="primary">{t('list.create')}</button>
            <button type="button" onClick={() => setCreating(false)}>{t('list.cancel')}</button>
          </div>
        </form>
      )}

      {list.length === 0 && !creating && <p className="frame muted">{t('list.empty')}</p>}

      <ul className="cards">
        {list.map((c) => (
          <li key={c.id} className="frame card">
            <a href={sheetHref(c.id)} className="card-main" aria-label={`${c.name || t('list.unnamed')}: ${classes(c)}`}>
              <Portrait name={c.name} src={c.portrait} classKey={c.classKey} size={48} />
              <span>
                <strong>{c.name || t('list.unnamed')}</strong>
                <span className="muted small">{classes(c)}</span>
              </span>
              <span className="ed">{c.baseEdition}</span>
            </a>
            <div className="card-actions">
              <button onClick={() => void duplicate(c.id)}>{t('list.duplicate')}</button>
              <button onClick={() => void onExport([c.id])}>{t('list.export')}</button>
              <button onClick={() => void remove(c.id)}>{t('list.delete')}</button>
            </div>
          </li>
        ))}
      </ul>

      {remind && (
        <div className="frame note backup" role="status">
          <p>{t('list.backupRemind')}</p>
          <div className="row wrap">
            <button className="primary" onClick={() => void onExport(list.map((x) => x.id))}>{t('list.exportAll')}</button>
            <button onClick={snoozeBackup}>{t('list.later')}</button>
          </div>
        </div>
      )}
      <p className="muted small">{t('list.backupHint')}</p>

      {trash.length > 0 && (
        <section className="frame">
          <button className="link" onClick={() => setShowTrash(!showTrash)}>
            {t('list.trash', { count: trash.length })} {showTrash ? '▲' : '▼'}
          </button>
          {showTrash && (
            <>
              <p className="muted small">{t('list.trashHint')}</p>
              <ul className="list">
                {trash.map((c) => (
                  <li key={c.id}>
                    {c.name || t('list.unnamed')}
                    <span className="row push">
                      <button onClick={() => void restore(c.id)}>{t('list.restore')}</button>
                      <button
                        onClick={() => {
                          void askConfirm({ message: t('list.purgeConfirm', { name: c.name || t('list.unnamed') }), confirm: t('list.purge'), danger: true })
                            .then((ok) => { if (ok) void purge(c.id); });
                        }}
                      >
                        {t('list.purge')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
}
