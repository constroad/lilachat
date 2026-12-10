import { useCallback, useEffect, useState } from 'react';
import { MAX_DEBT_PROOFS, newAlbumId, validateMedia } from '@lilachat/shared';
import { colaDeArchivosWeb, usarJwtParaSubir } from '../colaDeArchivosWeb';

const MEDIA_TYPE = /^(image|video)\//;

/** Files pasted (Ctrl+V of a screenshot) or dropped anywhere while the form is open. */
function useIncomingFiles(onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = [...(event.clipboardData?.files ?? [])];
      if (pasted.length === 0) return;
      event.preventDefault();
      onFiles(pasted);
    };
    // Without this the browser leaves the page to open a file dropped beside the form.
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (!event.relatedTarget) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      setDragging(false);
      const dropped = [...(event.dataTransfer?.files ?? [])];
      if (dropped.length === 0) return;
      event.preventDefault();
      onFiles(dropped);
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [onFiles]);
  return dragging;
}

export type ProofFiles = { files: readonly File[]; problem: string; dragging: boolean; add: (files: readonly File[]) => void; remove: (file: File) => void };

/** The proofs chosen in a form, checked with the server's own rule before they wait for «Guardar». */
export function useProofFiles(): ProofFiles {
  const [files, setFiles] = useState<readonly File[]>([]);
  const [problem, setProblem] = useState('');
  const add = useCallback(
    (incoming: readonly File[]) => {
      const checked = incoming.map((file) => ({ file, verdict: validateMedia({ mimeType: file.type, sizeBytes: file.size }) }));
      const refused = checked.map((one) => one.verdict).find((verdict) => !verdict.ok);
      const next = [...files, ...checked.filter((one) => one.verdict.ok).map((one) => one.file)];
      const tooMany = next.length > MAX_DEBT_PROOFS ? `Hasta ${MAX_DEBT_PROOFS} comprobantes por movimiento.` : '';
      setProblem(refused && !refused.ok ? refused.reason : tooMany);
      setFiles(next.slice(0, MAX_DEBT_PROOFS));
    },
    [files]
  );
  const remove = useCallback((file: File) => setFiles((current) => current.filter((one) => one !== file)), []);
  const dragging = useIncomingFiles(add);
  return { files, problem, dragging, add, remove };
}

/**
 * The files go by the chat's own queue as answers to the movement's card: that
 * makes them its proofs, and the queue keeps its progress and its retry.
 */
export function sendProofs(params: { jwt: string; chatId: string; seq: number | undefined; files: readonly File[] }): void {
  const { chatId, files, seq } = params;
  if (files.length === 0) return;
  // From «Nueva deuda» no conversation is open yet to hand the queue its session.
  usarJwtParaSubir(params.jwt);
  const albumId = files.filter((file) => MEDIA_TYPE.test(file.type)).length > 1 ? newAlbumId() : undefined;
  const target = seq === undefined ? undefined : { replyToSeq: seq };
  for (const file of files) void colaDeArchivosWeb.encolar(chatId, file, { target, ...(albumId && MEDIA_TYPE.test(file.type) ? { albumId } : {}) });
}
