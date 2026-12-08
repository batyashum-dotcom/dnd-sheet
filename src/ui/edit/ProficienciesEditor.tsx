import { useMemo } from 'react';
import { ABILITIES, type ProficiencyLevel } from '../../model/schema';
import { deriveSheet, skillsByAbility } from '../../rules';
import { CheckField, ItemRow, ListField, Section, SelectField, TextField } from '../fields';
import { useEditor } from './context';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const ARMOR = ['light', 'medium', 'heavy', 'shield'] as const;
const WEAPONS = ['simple', 'martial'] as const;
const LEVELS = ['0', '1', '2'] as const;
const TOOL_LEVELS = ['0.5', '1', '2'] as const;

const toggle = (list: string[], v: string, on: boolean) =>
  on ? [...new Set([...list, v])] : list.filter((x) => x !== v);

export function ProficienciesEditor() {
  const { c, mutate, t } = useEditor();
  const s = useMemo(() => deriveSheet(c), [c]);
  const p = c.proficiencies;
  const otherWeapons = p.weapons.filter((w) => !(WEAPONS as readonly string[]).includes(w));

  return (
    <Section title={t('edit.proficiencies')}>
      <h3>{t('sheet.saves')}</h3>
      <div className="checks">
        {ABILITIES.map((a) => (
          <CheckField key={a} label={`${t(`ability.${a}`)} ${signed(s.saves[a].value)}`} checked={p.saves.includes(a)}
            onChange={(on) => mutate((d) => { d.proficiencies.saves = toggle(d.proficiencies.saves, a, on) as typeof d.proficiencies.saves; })} />
        ))}
      </div>

      <h3>{t('sheet.skills')}</h3>
      {skillsByAbility().map((g) => (
        <div key={g.ability} className="skill-group">
          <h4>{t(`ability.${g.ability}`)}</h4>
          <div className="grid skills-edit">
            {[...g.skills].sort((x, y) => t(`skill.${x}`).localeCompare(t(`skill.${y}`))).map((k) => (
              <div key={k} className="skill-edit">
                <SelectField
                  label={t(`skill.${k}`)}
                  value={String(p.skills[k] ?? 0) as (typeof LEVELS)[number]}
                  options={LEVELS.map((l) => ({ value: l, label: t(`prof.${l}`) }))}
                  onChange={(v) => mutate((d) => {
                    const lvl = Number(v) as ProficiencyLevel;
                    if (lvl === 0) delete d.proficiencies.skills[k];
                    else d.proficiencies.skills[k] = lvl;
                  })}
                />
                <span className="total">{signed(s.skills[k].value)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <CheckField label={t('edit.jackOfAllTrades')} checked={p.jackOfAllTrades}
        onChange={(v) => mutate((d) => { d.proficiencies.jackOfAllTrades = v; })} />

      <h3>{t('edit.armorWeapons')}</h3>
      <div className="checks">
        {ARMOR.map((a) => (
          <CheckField key={a} label={t(`armor.${a}`)} checked={p.armor.includes(a)}
            onChange={(on) => mutate((d) => { d.proficiencies.armor = toggle(d.proficiencies.armor, a, on); })} />
        ))}
        {WEAPONS.map((w) => (
          <CheckField key={w} label={t(`weaponCat.${w}`)} checked={p.weapons.includes(w)}
            onChange={(on) => mutate((d) => { d.proficiencies.weapons = toggle(d.proficiencies.weapons, w, on); })} />
        ))}
      </div>
      <ListField label={t('edit.otherWeapons')} value={otherWeapons} placeholder={t('edit.commaHint')}
        onChange={(v) => mutate((d) => {
          d.proficiencies.weapons = [...d.proficiencies.weapons.filter((w) => (WEAPONS as readonly string[]).includes(w)), ...v];
        })} />
      <ListField label={t('edit.languages')} value={p.languages} placeholder={t('edit.commaHint')}
        onChange={(v) => mutate((d) => { d.proficiencies.languages = v; })} />

      <div className="section-head">
        <h3>{t('edit.tools')}</h3>
        <button onClick={() => mutate((d) => { d.proficiencies.tools.push({ name: '', level: 1 }); })}>+ {t('edit.addTool')}</button>
      </div>
      {p.tools.map((tool, i) => (
        <ItemRow key={i} removeLabel={t('edit.remove')} onRemove={() => mutate((d) => { d.proficiencies.tools.splice(i, 1); })}>
          <TextField label={t('edit.tool')} value={tool.name} onChange={(v) => mutate((d) => { d.proficiencies.tools[i]!.name = v; })} />
          <SelectField label={t('edit.profLevel')} value={String(tool.level) as (typeof TOOL_LEVELS)[number]}
            options={TOOL_LEVELS.map((l) => ({ value: l, label: t(`prof.${l}`) }))}
            onChange={(v) => mutate((d) => { d.proficiencies.tools[i]!.level = Number(v) as ProficiencyLevel; })} />
        </ItemRow>
      ))}
    </Section>
  );
}
