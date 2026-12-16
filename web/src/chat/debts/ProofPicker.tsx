import { useEffect, useRef, useState, type RefObject } from 'react';
import { Camera, FileText, Image as ImageIcon, Paperclip, X, type LucideIcon } from 'lucide-react';
import { MAX_VIDEO_SECONDS, type DebtProof } from '@lilachat/shared';
import { FormCard, FormError, FormRow, RowCircle } from '../../ui/form/FormCard';
import { openWebCamera } from '../camera/cameraRequests';
import { cameraEnvironment, liveCameraFits } from '../camera/shotStamp';
import type { ProofFiles } from './useProofFiles';

/** The thumbnail of a chosen photo; its address lives as long as the row. */
function useFilePreview(file: File): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return undefined;
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return url;
}

function ChosenRow(props: { name: string; thumb?: string | null; testId: string; onRemove?: () => void }) {
  const remove = props.onRemove ? (
    <button type="button" aria-label={`Quitar ${props.name}`} onClick={props.onRemove} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
      <X size={20} />
    </button>
  ) : null;
  return <FormRow testId={props.testId} leading={props.thumb ? <img src={props.thumb} alt="" className="h-9 w-9 shrink-0 rounded-[10px] object-cover" /> : <RowCircle Icon={FileText} />} title={<span className="block truncate">{props.name}</span>} right={remove} />;
}

function ChosenFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  return <ChosenRow name={file.name} thumb={useFilePreview(file)} testId="comprobante-elegido" onRemove={onRemove} />;
}

function PickButton(props: { Icon: LucideIcon; label: string; testId: string; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} onClick={props.onClick} className="flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-bold hover:bg-background">
      <RowCircle Icon={props.Icon} />
      {props.label}
    </button>
  );
}

function HiddenInput(props: { inputRef: RefObject<HTMLInputElement>; accept?: string; testId: string; onFiles: (files: File[]) => void }) {
  return (
    <input ref={props.inputRef} type="file" multiple accept={props.accept} data-testid={props.testId} tabIndex={-1} aria-hidden className="hidden" onChange={(event) => {
      props.onFiles([...(event.target.files ?? [])]);
      // The same file can be picked again after it was taken out.
      event.target.value = '';
    }} />
  );
}

/**
 * «Comprobante»: camera (Lilachat's own, on a phone), gallery or any file; a
 * screenshot can also be pasted or dropped on the form. `card`: the sources in
 * a card of their own; `row`: one row of the sheet, which opens them.
 * `fromChat` is a file already in the chat («Registrar como pago»).
 */
export function ProofPicker({ look, proofs, fromChat }: { look: 'card' | 'row'; proofs: ProofFiles; fromChat?: DebtProof }) {
  const gallery = useRef<HTMLInputElement>(null);
  const anyFile = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const hasCamera = liveCameraFits(cameraEnvironment(), {});
  const add = (files: readonly File[]) => {
    proofs.add(files);
    setOpen(false);
  };
  const shoot = async () => {
    const shot = await openWebCamera({ title: 'Cámara', video: { maxSeconds: MAX_VIDEO_SECONDS } });
    if (shot) add([shot]);
  };
  const sources = (
    <div className="flex px-1 py-2">
      {hasCamera ? <PickButton Icon={Camera} label="Cámara" testId="btn-comprobante-camara" onClick={() => void shoot()} /> : null}
      <PickButton Icon={ImageIcon} label="Galería" testId="btn-comprobante-galeria" onClick={() => gallery.current?.click()} />
      <PickButton Icon={FileText} label="Archivo" testId="btn-comprobante-archivo" onClick={() => anyFile.current?.click()} />
    </div>
  );
  const chosen = (
    <>
      {fromChat ? <ChosenRow name={fromChat.name} thumb={fromChat.thumbUrl ?? (fromChat.kind === 'image' ? fromChat.url : null)} testId="comprobante-del-chat" /> : null}
      {proofs.files.map((file, index) => <ChosenFile key={`${index}-${file.name}-${file.lastModified}`} file={file} onRemove={() => proofs.remove(file)} />)}
    </>
  );
  const count = proofs.files.length + (fromChat ? 1 : 0);
  const value = count === 0 ? 'Agregar' : count === 1 ? '1 archivo' : `${count} archivos`;
  return (
    <section data-testid="comprobantes" className={proofs.dragging ? 'rounded-[26px] outline-dashed outline-2 -outline-offset-2 outline-primary' : ''}>
      {look === 'card' ? <FormCard>{sources}{chosen}</FormCard> : (
        <FormRow testId="btn-comprobante" Icon={Paperclip} title="Comprobante" value={value} expanded={open} onClick={() => setOpen(!open)}>
          {open ? sources : null}
          {chosen}
        </FormRow>
      )}
      <HiddenInput inputRef={gallery} accept="image/*,video/*" testId="input-comprobante-galeria" onFiles={add} />
      <HiddenInput inputRef={anyFile} testId="input-comprobante-archivo" onFiles={add} />
      {proofs.problem ? <div className="px-3 py-1.5"><FormError testId="error-comprobante" text={proofs.problem} /></div> : null}
    </section>
  );
}
