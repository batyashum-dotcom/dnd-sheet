import { useState } from 'react';
import { featureFromSrd } from '../../content/srd';
import { newId } from '../../model/factory';
import type { Feature } from '../../model/schema';
import { ItemRow, NumField, Section, SelectField, TextField } from '../fields';
import { SrdPicker } from '../SrdPicker';
import { setLocalized, useEditor } from './context';

const ORIGINS = ['class', 'subclass', 'species', 'background', 'feat', 'dm', 'other'] as const;

/** Умения и черты: из справочника SRD или свои. Текст SRD показывается на листе. */
export function FeaturesEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const [picker, setPicker] = useState(false);
  const edit = (id: string, fn: (f: Feature) => void) =>
    mutate((d) => { const f = d.features.find((x) => x.id === id); if (f) fn(f as Feature); });
  const classOptions = [{ value: '', label: '—' }, ...c.classes.map((cl) => ({ value: cl.id, label: loc(cl.entry.name) }))];
  const firstSrdClass = c.classes.find((cl) => cl.entry.ref);

  return (
    <Section title={t('sheet.features')} actions={
      <span className="row">
        <button onClick={() => setPicker(true)}>{t('srd.fromSrd')}</button>
        <button onClick={() => mutate((d) => {
          d.features.push({ id: newId(), entry: { edition: c.baseEdition, name: {} }, origin: 'other' });
        })}>+ {t('edit.addFeature')}</button>
        <button onClick={() => mutate((d) => {
          d.features.push({ id: newId(), entry: { edition: c.baseEdition, name: {} }, origin: 'dm' });
        })}>+ {t('edit.addDmFeature')}</button>
        <button onClick={() => mutate((d) => {
          d.features.push({ id: newId(), entry: { edition: c.baseEdition, name: {} }, origin: 'feat', level: Math.max(1, d.classes.reduce((n, x) => n + x.level, 0)) });
        })}>+ {t('edit.addFeat')}</button>
      </span>
    }>
      {picker && (
        <SrdPicker kind="features" edition={firstSrdClass?.entry.edition ?? c.baseEdition} classKey={firstSrdClass?.entry.ref?.id}
          onClose={() => setPicker(false)}
          onPick={(srd, f) => {
            const cl = c.classes.find((x) => x.entry.ref?.id === f.cls && x.entry.edition === srd.edition);
            mutate((d) => { d.features.push(featureFromSrd(srd, f, cl?.id)); }, { key: 'toast.added', params: { name: loc(f.name) } });
          }} />
      )}
      {c.features.length === 0 && <p className="muted">{t('edit.noFeatures')}</p>}
      {c.features.map((f) => (
        <ItemRow key={f.id} removeLabel={t('edit.remove')} onRemove={() => mutate((d) => { d.features = d.features.filter((x) => x.id !== f.id); d.modifiers = d.modifiers.filter((m) => m.sourceId !== f.id); }, { key: 'toast.removed', params: { name: loc(f.entry.name) || '—' } })}>
          <TextField label={f.entry.ref ? `${t('edit.title')} · SRD` : t('edit.title')} value={loc(f.entry.name)}
            onChange={(v) => edit(f.id, (x) => setLocalized(x.entry.name, lang, v))} />
          <SelectField label={t('edit.origin')} value={f.origin} options={ORIGINS.map((o) => ({ value: o, label: t(`origin.${o}`) }))}
            onChange={(v) => edit(f.id, (x) => { x.origin = v; })} />
          {f.origin === 'feat' && (
            <NumField label={t('edit.featLevel')} value={f.level} min={1} max={20} className="short"
              onChange={(v) => edit(f.id, (x) => { if (v) x.level = v; else delete x.level; })} />
          )}
          {c.classes.length > 0 && (
            <SelectField label={t('edit.class')} value={f.classId ?? ''} options={classOptions}
              onChange={(v) => edit(f.id, (x) => { if (v) x.classId = v; else delete x.classId; })} />
          )}
          {!f.entry.ref && (
            <TextField label={t('edit.description')} wide value={loc(f.entry.text)}
              onChange={(v) => edit(f.id, (x) => { x.entry.text ??= {}; setLocalized(x.entry.text, lang, v); })} />
          )}
        </ItemRow>
      ))}
    </Section>
  );
}
