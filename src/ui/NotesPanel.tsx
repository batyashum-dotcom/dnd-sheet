import { useState } from 'react';
import { usePlayMode } from './settings';
import { useTranslation } from 'react-i18next';
import { newId } from '../model/factory';
import type { Character } from '../model/schema';
import { EditBlockButton, type Block } from './edit/BlockEditor';
import { SrdText } from './SrdText';
import { useSheet } from './store';

type Note = Character['journal'][number];
const ABOUT = ['traits', 'ideals', 'bonds', 'flaws', 'backstory', 'free'] as const;

/**
 * Заметки на листе (§4.12): задания, НПС, кодовые фразы, тезисы к разговорам.
 * У каждой заметки заголовок и текст; текст: абзацы, списки «- », **жирный**.
 */
export function NotesPanel({ c, onEdit }: { c: Character; onEdit: (b: Block) => void }) {
  const { t } = useTranslation();
  const mutate = useSheet((x) => x.mutate);
  const [editing, setEditing] = useState<string | null>(null);
  const play = usePlayMode();
  const [draft, setDraft] = useState<{ title: string; text: string }>({ title: '', text: '' });
  const about = ABOUT.filter((k) => c.notes[k]?.trim());
  const looks = c.appearance.free?.trim();

  const start = (n: Note) => { setEditing(n.id); setDraft({ title: n.title, text: n.text }); };
  const add = () => {
    const id = newId();
    mutate((d) => { d.journal.unshift({ id, title: '', text: '' }); }, { key: 'toast.noteAdded' });
    setEditing(id);
    setDraft({ title: '', text: '' });
  };
  const save = (id: string) => {
    mutate((d) => {
      const n = d.journal.find((x) => x.id === id);
      if (n) { n.title = draft.title.trim(); n.text = draft.text; }
    }, { key: 'toast.noteSaved', params: { name: draft.title.trim() || t('notes.untitled') } });
    setEditing(null);
  };
  const remove = (n: Note) =>
    mutate((d) => { d.journal = d.journal.filter((x) => x.id !== n.id); }, { key: 'toast.removed', params: { name: n.title || t('notes.untitled') } });
  const move = (i: number, dir: -1 | 1) =>
    mutate((d) => { const [x] = d.journal.splice(i, 1); d.journal.splice(i + dir, 0, x!); });

  return (
    <section className="frame notes-panel" id="sec-notes" aria-labelledby="notes-title">
      <div className="section-head">
        <h2 id="notes-title">{t('notes.title')}</h2>
        <span className="row">
          <button onClick={add}>+ {t('notes.add')}</button>
          <EditBlockButton block="notes" onEdit={onEdit} />
        </span>
      </div>
      {c.journal.length === 0 && !about.length && !looks && <p className="muted small">{t('notes.empty')}</p>}
      {c.journal.map((n, i) => editing === n.id ? (
        <form key={n.id} className="note-edit" onSubmit={(e) => { e.preventDefault(); save(n.id); }}>
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t('notes.titlePh')} aria-label={t('notes.titleLabel')} autoFocus />
          <textarea rows={8} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder={t('notes.textPh')} aria-label={t('notes.textLabel')} />
          <div className="row">
            <button type="submit" className="primary">{t('notes.save')}</button>
            <button type="button" onClick={() => setEditing(null)}>{t('notes.cancel')}</button>
          </div>
        </form>
      ) : (
        <details key={n.id} className="note">
          <summary>{n.title || <span className="muted">{t('notes.untitled')}</span>}</summary>
          {n.text.trim() ? <SrdText text={n.text} /> : <p className="muted small">{t('notes.noText')}</p>}
          <div className="row note-tools">
            <button className="small" onClick={() => start(n)}>✎ {t('notes.edit')}</button>
            <button className="small" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('notes.up')}>↑</button>
            <button className="small" disabled={i === c.journal.length - 1} onClick={() => move(i, 1)} aria-label={t('notes.down')}>↓</button>
            <span className="grow" />
            {!play && <button className="small" onClick={() => remove(n)}>{t('edit.remove')}</button>}
          </div>
        </details>
      ))}
      {(about.length > 0 || looks) && (
        <details className="note about">
          <summary>{t('notes.about')}</summary>
          {looks && <><h4>{t('appearance.free')}</h4><SrdText text={looks} /></>}
          {about.map((k) => <div key={k}><h4>{t(`notes.${k}`)}</h4><SrdText text={c.notes[k]!} /></div>)}
        </details>
      )}
    </section>
  );
}
