import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { newModifier } from '../../model/factory';
import { ABILITIES, SKILLS, type Modifier } from '../../model/schema';
import { formulaScope, isSourceActive, modifierValue } from '../../rules';
import { ItemRow, NumField, Section, SelectField, TextField } from '../fields';
import { useEditor } from './context';

type TFn = ReturnType<typeof useEditor>['t'];

/** Все цели модификаторов, которые понимает src/rules, с подписями. */
export function modifierTargets(t: TFn, extra: string[] = []): { value: string; label: string }[] {
  const list = [
    { value: 'ac', label: t('sheet.ac') },
    { value: 'initiative', label: t('sheet.initiative') },
    { value: 'hp.max', label: t('target.hpMax') },
    { value: 'speed.all', label: `${t('sheet.speed')}: ${t('target.all')}` },
    ...(['walk', 'fly', 'swim', 'climb', 'burrow'] as const).map((k) => ({ value: `speed.${k}`, label: `${t('sheet.speed')}: ${t(`speed.${k}`)}` })),
    ...ABILITIES.map((a) => ({ value: `ability.${a}`, label: `${t('target.ability')}: ${t(`ability.${a}`)}` })),
    { value: 'save.all', label: `${t('target.save')}: ${t('target.all')}` },
    ...ABILITIES.map((a) => ({ value: `save.${a}`, label: `${t('target.save')}: ${t(`ability.${a}`)}` })),
    { value: 'check.all', label: `${t('target.check')}: ${t('target.all')}` },
    ...ABILITIES.map((a) => ({ value: `check.${a}`, label: `${t('target.check')}: ${t(`ability.${a}`)}` })),
    ...SKILLS.map((k) => ({ value: `skill.${k}`, label: `${t('target.skill')}: ${t(`skill.${k}`)}` })),
    { value: 'passive.perception', label: t('sheet.passivePerception') },
    { value: 'attack.all', label: `${t('target.attack')}: ${t('target.all')}` },
    { value: 'spell.dc', label: t('target.spellDC') },
    { value: 'spell.attack', label: t('target.spellAttack') },
  ];
  // Цели, которых нет в списке (например, attack.<id> из импорта), не теряем.
  for (const e of extra) if (!list.some((x) => x.value === e)) list.push({ value: e, label: e });
  return list;
}

/** Короткая запись эффекта: «КД +1», «Сила не меньше 19», «Ловкость +2 (не выше 20)». */
export function useModifierSummary() {
  const { t } = useTranslation();
  const targets = useMemo(() => modifierTargets(t as TFn), [t]);
  return (m: Pick<Modifier, 'target' | 'kind' | 'value' | 'max' | 'when' | 'formula'>) => {
    const name = targets.find((x) => x.value === m.target)?.label ?? m.target;
    const n = m.formula?.trim() || String(m.value);
    const v = m.kind === 'add' ? (m.formula?.trim() ? `+ ${n}` : m.value >= 0 ? `+${m.value}` : `−${-m.value}`) : m.kind === 'atLeast' ? t('modKind.atLeastShort', { n }) : `= ${n}`;
    return `${name} ${v}${m.max !== undefined ? ` (${t('part.max', { max: m.max }).replace('+', '')})` : ''}${m.when ? ` (${t(`modWhen.${m.when}`)})` : ''}`;
  };
}

export function ModifiersEditor() {
  const { c, mutate, t, loc } = useEditor();
  const targets = useMemo(() => modifierTargets(t, c.modifiers.map((m) => m.target)), [t, c.modifiers]);
  const scope = useMemo(() => formulaScope(c), [c]);
  const sources = [
    { value: '', label: t('target.always') },
    ...c.inventory.map((i) => ({ value: i.id, label: `${t('target.item')}: ${loc(i.entry.name) || '—'}` })),
    ...c.features.map((f) => ({ value: f.id, label: `${t('target.feature')}: ${loc(f.entry.name) || '—'}` })),
  ];
  const edit = (id: string, fn: (m: Modifier) => void) =>
    mutate((d) => {
      const m = d.modifiers.find((x) => x.id === id);
      if (m) fn(m);
    });

  return (
    <Section title={t('edit.modifiers')}
      actions={<button onClick={() => mutate((d) => { d.modifiers.push(newModifier('ac', '')); })}>+ {t('edit.addModifier')}</button>}>
      <p className="muted small">{t('edit.modifiersHint')}</p>
      {c.modifiers.map((m) => (
        <ItemRow key={m.id} removeLabel={t('edit.remove')} onRemove={() => mutate((d) => { d.modifiers = d.modifiers.filter((x) => x.id !== m.id); })}>
          <TextField label={t('edit.modLabel')} value={m.label} placeholder={t('edit.modLabelPh')} onChange={(v) => edit(m.id, (x) => { x.label = v; })} />
          <SelectField label={t('edit.modTarget')} value={m.target} options={targets} onChange={(v) => edit(m.id, (x) => { x.target = v; })} />
          <SelectField label={t('edit.modKind')} value={m.kind} className="short"
            options={[{ value: 'add', label: t('modKind.add') }, { value: 'atLeast', label: t('modKind.atLeast') }, { value: 'set', label: t('modKind.set') }] as const}
            onChange={(v) => edit(m.id, (x) => { x.kind = v; })} />
          {!m.formula?.trim() && (
            <NumField label={t('edit.modValue')} value={m.value} min={-99} max={999} className="short" onChange={(v) => v !== undefined && edit(m.id, (x) => { x.value = v; })} />
          )}
          <TextField label={t('edit.modFormula')} value={m.formula ?? ''} placeholder="CHA_MOD"
            onChange={(v) => edit(m.id, (x) => { x.formula = v.trim() ? v : undefined; })} />
          <SelectField label={t('edit.modWhen')} value={m.when ?? ''}
            options={[{ value: '', label: t('modWhen.always') }, ...(['armored', 'lightOrNoArmor', 'noArmor', 'noArmorNoShield'] as const).map((w) => ({ value: w, label: t(`modWhen.${w}`) }))]}
            onChange={(v) => edit(m.id, (x) => { x.when = (v || undefined) as Modifier['when']; })} />
          {m.formula?.trim() && modifierValue(m, scope) === null && <p className="warn small wide">{t('edit.formulaError')}</p>}
          <SelectField label={t('edit.modSource')} value={m.sourceId ?? ''} options={sources}
            onChange={(v) => edit(m.id, (x) => { x.sourceId = v || undefined; })} />
          {m.max !== undefined && <p className="muted small wide">{t('part.max', { max: m.max })}</p>}
          {!isSourceActive(c, m.sourceId) && <p className="warn small wide">{t('edit.modInactive')}</p>}
        </ItemRow>
      ))}
    </Section>
  );
}
