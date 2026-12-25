import { useState, type ComponentProps, type ReactNode } from 'react';
import { viewerForwardSteps } from '@lilachat/shared';

/** What the viewer forwards: the steps the long press would send. */
type ForwardSteps = NonNullable<ReturnType<typeof viewerForwardSteps>>;
import { ForwardScreen } from './reenviar/ForwardScreen';
import { abrirConOtraApp, compartirFoto, guardarEnGaleria } from './guardarYCompartir';
import { VisorDeImagen } from './VisorDeImagen';
import { openChatGifInEditor } from './stickers/chatGifEditor';
import { isPdf } from './pdf/pdfSource';
import { Alert } from '../ui/ask/alert';

type Foto = NonNullable<ComponentProps<typeof VisorDeImagen>['foto']>;

/**
 * El visor de fotos del chat con lo que se hace desde él: guardar, compartir,
 * eliminar y abrir con otra app (salió de `ChatScreen`). El resultado se DICE
 * dentro del visor: una descarga que no avisa deja sin saber si reintentar.
 */
/**
 * The viewer's trash deletes for everyone, with no way back: it asks first (José 13/11, the thread's
 * test photo went with one tap). The long press of the chat already asked; the viewer did not.
 */
function confirmDeleteForEveryone(run: () => Promise<void>): void {
  Alert.alert('¿Eliminar para todos?', 'La foto desaparece del chat para todos.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar para todos', style: 'destructive', onPress: () => void run() },
  ]);
}

export function VisorDelChat(props: {
  fotos: Foto[];
  viendoSeq: number | null;
  onCambiar: (seq: number | null) => void;
  onEliminar: (seq: number) => Promise<{ ok: boolean; motivo?: string }>;
  onError: (texto: string) => void;
  /** Where a GIF can become my animated sticker (pending 37); absent in a secret chat. */
  gifSticker?: { jwt: string; chatId: string };
  /** A PDF opens in the app's viewer (pending 7); `false` = this build has none, so another app opens it. */
  onOpenPdf?: (seq: number) => boolean;
  /** A form's option seen in the viewer (design h-03). */
  action?: { label: string; onPress: (url: string) => void };
  /** What the opener adds under the photo: «Antes / Después» in a service's Drive. */
  footer?: ReactNode;
  /** «Reenviar» to another chat or channel (José 06/12): the chat's messages only, never a Drive file. */
  forward?: { chatId: string; jwt: string; secret: boolean };
}) {
  const { gifSticker, forward } = props;
  /** El resultado de descargar/compartir, que se pinta DENTRO del visor. */
  const [avisoVisor, setAvisoVisor] = useState('');
  /** What «Reenviar a…» sends: the photo on screen, by reference, like the long press. */
  const [forwarding, setForwarding] = useState<ForwardSteps | null>(null);
  const say = (text: string) => {
    setAvisoVisor(text);
    setTimeout(() => setAvisoVisor(''), 3000);
  };
  const forwardStepsOf = (seq: number) => (forward ? viewerForwardSteps({ chatId: forward.chatId, seq, secret: forward.secret }) : null);
  const shown = props.fotos.find((foto) => foto.seq === props.viendoSeq);
  return (
  <>
  <VisorDeImagen
    foto={props.fotos.find((foto) => foto.seq === props.viendoSeq) ?? null}
    otras={props.fotos}
    onCerrar={() => props.onCambiar(null)}
    onCambiar={(otra) => props.onCambiar(otra.seq)}
    aviso={avisoVisor}
    {...(props.action ? { action: props.action } : {})}
    footer={props.footer}
    onDescargar={async (f) => {
      // El resultado se DICE en los dos sentidos, y DENTRO del visor: una
      // descarga que no avisa nada deja sin saber si hay que reintentar.
      setAvisoVisor('Guardando…');
      const r = await guardarEnGaleria({ url: f.url, cuando: f.cuandoReal, mime: f.mime, seq: f.seq });
      setAvisoVisor(r.ok ? 'Guardada en tu galería' : r.motivo);
      setTimeout(() => setAvisoVisor(''), 3000);
    }}
    onCompartir={async (f) => {
      const r = await compartirFoto({ url: f.url, cuando: f.cuandoReal, mime: f.mime, seq: f.seq });
      if (!r.ok) {
        setAvisoVisor(r.motivo);
        setTimeout(() => setAvisoVisor(''), 3000);
      }
    }}
    onReenviar={shown && forwardStepsOf(shown.seq) ? (f) => setForwarding(forwardStepsOf(f.seq)) : undefined}
    onEliminar={(f) => confirmDeleteForEveryone(async () => {
      props.onCambiar(null);
      const r = await props.onEliminar(f.seq);
      if (!r.ok) props.onError(r.motivo ?? 'No se pudo eliminar.');
    })}
    onMakeSticker={gifSticker ? async (f) => {
      // José 26/11: the GIF opens the sticker editor (to add a sound); the viewer gives way to it.
      setAvisoVisor('Abriendo el GIF…');
      const problem = await openChatGifInEditor({ ...gifSticker, seq: f.seq, url: f.url });
      setAvisoVisor(problem ?? '');
      if (problem) setTimeout(() => setAvisoVisor(''), 3000);
      else props.onCambiar(null);
    } : undefined}
    onAbrirArchivo={async (f) => {
      if (isPdf(f.mime) && props.onOpenPdf?.(f.seq)) return props.onCambiar(null);
      setAvisoVisor('Abriendo…');
      const r = await abrirConOtraApp({
        url: f.url,
        cuando: f.cuandoReal,
        mime: f.mime,
        seq: f.seq,
        nombre: f.nombre,
      });
      setAvisoVisor(r.ok ? '' : r.motivo);
      if (!r.ok) setTimeout(() => setAvisoVisor(''), 4000);
    }}
  />
  {forward ? (
    <ForwardScreen
      fullWindow
      visible={forwarding !== null}
      steps={forwarding ?? []}
      token={forward.jwt}
      onError={say}
      onClose={() => setForwarding(null)}
      onSent={(names) => {
        setForwarding(null);
        say(`Reenviado a ${names.join(', ')}`);
      }}
    />
  ) : null}
  </>
  );
}
