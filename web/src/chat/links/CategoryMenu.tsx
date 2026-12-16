import { Folder, FolderPlus, FolderX, Merge, Pencil, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { MAX_LINK_CATEGORIES, type LinkCategory } from '@lilachat/shared';
import { useConfirm } from '../../ui/useConfirm';
import { createLinkCategory, mergeLinkCategory, renameLinkCategory, saveLinkSorting, type LinkNotes } from './linkNotesApi';
import { loadLinkNotes } from './linkNotesStore';
import { LinkSheet, NameRow, SheetCard, SheetRow } from './LinkSheet';

type Step = { kind: 'menu' } | { kind: 'create' } | { kind: 'pick'; then: 'rename' | 'merge' } | { kind: 'rename' | 'merge'; category: LinkCategory };
type Props = { jwt: string; chatId: string; notes: LinkNotes; onClose: () => void; /** The category its links went to: the page follows them. */ onMerged: (into: string) => void };

const titleOf = (step: Step): string => {
  if (step.kind === 'menu') return 'Categorías';
  if (step.kind === 'create') return 'Nueva categoría';
  if (step.kind === 'pick') return step.then === 'rename' ? '¿Cuál quieres renombrar?' : '¿Cuál quieres unir?';
  return step.kind === 'rename' ? step.category.name : `Unir «${step.category.name}» con…`;
};

/** «Categorías» (José 16/12, prototype out_o9/v8): a new one, another name, two in one, or stop sorting. */
export function CategoryMenu({ jwt, chatId, notes, onClose, onMerged }: Props) {
  const [step, setStep] = useState<Step>({ kind: 'menu' });
  const [problem, setProblem] = useState('');
  const { ask, dialog } = useConfirm();
  const { categories } = notes;
  const saved = async (request: Promise<{ ok: true } | { ok: false; message: string }>): Promise<string | null> => {
    const response = await request;
    if (!response.ok) return response.message;
    void loadLinkNotes(jwt, chatId);
    onClose();
    return null;
  };
  const merge = async (from: LinkCategory, into: string | null) => {
    const failure = await saved(mergeLinkCategory(jwt, chatId, from.id, into));
    if (failure) setProblem(failure);
    else onMerged(into ?? 'none');
  };
  const stopSorting = async () => {
    const yes = await ask({ title: 'Dejar de ordenar enlaces', text: 'Los enlaces nuevos ya no se ordenan. Tus categorías se guardan por si lo vuelves a encender.', confirmLabel: 'Dejar de ordenar' });
    if (!yes) return;
    const failure = await saved(saveLinkSorting(jwt, chatId, false));
    if (failure) setProblem(failure);
  };
  return (
    <LinkSheet title={titleOf(step)} onClose={onClose}>
      <h2 className="line-clamp-2 px-2 text-[18px] font-extrabold">{titleOf(step)}</h2>
      {step.kind === 'merge' ? <p className="px-2 text-[13px] text-on-surface-variant">Sus enlaces pasan a la que elijas y «{step.category.name}» desaparece.</p> : null}
      {problem ? <p data-testid="problema-enlaces" className="px-2 text-[13px] text-error">{problem}</p> : null}
      <SheetCard>
        {step.kind === 'menu' ? <SheetRow testId="menu-nueva-categoria" label="Nueva categoría" icon={FolderPlus} disabled={categories.length >= MAX_LINK_CATEGORIES} onClick={() => setStep({ kind: 'create' })} /> : null}
        {step.kind === 'menu' ? <SheetRow testId="menu-renombrar" label="Renombrar una categoría" icon={Pencil} disabled={categories.length < 1} onClick={() => setStep({ kind: 'pick', then: 'rename' })} /> : null}
        {step.kind === 'menu' ? <SheetRow testId="menu-unir" label="Unir dos categorías" icon={Merge} disabled={categories.length < 2} onClick={() => setStep({ kind: 'pick', then: 'merge' })} /> : null}
        {step.kind === 'menu' ? <SheetRow testId="menu-dejar-de-ordenar" label="Dejar de ordenar enlaces" icon={Sparkles} onClick={() => void stopSorting()} /> : null}
        {step.kind === 'create' ? <NameRow testId="campo-nueva-categoria" action="Crear" onSave={(name) => saved(createLinkCategory(jwt, chatId, name))} /> : null}
        {step.kind === 'pick' ? categories.map((one) => <SheetRow key={one.id} testId={`elegir-${one.id}`} label={one.name} icon={Folder} onClick={() => setStep({ kind: step.then, category: one })} />) : null}
        {step.kind === 'rename' ? <NameRow testId="campo-nombre-categoria" initial={step.category.name} action="Guardar" onSave={(name) => saved(renameLinkCategory(jwt, chatId, step.category.id, name))} /> : null}
        {step.kind === 'merge' ? [...categories.filter((one) => one.id !== step.category.id), { id: null, name: 'Sin categoría' }].map((one) => <SheetRow key={one.id ?? 'none'} testId={`unir-con-${one.id ?? 'none'}`} label={one.name} icon={one.id ? Folder : FolderX} onClick={() => void merge(step.category, one.id)} />) : null}
      </SheetCard>
      {dialog}
    </LinkSheet>
  );
}
