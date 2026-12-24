import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Bookmark, CheckSquare, ClipboardPlus, ChevronDown, Copy, CornerUpLeft, Flag, FolderUp, Forward, HandCoins, Heart, Info, MessagesSquare, Pencil, Pin, PinOff, Star, StarOff, Sticker, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EMOJIS_RAPIDOS, REPORT_ACTION_LABEL, accionesDeMensaje, actsAsMessage, canReportMessage, forwardsByReference, miReaccion, puedeEditar } from '@lilachat/shared';
import { pressMessage, useHeld } from './messagePress';
import { ReportDialog } from '../reports/ReportDialog';
import { useConversacion, type AccionSobreMensaje } from './contextoDeLaConversacion';
import { proofOf } from './debts/proofOf';
import type { StickerAction } from './contextoDeLaConversacion';
import type { MensajeEnPantalla } from './types';
import { MenuRoot } from '../ui/MenuRoot';
import { useWhatsappMarks } from '../spaces/clients/whatsapp/WhatsappMarkChipWeb';
import { WhatsappIcon } from '../spaces/clients/whatsapp/WhatsappIcon';

/**
 * El menú de un mensaje (W2), como WhatsApp Web: una flecha que aparece al
 * pasar el mouse (o con el foco del teclado) y despliega las acciones. Qué
 * acciones hay lo decide el motor compartido con la app (`accionesDeMensaje`).
 * Lo pendiente o fallido no tiene menú: todavía no existe en el server.
 */
export function MenuDelMensaje({ mensaje, mio }: { mensaje: MensajeEnPantalla; mio: boolean }) {
  const { chat, yo, jwt, nombres, detalle, isAppOf, onAccion, puedeFijar, fijados, onAbrirHilo, destacados, onStickerAction, onRegisterPayment, onSaveToDrive, onAddToReport, selection } = useConversacion();
  // «Denunciar» (Google Play, José 19/11): someone else's live message, not an app's card.
  const [reporting, setReporting] = useState(false);
  const held = useHeld(mensaje.clientKey);
  const [own, setOwn] = useState(false);
  if (mensaje.estado) return null;
  const canReport = canReportMessage({ mine: mio, deleted: Boolean(mensaje.deletedAt), kind: mensaje.kind }) && !isAppOf?.(mensaje.senderId);
  const secreto = Boolean(chat.encrypted);
  const acciones = accionesDeMensaje({
    mio,
    eliminado: Boolean(mensaje.deletedAt),
    conTexto: Boolean(mensaje.body),
    // José 13/12: a card, location or contact forwards whole, like a photo.
    esMedia: Boolean(mensaje.media) || forwardsByReference(mensaje),
    chatSecreto: secreto,
    // A debt's card says what its movement says: the amount is corrected in «Movimientos», not in the text.
    editable: mensaje.ref?.tipo !== 'deuda' && puedeEditar({ yo, autor: mensaje.senderId, kind: mensaje.kind, eliminado: Boolean(mensaje.deletedAt), secreto, enviadoEn: mensaje.at, ahora: Date.now() }).permitido,
    puedeFijar,
    fijado: fijados.has(mensaje.seq),
    esRespuestaDeHilo: mensaje.hiloDe !== undefined,
    destacado: destacados?.has(mensaje.seq),
    funLine: mensaje.kind === 'zumbido' || mensaje.kind === 'guino',
    selfChat: chat.kind === 'direct' && chat.memberIds.every((id) => id === yo),
    appMessageByAdmin: Boolean(detalle?.soyAdmin && isAppOf?.(mensaje.senderId)),
  });
  // A received (or own) sticker can be kept in «Mis stickers» or as a favorite (20/10), like the app.
  const isSticker = mensaje.kind === 'sticker' && Boolean(mensaje.media?.url) && !mensaje.deletedAt && Boolean(onStickerAction);
  // A GIF of the chat, mine or someone's, becomes my animated sticker (José, 22/10).
  const isGif = mensaje.media?.mime === 'image/gif' && !mensaje.deletedAt && Boolean(onStickerAction);
  const canBePayment = Boolean(onRegisterPayment) && proofOf(mensaje) !== null;
  const saveToDrive = onSaveToDrive?.([mensaje]);
  const toReport = onAddToReport?.([mensaje]);
  const stickerItem = (action: StickerAction, icon: ReactNode, label: string) => (
    <DropdownMenu.Item
      data-testid={`accion-sticker-${action}`}
      onSelect={() => onStickerAction?.(mensaje, action)}
      className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background"
    >
      {icon}
      {label}
    </DropdownMenu.Item>
  );
  const item = (accion: AccionSobreMensaje, icono: ReactNode, etiqueta: string, peligro = false) => (
    <DropdownMenu.Item
      data-testid={`accion-${accion}`}
      onSelect={() => onAccion(mensaje, accion)}
      className={`flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background ${peligro ? 'text-error' : ''}`}
    >
      {icono}
      {etiqueta}
    </DropdownMenu.Item>
  );
  return (
    <>
      {/* Not modal: a modal one traps the focus while it closes and the field does not get it. */}
      <MenuRoot modal={false} open={own || held} onOpenChange={(next) => { setOwn(next); if (!next) pressMessage(null); }}>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            data-testid={`menu-${mensaje.clientKey}`}
            aria-label="Opciones del mensaje"
            className="grid h-7 w-7 place-items-center rounded-full text-on-surface-variant opacity-0 transition-opacity hover:bg-background focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
          >
            <ChevronDown size={16} />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align={mio ? 'end' : 'start'}
            sideOffset={4}
            // On close Radix gives the focus back to the arrow: it took the focus that
            // reply and edit put in the field, and what was typed (and Enter) went to
            // the arrow, which opened the menu again (E2E, 19/10).
            onCloseAutoFocus={(evento) => evento.preventDefault()}
            className="z-40 min-w-[200px] rounded-xl border border-outline/15 bg-surface p-1 shadow-lg"
          >
            {held ? <QuickReactions mensaje={mensaje} /> : null}
            {acciones.responder ? item('responder', <CornerUpLeft size={16} />, 'Responder') : null}
            {acciones.hilo && onAbrirHilo ? item('hilo', <MessagesSquare size={16} />, 'Responder en hilo') : null}
            {acciones.copiar ? item('copiar', <Copy size={16} />, 'Copiar') : null}
            {isSticker ? stickerItem('keep', <Bookmark size={16} />, 'Guardar en Mis stickers') : null}
            {isSticker ? stickerItem('favorite', <Heart size={16} />, 'Agregar a favoritos') : null}
            {isGif ? stickerItem('gif', <Sticker size={16} />, 'Convertir en sticker animado') : null}
            {toReport?.addable && toReport.onAdd ? (
              <DropdownMenu.Item data-testid="accion-agregar-informe" onSelect={toReport.onAdd} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background">
                <ClipboardPlus size={16} /> Agregar al informe
              </DropdownMenu.Item>
            ) : null}
            {saveToDrive ? (
              <DropdownMenu.Item data-testid="accion-guardar-drive" onSelect={saveToDrive} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background">
                <FolderUp size={16} /> Guardar en el Drive
              </DropdownMenu.Item>
            ) : null}
            <SendToGroupItem mensaje={mensaje} />
            {canBePayment ? (
              <DropdownMenu.Item data-testid="accion-registrar-pago" onSelect={() => onRegisterPayment?.(mensaje)} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background">
                <HandCoins size={16} />
                Registrar como pago
              </DropdownMenu.Item>
            ) : null}
            {acciones.reenviar ? item('reenviar', <Forward size={16} />, 'Reenviar') : null}
            {/* José 14/12: several at once, like the APK; only where rows can be checked (not a thread panel). */}
            {acciones.reenviar && selection && mensaje.seq > 0 ? item('seleccionar', <CheckSquare size={16} />, 'Seleccionar') : null}
            {acciones.destacar === 'destacar' && actsAsMessage(mensaje) ? item('destacar', <Star size={16} />, 'Destacar') : null}
            {acciones.destacar === 'quitar' ? item('quitarDestacado', <StarOff size={16} />, 'Quitar destacado') : null}
            {acciones.fijar === 'fijar' ? item('fijar', <Pin size={16} />, 'Fijar') : null}
            {acciones.fijar === 'desfijar' ? item('desfijar', <PinOff size={16} />, 'Desfijar') : null}
            {acciones.editar ? item('editar', <Pencil size={16} />, 'Editar') : null}
            {acciones.info ? item('info', <Info size={16} />, 'Info') : null}
            {canReport ? (
              <DropdownMenu.Item data-testid="accion-denunciar" onSelect={() => setReporting(true)} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm text-error outline-none data-[highlighted]:bg-background">
                <Flag size={16} />
                {REPORT_ACTION_LABEL}
              </DropdownMenu.Item>
            ) : null}
            {acciones.eliminarParaMi ? item('eliminar', <Trash2 size={16} />, 'Eliminar', true) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </MenuRoot>
      {reporting ? <ReportDialog jwt={jwt} subject={{ target: 'message', chatId: chat.id, seq: mensaje.seq }} personName={nombres.get(mensaje.senderId) ?? 'esta persona'} onClose={() => setReporting(false)} /> : null}
    </>
  );
}

/**
 * «Enviar al grupo de WhatsApp» (José 23/12): a photo or video, the whole album, to the client's group. Only an admin's
 * channel with a group provides it, and only while some are not there yet. Mounted with the open menu: it reads the album.
 */
function SendToGroupItem({ mensaje }: { mensaje: MensajeEnPantalla }) {
  const send = useWhatsappMarks()?.offerFor([mensaje]);
  if (!send) return null;
  return (
    <DropdownMenu.Item data-testid="btn-enviar-al-grupo" onSelect={send} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm font-bold text-en-linea outline-none data-[highlighted]:bg-background">
      <WhatsappIcon size={16} /> Enviar al grupo de WhatsApp
    </DropdownMenu.Item>
  );
}

/** Held on a touch screen (José 17/12): the six quick reactions on top of the menu, as the APK. */
function QuickReactions({ mensaje }: { mensaje: MensajeEnPantalla }) {
  const { yo, onReaccionar } = useConversacion();
  if (!onReaccionar || mensaje.deletedAt || !actsAsMessage(mensaje)) return null;
  const mine = miReaccion(mensaje.reacciones, yo);
  return (
    <div data-testid="reacciones-al-mantener" className="mb-1 flex items-center justify-between gap-0.5 border-b border-outline/15 px-1 pb-1">
      {EMOJIS_RAPIDOS.map((emoji) => (
        <DropdownMenu.Item
          key={emoji}
          data-testid={`reaccion-mantener-${emoji}`}
          aria-label={emoji === mine ? `Quitar ${emoji}` : `Reaccionar con ${emoji}`}
          onSelect={() => onReaccionar(mensaje.seq, emoji === mine ? null : emoji)}
          className={`grid h-10 w-10 cursor-pointer select-none place-items-center rounded-full text-[22px] outline-none data-[highlighted]:bg-background ${emoji === mine ? 'bg-primary/15' : ''}`}
        >
          {emoji}
        </DropdownMenu.Item>
      ))}
    </div>
  );
}
