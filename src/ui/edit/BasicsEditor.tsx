import { askConfirm } from '../confirm';
import { EDITIONS, SIZES, type Edition } from '../../model/schema';
import { CheckField, NumField, Section, SelectField, TextField } from '../fields';
import { useSheet } from '../store';
import { setLocalized, useEditor } from './context';

const APPEARANCE = ['age', 'height', 'build', 'skin', 'hair', 'eyes', 'marks', 'attire'] as const;
const NOTES = ['traits', 'ideals', 'bonds', 'flaws', 'backstory', 'free'] as const;

export function BasicsEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const changeEdition = useSheet((s) => s.changeEdition);

  return (
    <>
      <Section title={t('edit.basics')}>
        <div className="grid">
          <SelectField
            label={t('list.baseEdition')}
            value={c.baseEdition}
            options={EDITIONS.map((e) => ({ value: e, label: e }))}
            onChange={(e: Edition) => {
              void askConfirm({ message: t('edit.editionConfirm', { from: c.baseEdition, to: e }), confirm: t('edit.editionChange', { to: e }) })
                .then((ok) => { if (ok) void changeEdition(e); });
            }}
          />
          <TextField
            label={t(c.baseEdition === '2024' ? 'edit.species' : 'edit.race')}
            value={loc(c.info.species?.name)}
            onChange={(v) => mutate((d) => {
              d.info.species ??= { edition: d.baseEdition, name: {} };
              setLocalized(d.info.species.name, lang, v);
            })}
          />
          <TextField
            label={t('edit.background')}
            value={loc(c.info.background?.name)}
            onChange={(v) => mutate((d) => {
              d.info.background ??= { edition: d.baseEdition, name: {} };
              setLocalized(d.info.background.name, lang, v);
            })}
          />
          <TextField label={t('edit.alignment')} value={c.info.alignment} onChange={(v) => mutate((d) => { d.info.alignment = v || undefined; })} />
          <SelectField
            label={t('edit.size')}
            value={c.info.size}
            options={SIZES.map((s) => ({ value: s, label: t(`size.${s}`) }))}
            onChange={(v) => mutate((d) => { d.info.size = v; })}
          />
          {!c.settings.useMilestones && (
            <NumField label={t('edit.xp')} value={c.info.xp} min={0} allowEmpty onChange={(v) => mutate((d) => { d.info.xp = v; })} />
          )}
        </div>
        <div className="checks">
          <CheckField label={t('edit.milestones')} checked={c.settings.useMilestones} onChange={(v) => mutate((d) => { d.settings.useMilestones = v; })} />
          <CheckField label={t('edit.variantEncumbrance')} checked={c.settings.variantEncumbrance} onChange={(v) => mutate((d) => { d.settings.variantEncumbrance = v; })} />
          <CheckField label={t('edit.coinWeight')} checked={c.settings.coinWeight} onChange={(v) => mutate((d) => { d.settings.coinWeight = v; })} />
        </div>
      </Section>

      <Section title={t('edit.appearance')}>
        <div className="grid">
          {APPEARANCE.map((k) => (
            <TextField key={k} label={t(`appearance.${k}`)} value={c.appearance[k]} onChange={(v) => mutate((d) => { d.appearance[k] = v || undefined; })} />
          ))}
        </div>
        <label className="field wide">
          <span>{t('appearance.free')}</span>
          <textarea rows={3} value={c.appearance.free ?? ''} onChange={(e) => { const v = e.target.value; mutate((d) => { d.appearance.free = v || undefined; }); }} />
        </label>
      </Section>

      <Section title={t('edit.notes')}>
        {NOTES.map((k) => (
          <label key={k} className="field wide">
            <span>{t(`notes.${k}`)}</span>
            <textarea rows={k === 'backstory' || k === 'free' ? 4 : 2} value={c.notes[k] ?? ''} onChange={(e) => { const v = e.target.value; mutate((d) => { d.notes[k] = v || undefined; }); }} />
          </label>
        ))}
      </Section>
    </>
  );
}
