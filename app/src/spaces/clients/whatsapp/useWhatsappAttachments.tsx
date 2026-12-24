import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import type { WhatsappChoice } from '@lilachat/shared';
import { AttachSheet } from '../../../chat/AttachSheet';
import { ChatCamera } from '../../../chat/camara/CamaraDelChat';
import { EnviarFotos } from '../../../chat/EnviarFotos';
import { StagedStrip } from '../../../chat/StagedStrip';
import { useChatAttachments } from '../../../chat/useAdjuntosDelChat';

type Params = {
  chatId: string;
  /** The group of the box's chip, read when something is sent. */
  choice: () => Pick<WhatsappChoice, 'key' | 'serviceId'> | null;
  /** What is typed goes with the documents picked from the clip, and the box empties. */
  takeText: () => string;
  onError: (text: string) => void;
};

/**
 * Photos, videos and files from the «WhatsApp» tab's box (José 24/12: the tab could not attach nor take photos).
 * The chat's own pieces, aimed at the client's group: the clip (`AttachSheet` with its
 * gallery and «Documento»), the chat camera, the waiting thumbnails, the preview with captions and HD, and the same
 * persisted file queue. Each file lands in the channel like any photo and carries its group; once a send is all up,
 * the server sends it to that group as one album, each file with its own caption.
 */
export function useWhatsappAttachments(params: Params) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const latest = useRef(params);
  latest.current = params;
  const attachments = useChatAttachments({ chatId: params.chatId, onError: params.onError, whatsapp: () => latest.current.choice() });
  const { staged, camara } = attachments;
  const openSheet = () => {
    Keyboard.dismiss();
    setSheetOpen(true);
  };
  const pickFile = () => {
    const caption = latest.current.takeText().trim();
    void attachments.pickFile(caption || undefined);
  };
  const overlays = (
    <>
      <AttachSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} onPickMedia={attachments.pickMedia} onPickGallery={() => void attachments.pickFromGallery()} onPickFile={pickFile} />
      <ChatCamera visible={camara.abierta} nombreDelChat="el grupo de WhatsApp" onEnviar={(shots, options) => void camara.enviar(shots, options)} onGaleria={camara.aLaGaleria} onCerrar={camara.cerrar} />
      <EnviarFotos fotos={attachments.fotosElegidas} onCancelar={attachments.cerrarFotos} onEnviar={(shots, options) => void attachments.alEnviarFotos(shots, options)} />
    </>
  );
  return {
    hasStaged: staged.items.length > 0,
    /** The waiting photos go with the typed text as the first one's caption, as in the chat's field. */
    sendStaged: staged.send,
    // Mounted even when empty, at height 0: the last removal closes smoothly, as in the chat.
    strip: <StagedStrip staged={staged} />,
    openSheet,
    openCamera: attachments.alCamara,
    overlays,
  };
}
