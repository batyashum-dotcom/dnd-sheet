import { useMemo } from 'react';
import { ABILITIES } from '../../model/schema';
import { deriveSheet } from '../../rules';
import { NumField, Section } from '../fields';
import { useEditor } from './context';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export function AbilitiesEditor() {
  const { c, mutate, t } = useEditor();
  const s = useMemo(() => deriveSheet(c), [c]);
  return (
    <Section title={t('edit.abilities')}>
      <p className="muted small">{t('edit.abilitiesHint')}</p>
      <div className="grid abilities-edit">
        {ABILITIES.map((a) => {
          const total = s.abilities[a];
          return (
            <div key={a} className="ability-edit">
              <NumField label={t(`ability.${a}`)} value={c.abilities[a].base} min={1} max={30}
                onChange={(v) => v !== undefined && mutate((d) => { d.abilities[a].base = v; })} />
              <span className="muted small">
                {total.value !== c.abilities[a].base ? `→ ${total.value} ` : ''}({signed(total.modifier)})
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
