import { useMemo } from 'react';
import { deriveSheet } from '../../rules';
import { NumField, Section } from '../fields';
import { useEditor } from './context';

const SPEEDS = ['fly', 'swim', 'climb', 'burrow'] as const;

export function VitalsEditor() {
  const { c, mutate, t } = useEditor();
  const s = useMemo(() => deriveSheet(c), [c]);
  return (
    <Section title={t('edit.vitals')}>
      <div className="grid">
        <NumField label={t('edit.hpCurrent')} value={c.hp.current} min={0}
          onChange={(v) => v !== undefined && mutate((d) => { d.hp.current = v; })} />
        <NumField label={t('edit.hpTemp')} value={c.hp.temp} min={0}
          onChange={(v) => v !== undefined && mutate((d) => { d.hp.temp = v; })} />
        <NumField label={t('edit.hpMaxOverride')} value={c.hp.maxOverride} min={1} allowEmpty
          onChange={(v) => mutate((d) => { d.hp.maxOverride = v; })} />
      </div>
      <p className="muted small">{t('edit.hpMaxHint', { value: s.hp.max.calculated })}</p>
      {c.hp.current < s.hp.max.value && (
        <button onClick={() => mutate((d) => { d.hp.current = s.hp.max.value; })}>
          {t('edit.hpFull', { value: s.hp.max.value })}
        </button>
      )}

      <h3>{t('sheet.speed')}, {t('sheet.ft')}</h3>
      <div className="grid">
        <NumField label={t('speed.walk')} value={c.movement.walk} min={0} max={500}
          onChange={(v) => v !== undefined && mutate((d) => { d.movement.walk = v; })} />
        {SPEEDS.map((k) => (
          <NumField key={k} label={t(`speed.${k}`)} value={c.movement[k]} min={0} max={500} allowEmpty
            onChange={(v) => mutate((d) => { d.movement[k] = v; })} />
        ))}
      </div>
    </Section>
  );
}
