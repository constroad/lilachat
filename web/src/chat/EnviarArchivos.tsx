import { useEffect, useMemo, useState } from 'react';
import { FileText, Send, X } from 'lucide-react';
import { formatBytes, validateMedia } from '@lilachat/shared';
import { Overlay } from '../ui/Overlay';
import { useWritingField } from './writingBar/useWritingField';
import { SendButton, WritingBar, WritingField, WritingPill } from './writingBar/WritingBar';

/**
 * What was typed when a picture was pasted (José 11/11): it starts as the
 * caption, and `consume` empties the field only once the files are sent, so
 * closing the preview leaves the text where it was, like WhatsApp Web.
 */
export type TypedCaption = { text: string; consume: () => void };

/** La forma de una foto, para que la burbuja no salte al cargar. Sin soporte: sin medidas. */
export async function medidasDeImagen(archivo: File): Promise<{ width?: number; height?: number }> {
  if (!archivo.type.startsWith('image/') || typeof createImageBitmap !== 'function') return {};
  try {
    const imagen = await createImageBitmap(archivo);
    const medidas = { width: imagen.width, height: imagen.height };
    imagen.close();
    return medidas;
  } catch {
    return {};
  }
}

/**
 * Lo elegido, antes de mandarlo (W2), como WhatsApp Web: la vista de cada foto
 * o archivo, quitar alguno y un pie para el primero. Lo que el server rechazaría
 * (vacío o demasiado pesado) se marca acá, antes de subir. Las fotos salen más
 * livianas, como en WhatsApp (19/10); «HD» manda la original.
 */
export function SendFilesDialog(props: {
  archivos: File[];
  /** What was in the composer when the picture was pasted (José 11/11): it starts as the caption. */
  initialCaption?: string;
  onCerrar: () => void;
  onEnviar: (archivos: File[], pie: string, hd: boolean) => void;
}) {
  const [lista, setLista] = useState(props.archivos);
  const caption = useWritingField({ initial: props.initialCaption });
  const [hd, setHd] = useState(false);
  const canBeLighter = lista.some((archivo) => /^(image|video)\//.test(archivo.type) && archivo.type !== 'image/gif');
  const vistas = useMemo(() => lista.map((archivo) => (archivo.type.startsWith('image/') ? URL.createObjectURL(archivo) : null)), [lista]);
  useEffect(() => () => vistas.forEach((url) => url && URL.revokeObjectURL(url)), [vistas]);
  useEffect(() => {
    if (lista.length === 0) props.onCerrar();
  }, [lista.length, props]);
  const validos = lista.filter((archivo) => validateMedia({ mimeType: archivo.type, sizeBytes: archivo.size }).ok);
  const send = () => {
    if (validos.length > 0) props.onEnviar(validos, caption.text.trim(), hd);
  };
  return (
    <Overlay
      title={lista.length === 1 ? 'Enviar 1 archivo' : `Enviar ${lista.length} archivos`}
      onClose={props.onCerrar}
      unsaved={Boolean(caption.text.trim())}
      footer={
        // The chat's own bar (José 16/12): Enter sends, and a long comment grows.
        <WritingBar>
          <WritingPill tone="flat">
            <WritingField field={caption} testId="input-pie" placeholder="Añade un comentario" onEnter={send} autoFocus />
          </WritingPill>
          <SendButton data-testid="btn-enviar-archivos" aria-label="Enviar" disabled={validos.length === 0} onClick={send}>
            <Send size={20} />
          </SendButton>
        </WritingBar>
      }
    >
      <ul className="mb-3 grid grid-cols-3 gap-2">
        {lista.map((archivo, indice) => {
          const veredicto = validateMedia({ mimeType: archivo.type, sizeBytes: archivo.size });
          return (
            <li key={`${archivo.name}-${indice}`} className="relative overflow-hidden rounded-lg border border-outline/15 bg-background">
              {vistas[indice] ? (
                <img src={vistas[indice]!} alt={archivo.name} className="aspect-square w-full object-cover" />
              ) : (
                <div className="flex aspect-square flex-col items-center justify-center gap-1 p-2 text-center">
                  <FileText size={24} className="text-on-surface-variant" />
                  <span className="line-clamp-2 text-[11px]">{archivo.name}</span>
                  <span className="text-[10px] text-on-surface-variant">{formatBytes(archivo.size)}</span>
                </div>
              )}
              {!veredicto.ok ? <p role="alert" className="absolute inset-x-0 bottom-0 bg-error px-1 py-0.5 text-[10px] text-white">{veredicto.reason}</p> : null}
              <button type="button" aria-label={`Quitar ${archivo.name}`} onClick={() => setLista((actual) => actual.filter((_, i) => i !== indice))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white">
                <X size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      {canBeLighter ? (
        <label className="mb-3 flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
          <input data-testid="interruptor-hd" type="checkbox" checked={hd} onChange={(evento) => setHd(evento.target.checked)} className="h-5 w-5 accent-primary" />
          <span>
            <span className="font-semibold">Calidad HD</span>
            <span className="block text-[12px] text-on-surface-variant">{hd ? 'Se manda el original.' : 'Se manda más liviana, como en WhatsApp.'}</span>
          </span>
        </label>
      ) : null}
    </Overlay>
  );
}
