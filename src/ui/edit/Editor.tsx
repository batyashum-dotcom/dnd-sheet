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

/** Режим «Редактирование» (§6.2): все поля листа, сгруппированные по разделам. */
export function Editor() {
  return (
    <div className="editor">
      <ClassesEditor />
      <AbilitiesEditor />
      <ProficienciesEditor />
      <VitalsEditor />
      <FeaturesEditor />
      <SpellsEditor />
      <InventoryEditor />
      <ResourcesEditor />
      <ModifiersEditor />
      <BasicsEditor />
    </div>
  );
}
