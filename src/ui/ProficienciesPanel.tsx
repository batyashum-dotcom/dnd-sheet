import { useTranslation } from 'react-i18next';
import type { Character } from '../model/schema';
import { EditBlockButton, type Block } from './edit/BlockEditor';

const ARMOR = ['light', 'medium', 'heavy', 'shield'];
const WEAPONS = ['simple', 'martial'];

/** Владения доспехами, оружием, инструментами и языки — на листе (§4.8). */
export function ProficienciesPanel({ c, onEdit }: { c: Character; onEdit: (b: Block) => void }) {
  const { t } = useTranslation();
  const p = c.proficiencies;
  const armor = p.armor.map((a) => (ARMOR.includes(a.toLowerCase()) ? t(`armor.${a.toLowerCase()}`) : a));
  const weapons = p.weapons.map((w) => (WEAPONS.includes(w) ? t(`profList.weapon.${w}`) : w));
  const tools = p.tools.filter((x) => x.name.trim()).map((x) => (x.level === 2 ? `${x.name} (${t('prof.2').toLowerCase()})` : x.level === 0.5 ? `${x.name} (${t('prof.0.5')})` : x.name));
  const rows: [string, string[]][] = [
    [t('profList.armor'), armor],
    [t('profList.weapons'), weapons],
    [t('profList.tools'), tools],
    [t('profList.languages'), p.languages],
  ];
  return (
    <section className="frame prof-panel" aria-labelledby="prof-title">
      <div className="section-head">
        <h2 id="prof-title">{t('block.proficiencyList')}</h2>
        <EditBlockButton block="proficiencyList" onEdit={onEdit} />
      </div>
      <dl className="prof-list">
        {rows.map(([label, xs]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{xs.length ? xs.join(', ') : <span className="muted">—</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
