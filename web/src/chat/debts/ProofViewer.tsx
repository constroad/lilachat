import { useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Play } from 'lucide-react';
import { downloadUrlOf, isPdfMedia, readableFileName, type DebtProof } from '@lilachat/shared';
import { useConversacion } from '../contextoDeLaConversacion';
import { PdfViewer } from '../PdfViewer';
import type { MensajeEnPantalla } from '../types';
import { PhotoViewer } from '../VisorDeFotos';

/** A proof as the message it is, for the chat's viewer, when that message is not loaded on this screen. */
function messageOf(proof: DebtProof, card: MensajeEnPantalla): MensajeEnPantalla {
  const mime = proof.kind === 'video' ? 'video/mp4' : 'image/jpeg';
  return { chatId: card.chatId, seq: proof.seq, senderId: card.senderId, clientKey: `proof-${proof.seq}`, kind: proof.kind, at: card.at, media: { url: proof.url, thumbUrl: proof.thumbUrl, fileName: proof.name, mime } };
}

const isPdf = (proof: DebtProof) => isPdfMedia({ fileName: proof.name });

function Thumb({ proof, big, onOpen }: { proof: DebtProof; big?: boolean; onOpen: () => void }) {
  const picture = proof.thumbUrl ?? (proof.kind === 'image' ? proof.url : undefined);
  return (
    <button type="button" data-testid={`comprobante-${proof.seq}`} aria-label={proof.kind === 'video' ? 'Ver el video del comprobante' : 'Ver el comprobante'} onClick={onOpen} className={`relative grid shrink-0 place-items-center overflow-hidden rounded-thumb border border-outline/20 bg-primary/10 ${big ? 'h-14 w-14' : 'h-12 w-12'}`}>
      {picture ? <img src={picture} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
      {proof.kind === 'video' ? <span className="absolute inset-0 grid place-items-center bg-black/30 text-white"><Play size={18} fill="currentColor" /></span> : null}
    </button>
  );
}

function FileRow({ proof, onOpen }: { proof: DebtProof; onOpen: () => void }) {
  const name = readableFileName(proof.name) || 'Archivo';
  const frame = 'flex min-h-[56px] w-full items-center gap-2.5 rounded-lg border border-outline/20 bg-background p-2.5 text-left hover:border-primary/40';
  const body = (
    <>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-outline/20 bg-surface text-primary"><FileText size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">{name}</span>
        {isPdf(proof) ? <span className="block text-[12px] text-on-surface-variant">Documento PDF</span> : null}
      </span>
    </>
  );
  if (isPdf(proof)) return <button type="button" data-testid={`comprobante-${proof.seq}`} onClick={onOpen} className={frame}>{body}</button>;
  return <a data-testid={`comprobante-${proof.seq}`} href={downloadUrlOf(proof.url, proof.name)} download={name} target="_blank" rel="noreferrer" className={frame}>{body}</a>;
}

/** The proofs of a movement's card and the viewer the chat already has: photos and videos, or the PDF's. */
export function useProofs(proofs: readonly DebtProof[], card: MensajeEnPantalla) {
  const { jwt, citado } = useConversacion();
  // By message, not by object: the debt may be read again while the viewer is open.
  const [shownSeq, setShownSeq] = useState<number | null>(null);
  const media = proofs.filter((proof) => proof.kind !== 'file');
  const files = proofs.filter((proof) => proof.kind === 'file');
  const shown = proofs.find((proof) => proof.seq === shownSeq);
  const close = () => setShownSeq(null);
  const viewer =
    !shown ? null : shown.kind === 'file' ? (
      <PdfViewer jwt={jwt} chatId={card.chatId} seq={shown.seq} fileName={readableFileName(shown.name) || 'Documento PDF'} downloadUrl={shown.url} onClose={close} />
    ) : (
      // To the body: inside the virtualized row (a transform) a fixed viewer is clipped to the row.
      createPortal(<PhotoViewer fotos={media.map((proof) => citado(proof.seq) ?? messageOf(proof, card))} indice={media.indexOf(shown)} onCambiar={(index) => setShownSeq(media[index]?.seq ?? null)} onCerrar={close} />, document.body)
    );
  return {
    /** One photo sits beside the amount, as in the design; several go in a row under it. */
    beside: media.length === 1 ? <Thumb proof={media[0]!} onOpen={() => setShownSeq(media[0]!.seq)} /> : null,
    under:
      media.length > 1 || files.length > 0 ? (
        <div className="mt-3 flex flex-col gap-2">
          {media.length > 1 ? <div className="flex flex-wrap gap-2">{media.map((proof) => <Thumb key={proof.seq} proof={proof} big onOpen={() => setShownSeq(proof.seq)} />)}</div> : null}
          {files.map((proof) => <FileRow key={proof.seq} proof={proof} onOpen={() => setShownSeq(proof.seq)} />)}
        </div>
      ) : null,
    viewer,
  };
}
