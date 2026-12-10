import { useEffect, useRef, useState, type RefObject } from 'react';
import { Camera, FileText, Image as ImageIcon, Paperclip, X, type LucideIcon } from 'lucide-react';
import { MAX_VIDEO_SECONDS, type DebtProof } from '@lilachat/shared';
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
  return (
    <li data-testid={props.testId} className="flex min-h-[48px] items-center gap-2.5 rounded-lg border border-outline/20 bg-background p-1.5">
      {props.thumb ? <img src={props.thumb} alt="" className="h-9 w-9 shrink-0 rounded-thumb object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-thumb bg-surface text-primary"><FileText size={18} /></span>}
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{props.name}</span>
      {props.onRemove ? (
        <button type="button" aria-label={`Quitar ${props.name}`} onClick={props.onRemove} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
          <X size={16} />
        </button>
      ) : null}
    </li>
  );
}

function ChosenFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  return <ChosenRow name={file.name} thumb={useFilePreview(file)} testId="comprobante-elegido" onRemove={onRemove} />;
}

function PickButton(props: { Icon: LucideIcon; label: string; testId: string; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} onClick={props.onClick} className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-card border border-outline/25 bg-surface text-[12px] font-medium hover:bg-background">
      <props.Icon size={18} className="text-on-surface-variant" />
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

/** One row for a form where the proof is secondary (design du-02): the phone's own picker offers the camera too. */
function AttachRow({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" data-testid="btn-adjuntar-comprobante" onClick={onClick} className="flex min-h-[56px] w-full items-center gap-3 rounded-card border border-outline/25 bg-surface px-3.5 text-left hover:bg-background">
      <Paperclip size={18} className="shrink-0 text-on-surface-variant" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">Adjuntar comprobante</span>
        <span className="block text-[12px] text-on-surface-variant">Foto, PDF o video · opcional</span>
      </span>
    </button>
  );
}

/**
 * «Comprobante»: camera (Lilachat's own, on a phone), gallery or any file; a
 * screenshot can also be pasted or dropped on the form. `fromChat` is a file
 * already in the chat («Registrar como pago»).
 */
export function ProofPicker({ proofs, fromChat, asRow }: { proofs: ProofFiles; fromChat?: DebtProof; asRow?: boolean }) {
  const gallery = useRef<HTMLInputElement>(null);
  const anyFile = useRef<HTMLInputElement>(null);
  const hasCamera = liveCameraFits(cameraEnvironment(), {});
  const shoot = async () => {
    const shot = await openWebCamera({ title: 'Cámara', video: { maxSeconds: MAX_VIDEO_SECONDS } });
    if (shot) proofs.add([shot]);
  };
  return (
    <section data-testid="comprobantes" className={`rounded-card ${proofs.dragging ? 'outline-dashed outline-2 outline-offset-4 outline-primary' : ''}`}>
      {asRow ? <AttachRow onClick={() => anyFile.current?.click()} /> : (
        <>
          <h3 className="mb-2 text-[12px] font-semibold text-on-surface-variant">Comprobante</h3>
          <div className={`grid gap-2.5 ${hasCamera ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {hasCamera ? <PickButton Icon={Camera} label="Cámara" testId="btn-comprobante-camara" onClick={() => void shoot()} /> : null}
            <PickButton Icon={ImageIcon} label="Galería" testId="btn-comprobante-galeria" onClick={() => gallery.current?.click()} />
            <PickButton Icon={FileText} label="Archivo" testId="btn-comprobante-archivo" onClick={() => anyFile.current?.click()} />
          </div>
        </>
      )}
      <HiddenInput inputRef={gallery} accept="image/*,video/*" testId="input-comprobante-galeria" onFiles={proofs.add} />
      <HiddenInput inputRef={anyFile} testId="input-comprobante-archivo" onFiles={proofs.add} />
      {fromChat || proofs.files.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {fromChat ? <ChosenRow name={fromChat.name} thumb={fromChat.thumbUrl ?? (fromChat.kind === 'image' ? fromChat.url : null)} testId="comprobante-del-chat" /> : null}
          {proofs.files.map((file, index) => (
            <ChosenFile key={`${index}-${file.name}-${file.lastModified}`} file={file} onRemove={() => proofs.remove(file)} />
          ))}
        </ul>
      ) : null}
      {proofs.problem ? <p role="alert" data-testid="error-comprobante" className="mt-1 text-[12px] text-error">{proofs.problem}</p> : null}
    </section>
  );
}
