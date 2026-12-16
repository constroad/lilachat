import { Check, Copy, Folder, FolderX, Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { linkMetaOf, linkTitleOf, MAX_LINK_CATEGORIES, type LinkNoteItem } from '@lilachat/shared';
import { copiarTexto } from '../copiarTexto';
import { LinkCover } from './linkCardParts';
import { createLinkCategory, moveLinkToCategory, refreshLinkCard, type LinkNotes } from './linkNotesApi';
import { loadLinkNotes, receiveMessageLink } from './linkNotesStore';
import { LinkSheet, NameRow, SheetCard, SheetRow } from './LinkSheet';

type Props = { jwt: string; chatId: string; item: LinkNoteItem; notes: LinkNotes; onClose: () => void; /** «Movido a Diseño web», «Enlace copiado». */ onSaid?: (text: string) => void };

/**
 * «Mover a» (José 16/12, prototype out_o9/v8): the link, the categories with the current one marked, a row to add
 * another and, below, what else can be done with the link. One click moves it, and that choice is final: Lila
 * never moves it again.
 */
export function MoveLinkSheet({ jwt, chatId, item, notes, onClose, onSaid }: Props) {
  const { seq, link } = item;
  const current = notes.categories.find((one) => one.id === link.categoryId)?.id ?? null;
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const done = (text: string) => {
    onSaid?.(text);
    onClose();
  };
  const move = async (category: { id: string | null; name: string }): Promise<string | null> => {
    if (category.id === current) {
      onClose();
      return null;
    }
    setBusy(true);
    const response = await moveLinkToCategory(jwt, chatId, seq, category.id);
    setBusy(false);
    if (!response.ok) return response.message;
    receiveMessageLink({ chatId, seq, link: response.data.link });
    done(`Movido a ${category.name}`);
    return null;
  };
  const pick = (category: { id: string | null; name: string }) => void move(category).then((failure) => setProblem(failure ?? ''));
  const create = async (name: string) => {
    const response = await createLinkCategory(jwt, chatId, name);
    if (!response.ok) return response.message;
    void loadLinkNotes(jwt, chatId);
    return move(response.data.category);
  };
  const retry = async () => {
    const response = await refreshLinkCard(jwt, chatId, seq);
    if (response.ok) done('Leyendo otra vez');
    else setProblem(response.message);
  };
  const copy = async () => {
    if (await copiarTexto(link.url)) done('Enlace copiado');
  };
  const mark = <Check size={20} aria-label="Categoría actual" className="shrink-0 text-primary" />;
  const full = notes.categories.length >= MAX_LINK_CATEGORIES;
  return (
    <LinkSheet title="Mover a otra categoría" onClose={onClose}>
      <div className="flex items-center gap-3.5 px-2 pb-1">
        <LinkCover link={link} className="h-14 w-14 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] font-bold leading-[1.3]">{linkTitleOf(link)}</p>
          <p className="mt-0.5 truncate text-[13px] text-on-surface-variant">{linkMetaOf(link)}</p>
        </div>
      </div>
      {problem ? <p data-testid="problema-enlaces" className="px-2 text-[13px] text-error">{problem}</p> : null}
      <SheetCard>
        {notes.categories.map((one) => <SheetRow key={one.id} testId={`mover-a-${one.id}`} label={one.name} icon={Folder} filled={one.id === current} disabled={busy} trailing={one.id === current ? mark : null} onClick={() => pick(one)} />)}
        <SheetRow testId="mover-a-none" label="Sin categoría" icon={FolderX} disabled={busy} trailing={current === null ? mark : null} onClick={() => pick({ id: null, name: 'Sin categoría' })} />
        {notes.canEdit === false ? null : naming ? <NameRow testId="campo-nueva-categoria" action="Crear" onSave={create} /> : full ? null : <SheetRow testId="btn-nueva-categoria" label="Nueva categoría" icon={Plus} accent onClick={() => setNaming(true)} />}
      </SheetCard>
      {full && notes.canEdit !== false ? <p className="px-2 text-[12px] text-on-surface-variant">Llegaste al máximo de {MAX_LINK_CATEGORIES} categorías. Une dos para crear otra.</p> : null}
      <SheetCard>
        {link.status === 'unreadable' ? <SheetRow testId="btn-reintentar-hoja" label="Reintentar" icon={RotateCw} onClick={() => void retry()} /> : null}
        <SheetRow testId="btn-copiar-enlace" label="Copiar enlace" icon={Copy} onClick={() => void copy()} />
      </SheetCard>
    </LinkSheet>
  );
}
