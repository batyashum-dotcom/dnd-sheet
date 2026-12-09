import { useMemo } from 'react';
import { missingClassResources, syncClassResources } from '../../content/classResources';
import { newId, newResource } from '../../model/factory';
import { Recharge, type Character, type Resource } from '../../model/schema';
import { deriveSheet } from '../../rules';
import { ItemRow, Section, SelectField, TextField } from '../fields';
import { setLocalized, useEditor } from './context';

export function ResourcesEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const s = useMemo(() => deriveSheet(c), [c]);
  const missing = useMemo(() => missingClassResources(c), [c]);
  const edit = (id: string, fn: (r: Resource) => void) =>
    mutate((d) => {
      const r = d.resources.find((x) => x.id === id);
      if (r) fn(r as Resource);
    });

  return (
    <Section title={t('sheet.resources')}
      actions={<>
        {missing > 0 && <button onClick={() => mutate((d) => { syncClassResources(d.resources as Resource[], d as Character, newId); }, { key: 'toast.classResources', params: { n: missing } })}>
          + {t('edit.addClassResources', { n: missing })}</button>}
        <button onClick={() => mutate((d) => { d.resources.push(newResource()); })}>+ {t('edit.addResource')}</button>
      </>}>
      <p className="muted small">{t('edit.formulaHint')}</p>
      {c.resources.map((r) => {
        const result = s.resources.find((x) => x.id === r.id);
        return (
          <ItemRow key={r.id} removeLabel={t('edit.remove')} onRemove={() => mutate((d) => { d.resources = d.resources.filter((x) => x.id !== r.id); })}>
            <TextField label={t('edit.resourceName')} value={loc(r.name)} onChange={(v) => edit(r.id, (x) => setLocalized(x.name, lang, v))} />
            <TextField label={t('edit.formula')} value={r.max} placeholder="PB" onChange={(v) => edit(r.id, (x) => { x.max = v; })} />
            <SelectField label={t('edit.recharge')} value={r.recharge} className="short"
              options={Recharge.options.map((o) => ({ value: o, label: t(`recharge.${o}`) }))}
              onChange={(v) => edit(r.id, (x) => { x.recharge = v; })} />
            <span className={result?.error ? 'warn small wide' : 'muted small wide'}>
              {result?.error ? `${t('edit.formulaError')}: ${result.error}` : `= ${result?.max ?? 0}`}
            </span>
          </ItemRow>
        );
      })}
    </Section>
  );
}
