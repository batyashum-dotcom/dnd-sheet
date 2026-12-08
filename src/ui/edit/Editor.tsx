import { AbilitiesEditor } from './AbilitiesEditor';
import { BasicsEditor } from './BasicsEditor';
import { ClassesEditor } from './ClassesEditor';
import { InventoryEditor } from './InventoryEditor';
import { ModifiersEditor } from './ModifiersEditor';
import { ProficienciesEditor } from './ProficienciesEditor';
import { ResourcesEditor } from './ResourcesEditor';
import { VitalsEditor } from './VitalsEditor';

/** Режим «Редактирование» (§6.2): все поля листа, сгруппированные по разделам. */
export function Editor() {
  return (
    <div className="editor">
      <ClassesEditor />
      <AbilitiesEditor />
      <ProficienciesEditor />
      <VitalsEditor />
      <InventoryEditor />
      <ResourcesEditor />
      <ModifiersEditor />
      <BasicsEditor />
    </div>
  );
}
