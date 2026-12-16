import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Folder, FolderPlus, FolderX, Merge, Pencil, Sparkles } from 'lucide-react-native';
import type { LinkCategory } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { NameRow, SheetCard, SheetRow } from './SheetRows';
import { categoryNameProblem } from './linkView';
import type { LinkActionResult } from './useChatLinks';

/** What the sheet opens on: the ⋮ of the page, or a category whose chip was held. */
export type CategoryMenuTarget = 'menu' | LinkCategory;
type Step = { kind: 'menu' } | { kind: 'create' } | { kind: 'pick'; then: 'rename' | 'merge' } | { kind: 'category'; category: LinkCategory } | { kind: 'rename'; category: LinkCategory } | { kind: 'merge'; category: LinkCategory };

type Props = {
  target: CategoryMenuTarget | null;
  categories: readonly LinkCategory[];
  onClose: () => void;
  onCreate: (name: string) => Promise<LinkCategory | string>;
  onRename: (categoryId: string, name: string) => LinkActionResult;
  onMerge: (categoryId: string, into: string | null) => LinkActionResult;
  /** «Dejar de ordenar enlaces». */
  onStopSorting: () => void;
};

/** «Categorías» (José 16/12, prototype out_o9/v8): a new one, another name, two in one, or stop sorting. */
export function CategoryMenuSheet({ target, ...rest }: Props) {
  return (
    <Sheet visible={target !== null} onClose={rest.onClose} keyboard="avoid" dragArea="handle" maxHeight="86%" tone="sheet" floating testID="hoja-categorias">
      {target ? <CategoryMenu target={target} {...rest} /> : null}
    </Sheet>
  );
}

const titleOf = (step: Step): string => {
  if (step.kind === 'menu') return 'Categorías';
  if (step.kind === 'create') return 'Nueva categoría';
  if (step.kind === 'pick') return step.then === 'rename' ? '¿Cuál quieres renombrar?' : '¿Cuál quieres unir?';
  if (step.kind === 'merge') return `Unir «${step.category.name}» con…`;
  return step.category.name;
};

function CategoryMenu({ target, categories, onClose, onCreate, onRename, onMerge, onStopSorting }: Omit<Props, 'target'> & { target: CategoryMenuTarget }) {
  const [step, setStep] = useState<Step>(target === 'menu' ? { kind: 'menu' } : { kind: 'category', category: target });
  const [problem, setProblem] = useState('');
  const closing = async (request: LinkActionResult) => {
    const failure = await request;
    if (!failure) onClose();
    return failure;
  };
  const merge = (from: LinkCategory, into: string | null) => void closing(onMerge(from.id, into)).then((failure) => setProblem(failure ?? ''));
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
      <Text numberOfLines={2} className="px-2 text-[18px] font-extrabold text-on-surface">{titleOf(step)}</Text>
      {step.kind === 'merge' ? <Text className="px-2 text-[13px] text-on-surface-variant">{`Sus enlaces pasan a la que elijas y «${step.category.name}» desaparece.`}</Text> : null}
      <SheetCard>
        {step.kind === 'menu'
          ? [
              <SheetRow key="new" testID="menu-nueva-categoria" label="Nueva categoría" Icon={FolderPlus} onPress={() => setStep({ kind: 'create' })} />,
              <SheetRow key="rename" testID="menu-renombrar" label="Renombrar una categoría" Icon={Pencil} disabled={categories.length < 1} onPress={() => setStep({ kind: 'pick', then: 'rename' })} />,
              <SheetRow key="merge" testID="menu-unir" label="Unir dos categorías" Icon={Merge} disabled={categories.length < 2} onPress={() => setStep({ kind: 'pick', then: 'merge' })} />,
              <SheetRow key="stop" testID="menu-dejar-de-ordenar" label="Dejar de ordenar enlaces" Icon={Sparkles} onPress={() => { onClose(); onStopSorting(); }} />,
            ]
          : null}
        {step.kind === 'category'
          ? [
              <SheetRow key="rename" testID="renombrar-categoria" label="Renombrar" Icon={Pencil} onPress={() => setStep({ kind: 'rename', category: step.category })} />,
              <SheetRow key="merge" testID="unir-categoria" label="Unir con…" Icon={Merge} onPress={() => setStep({ kind: 'merge', category: step.category })} />,
            ]
          : null}
        {step.kind === 'pick' ? categories.map((one) => <SheetRow key={one.id} testID={`elegir-${one.id}`} label={one.name} Icon={Folder} onPress={() => setStep({ kind: step.then, category: one })} />) : null}
        {step.kind === 'create' ? <NameRow testID="crear-categoria" action="Crear" check={(name) => categoryNameProblem(name, categories)} onSave={(name) => closing(onCreate(name).then((made) => (typeof made === 'string' ? made : null)))} /> : null}
        {step.kind === 'rename' ? <NameRow testID="nuevo-nombre-categoria" initial={step.category.name} action="Guardar" check={(name) => categoryNameProblem(name, categories, step.category.id)} onSave={(name) => closing(onRename(step.category.id, name))} /> : null}
        {step.kind === 'merge'
          ? [
              ...categories.filter((one) => one.id !== step.category.id).map((one) => <SheetRow key={one.id} testID={`unir-con-${one.id}`} label={one.name} Icon={Folder} onPress={() => merge(step.category, one.id)} />),
              <SheetRow key="none" testID="unir-con-none" label="Sin categoría" Icon={FolderX} onPress={() => merge(step.category, null)} />,
            ]
          : null}
      </SheetCard>
      {problem ? <Text className="px-2 text-[13px] text-error">{problem}</Text> : null}
    </ScrollView>
  );
}
