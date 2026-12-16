import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { AttachSheet } from './AttachSheet';
import { ChatCamera } from './camara/CamaraDelChat';
import { EnviarFotos } from './EnviarFotos';
import { StagedStrip } from './StagedStrip';
import { PasteImageChip } from './PasteImageChip';
import { useClipboardImage } from './useClipboardImage';
import { threadUploadTarget } from './threadReply';
import { useChatAttachments } from './useAdjuntosDelChat';

type ThreadAttachmentParams = {
  chatId: string;
  chatName: string;
  /** The open thread's root; null = closed. */
  root: number | null;
  alsoInChat: boolean;
  /** `threadCanPaste`: a copied image can be pasted into the reply field (José 06/12). */
  canPaste: boolean;
  /** A file left with «También enviar al chat»: it counts for one, like a text reply. */
  onSpent: () => void;
  onError: (text: string) => void;
};

/**
 * Photos, videos and files in a thread (José 06/12: «en un hilo no puedo adjuntar fotos, videos ni
 * archivos»). The chat's own pieces, aimed at the thread: the clip (`AttachSheet` with its gallery and
 * «Documento»), the chat camera, the waiting thumbnails, the preview with captions and HD, and the same
 * persisted file queue (resumable upload included), and the chat's «Pegar la imagen copiada». Everything is
 * drawn inside the thread's modal.
 */
export function useThreadAttachments(params: ThreadAttachmentParams) {
  const { root, alsoInChat } = params;
  const [sheetOpen, setSheetOpen] = useState(false);
  const attachments = useChatAttachments({
    chatId: params.chatId,
    onError: params.onError,
    target: () => (root === null ? {} : threadUploadTarget(root, alsoInChat)),
    onTargetSpent: params.onSpent,
  });
  const { staged, clearStaged, camara } = attachments;
  // The chat's own paste (21/10): the chip offers the copied image, which waits with the other photos.
  const clipboard = useClipboardImage(params.canPaste, true);
  useEffect(() => {
    clearStaged();
    setSheetOpen(false);
  }, [root, clearStaged]);

  const openSheet = () => {
    Keyboard.dismiss();
    setSheetOpen(true);
  };
  const overlays = (
    <>
      <AttachSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} onPickMedia={attachments.pickMedia} onPickGallery={() => void attachments.pickFromGallery()} onPickFile={() => void attachments.pickFile()} />
      <ChatCamera visible={camara.abierta} nombreDelChat={params.chatName} onEnviar={(shots, options) => void camara.enviar(shots, options)} onGaleria={camara.aLaGaleria} onCerrar={camara.cerrar} />
      <EnviarFotos fotos={attachments.fotosElegidas} onCancelar={attachments.cerrarFotos} onEnviar={(shots, options) => void attachments.alEnviarFotos(shots, options)} />
    </>
  );
  const pasteChip = clipboard.offer ? <PasteImageChip onDismiss={clipboard.dismiss} onPaste={() => void clipboard.paste().then((photo) => photo && attachments.pastePhoto(photo))} /> : null;
  return {
    pasteChip,
    hasStaged: staged.items.length > 0,
    /** The waiting photos go with the typed text as their caption, as in the chat's field. */
    sendStaged: staged.send,
    // Mounted even when empty, at height 0: the last removal closes smoothly, as in the chat.
    strip: <StagedStrip staged={staged} />,
    openSheet,
    openCamera: attachments.alCamara,
    overlays,
  };
}
