import { newClass } from '../../model/factory';
import { ABILITIES, CasterProgression, EDITIONS, type CharacterClass } from '../../model/schema';
import { totalLevel } from '../../rules';
import { ItemRow, NumField, Section, SelectField, TextField } from '../fields';
import { setLocalized, useEditor } from './context';

const HIT_DICE = [6, 8, 10, 12] as const;

export function ClassesEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const level = totalLevel(c);
  const edit = (id: string, fn: (cl: CharacterClass) => void) =>
    mutate((d) => {
      const cl = d.classes.find((x) => x.id === id);
      if (cl) fn(cl as CharacterClass);
    });

  return (
    <Section
      title={t('edit.classes')}
      actions={<button onClick={() => mutate((d) => { d.classes.push(newClass(d.baseEdition)); })}>+ {t('edit.addClass')}</button>}
    >
      {c.classes.length === 0 && <p className="muted">{t('edit.noClasses')}</p>}
      {level > 20 && <p className="warn">{t('edit.levelOver20', { level })}</p>}
      {c.classes.map((cl, i) => (
        <ItemRow key={cl.id} removeLabel={t('edit.remove')} onRemove={() => {
          if (confirm(t('edit.removeConfirm', { name: loc(cl.entry.name) || t('edit.class') }))) {
            mutate((d) => { d.classes = d.classes.filter((x) => x.id !== cl.id); });
          }
        }}>
          <TextField label={i === 0 ? t('edit.classStarting') : t('edit.class')} value={loc(cl.entry.name)}
            onChange={(v) => edit(cl.id, (x) => setLocalized(x.entry.name, lang, v))} />
          <NumField label={t('sheet.level')} value={cl.level} min={1} max={20} className="short"
            onChange={(v) => v !== undefined && edit(cl.id, (x) => { x.level = v; })} />
          <SelectField label={t('edit.edition')} value={cl.entry.edition} className="short"
            options={EDITIONS.map((e) => ({ value: e, label: e }))}
            onChange={(v) => edit(cl.id, (x) => { x.entry.edition = v; })} />
          <SelectField label={t('edit.hitDie')} value={String(cl.hitDie)} className="short"
            options={HIT_DICE.map((h) => ({ value: String(h), label: `d${h}` }))}
            onChange={(v) => edit(cl.id, (x) => { x.hitDie = Number(v) as CharacterClass['hitDie']; })} />
          <TextField label={t('edit.subclass')} value={loc(cl.subclass?.name)}
            onChange={(v) => edit(cl.id, (x) => {
              if (!v && !x.subclass) return;
              x.subclass ??= { edition: x.entry.edition, name: {} };
              setLocalized(x.subclass.name, lang, v);
            })} />
          <SelectField label={t('edit.casting')} value={cl.spellcasting?.progression ?? 'none'}
            options={CasterProgression.options.map((p) => ({ value: p, label: t(`progression.${p}`) }))}
            onChange={(v) => edit(cl.id, (x) => {
              x.spellcasting = v === 'none' ? undefined : { ability: x.spellcasting?.ability ?? 'int', progression: v };
            })} />
          {cl.spellcasting && (
            <SelectField label={t('edit.castingAbility')} value={cl.spellcasting.ability} className="short"
              options={ABILITIES.map((a) => ({ value: a, label: t(`ability.${a}`) }))}
              onChange={(v) => edit(cl.id, (x) => { if (x.spellcasting) x.spellcasting.ability = v; })} />
          )}
          <SelectField label={t('edit.unarmoredDefense')} value={cl.unarmoredDefense ?? 'none'}
            options={(['none', 'barbarian', 'monk'] as const).map((u) => ({ value: u, label: t(`unarmored.${u}`) }))}
            onChange={(v) => edit(cl.id, (x) => { x.unarmoredDefense = v === 'none' ? undefined : v; })} />
        </ItemRow>
      ))}
      {c.classes.length > 0 && <p className="muted small">{t('edit.classesHint')}</p>}
    </Section>
  );
}
