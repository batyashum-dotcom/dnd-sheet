import { useMemo, useState } from 'react';
import { spellFromSrd } from '../../content/srd';
import { newId } from '../../model/factory';
import { Recharge, type SpellEntry } from '../../model/schema';
import { deriveSheet } from '../../rules';
import { CheckField, ItemRow, NumField, Section, SelectField, TextField } from '../fields';
import { SrdPicker } from '../SrdPicker';
import { setLocalized, useEditor } from './context';

/** Известные/подготовленные заклинания: из справочника SRD или свои. */
export function SpellsEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const [picker, setPicker] = useState(false);
  const uses = useMemo(() => deriveSheet(c).spellUses, [c]);
  const edit = (id: string, fn: (s: SpellEntry) => void) =>
    mutate((d) => { const s = d.spells.find((x) => x.id === id); if (s) fn(s as SpellEntry); });
  const casters = c.classes.filter((cl) => cl.spellcasting && cl.spellcasting.progression !== 'none');
  const firstCaster = casters.find((cl) => cl.entry.ref) ?? casters[0];
  const classOptions = [{ value: '', label: '—' }, ...c.classes.map((cl) => ({ value: cl.id, label: loc(cl.entry.name) }))];
  const sorted = [...c.spells].sort((a, b) => a.level - b.level || loc(a.entry.name).localeCompare(loc(b.entry.name)));

  return (
    <Section title={t('sheet.spells')} actions={
      <span className="row">
        <button onClick={() => setPicker(true)}>{t('srd.fromSrd')}</button>
        <button onClick={() => mutate((d) => {
          d.spells.push({ id: newId(), entry: { edition: c.baseEdition, name: {} }, level: 1, prepared: false, alwaysPrepared: false, concentration: false, ritual: false, ...(firstCaster ? { classId: firstCaster.id } : {}) });
        })}>+ {t('edit.addSpell')}</button>
      </span>
    }>
      {picker && (
        <SrdPicker kind="spells" edition={firstCaster?.entry.edition ?? c.baseEdition} classKey={firstCaster?.entry.ref?.id}
          onClose={() => setPicker(false)}
          onPick={(srd, s) => {
            const cl = casters.find((x) => x.entry.ref?.id && s.classes.includes(x.entry.ref.id as never)) ?? firstCaster;
            mutate((d) => { d.spells.push(spellFromSrd(srd, s, cl?.id)); }, { key: 'toast.added', params: { name: loc(s.name) } });
          }} />
      )}
      {c.spells.length === 0 && <p className="muted">{t('edit.noSpells')}</p>}
      {sorted.map((s) => (
        <ItemRow key={s.id} removeLabel={t('edit.remove')} onRemove={() => mutate((d) => { d.spells = d.spells.filter((x) => x.id !== s.id); }, { key: 'toast.removed', params: { name: loc(s.entry.name) || '—' } })}>
          <TextField label={s.entry.ref ? `${t('edit.title')} · SRD` : t('edit.title')} value={loc(s.entry.name)}
            onChange={(v) => edit(s.id, (x) => setLocalized(x.entry.name, lang, v))} />
          <NumField label={t('srd.level')} value={s.level} min={0} max={9} className="short"
            onChange={(v) => v !== undefined && edit(s.id, (x) => { x.level = v; })} />
          {c.classes.length > 1 && (
            <SelectField label={t('edit.class')} value={s.classId ?? ''} options={classOptions}
              onChange={(v) => edit(s.id, (x) => { if (v) x.classId = v; else delete x.classId; })} />
          )}
          <div className="checks">
            <CheckField label={t('spell.prepared')} checked={s.prepared} onChange={(v) => edit(s.id, (x) => { x.prepared = v; })} />
            <CheckField label={t('spell.always')} checked={s.alwaysPrepared} onChange={(v) => edit(s.id, (x) => { x.alwaysPrepared = v; })} />
            <CheckField label={t('srd.conc')} checked={s.concentration} onChange={(v) => edit(s.id, (x) => { x.concentration = v; })} />
            <CheckField label={t('srd.ritual')} checked={s.ritual} onChange={(v) => edit(s.id, (x) => { x.ritual = v; })} />
          </div>
          <div className="checks wide">
            <CheckField label={t('edit.freeUses')} checked={Boolean(s.freeUses)}
              onChange={(v) => edit(s.id, (x) => { if (v) x.freeUses = { max: '1', used: 0, recharge: 'long' }; else delete x.freeUses; })} />
          </div>
          {s.freeUses && (
            <>
              <TextField label={t('edit.freeMax')} value={s.freeUses.max} placeholder="1, PB, CHA_MOD"
                onChange={(v) => edit(s.id, (x) => { if (x.freeUses) x.freeUses.max = v; })} />
              <SelectField label={t('edit.recharge')} value={s.freeUses.recharge} className="short"
                options={Recharge.options.map((o) => ({ value: o, label: t(`recharge.${o}`) }))}
                onChange={(v) => edit(s.id, (x) => { if (x.freeUses) x.freeUses.recharge = v; })} />
              <TextField label={t('edit.freeFrom')} value={s.freeUses.from ?? ''} placeholder={t('edit.freeFromPh')}
                onChange={(v) => edit(s.id, (x) => { if (x.freeUses) x.freeUses.from = v || undefined; })} />
              <span className={uses[s.id]?.error ? 'warn small' : 'muted small'}>
                {uses[s.id]?.error ? `${t('edit.formulaError')}: ${uses[s.id]!.error}` : `= ${uses[s.id]?.max ?? 0}`}
              </span>
            </>
          )}
          {c.inventory.length > 0 && (
            <SelectField label={t('edit.fromItem')} value={s.item?.id ?? ''}
              options={[{ value: '', label: '—' }, ...c.inventory.map((it) => ({ value: it.id, label: loc(it.entry.name) || '—' }))]}
              onChange={(v) => edit(s.id, (x) => {
                if (!v) { delete x.item; return; }
                x.item = { ...(x.item ?? {}), id: v };
                x.alwaysPrepared = true;
              })} />
          )}
          {s.item && (
            <NumField label={t('edit.itemCost')} value={s.item.cost} min={0} max={50} allowEmpty className="short"
              onChange={(v) => edit(s.id, (x) => { if (!x.item) return; if (v) x.item.cost = v; else delete x.item.cost; })} />
          )}
          {s.item && (
            <NumField label={t('edit.itemDc')} value={s.item.dc} min={1} max={30} allowEmpty className="short"
              onChange={(v) => edit(s.id, (x) => { if (!x.item) return; if (v) x.item.dc = v; else delete x.item.dc; })} />
          )}
          <TextField label={t('edit.note')} wide value={s.note ?? ''} placeholder={t('edit.spellNotePh')}
            onChange={(v) => edit(s.id, (x) => { x.note = v || undefined; })} />
        </ItemRow>
      ))}
    </Section>
  );
}
