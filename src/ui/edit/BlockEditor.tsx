import { useEffect, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { AbilitiesEditor } from './AbilitiesEditor';
import { BasicsEditor } from './BasicsEditor';
import { ClassesEditor } from './ClassesEditor';
import { FeaturesEditor } from './FeaturesEditor';
import { InventoryEditor } from './InventoryEditor';
import { ModifiersEditor } from './ModifiersEditor';
import { ProficienciesEditor } from './ProficienciesEditor';
import { ResourcesEditor } from './ResourcesEditor';
import { SpellsEditor } from './SpellsEditor';
import { VitalsEditor } from './VitalsEditor';

/** Блоки листа и разделы редактора, которые их правят (кнопка ✎ у каждого блока). */
export const BLOCK_EDITORS = {
  header: [BasicsEditor, ClassesEditor],
  vitals: [VitalsEditor, InventoryEditor, ModifiersEditor],
  abilities: [AbilitiesEditor, ModifiersEditor],
  proficiencies: [ProficienciesEditor, ModifiersEditor],
  attacks: [InventoryEditor],
  spellcasting: [ClassesEditor, ModifiersEditor],
  resources: [ResourcesEditor],
  features: [FeaturesEditor],
  spells: [SpellsEditor],
  inventory: [InventoryEditor],
  notes: [BasicsEditor],
  proficiencyList: [ProficienciesEditor],
} satisfies Record<string, ComponentType[]>;
export type Block = keyof typeof BLOCK_EDITORS;

/** Правка одного блока поверх листа — не нужно искать раздел в общем редакторе. */
export function BlockEditor({ block, onClose }: { block: Block; onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, select')) onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('no-scroll'); };
  }, [onClose]);
  const editors = BLOCK_EDITORS[block] as ComponentType[];
  return (
    <div className="overlay block-editor" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog" aria-modal="true" aria-label={t(`block.${block}`)}>
      <div className="block-editor-body editor">
        <div className="frame block-editor-head row">
          <strong className="grow">✎ {t(`block.${block}`)}</strong>
          <button className="primary" onClick={onClose}>{t('edit.done')}</button>
        </div>
        {editors.map((E, i) => <E key={i} />)}
        <div className="row"><span className="grow" /><button className="primary" onClick={onClose}>{t('edit.done')}</button></div>
      </div>
    </div>
  );
}

/** Кнопка «править блок» в заголовке блока листа. */
export function EditBlockButton({ block, onEdit }: { block: Block; onEdit: (b: Block) => void }) {
  const { t } = useTranslation();
  return (
    <button className="block-edit" onClick={() => onEdit(block)} aria-label={`${t('edit.edit')}: ${t(`block.${block}`)}`} title={`${t('edit.edit')}: ${t(`block.${block}`)}`}>
      ✎
    </button>
  );
}
