import { useState, type ReactNode } from 'react';
import { Pressable, Text, ToastAndroid, View } from 'react-native';
import { Modal } from '../ui/Modal';
import * as Clipboard from 'expo-clipboard';
import { Copy, CornerUpLeft, EllipsisVertical, Flag, FolderUp, Forward, Info, MessageCircle, MessagesSquare, Pencil, Pin, PinOff, Star, StarOff, Trash2, X } from 'lucide-react-native';
import { DRIVE_SAVE_ACTION, REPORT_ACTION_LABEL, REPORT_PHOTO_ACTION, canReportMessage, isDriveSavable, puedeEditar, reportPhotoOffer } from '@lilachat/shared';
import { accionesDeMensaje, accionesDeVarios, forwardsByReference, planDeReenvio, textoParaCopiar } from '@lilachat/shared';
import { ForwardScreen } from './reenviar/ForwardScreen';
import { useMargenes } from '../ui/useMargenes';
import { useColores } from '../ui/tema';
import type { ChatMessage } from './useChat';
import { InfoDelMensaje } from './InfoDelMensaje';
import { ReportSheet } from '../reports/ReportSheet';
import { repartirAcciones, type AccionDeBarra } from './barraDeSeleccion';
import type { DestacadosDelChat } from './destacados/useDestacadosDelChat';
import { useAvailableWidth } from '../ui/availableWidth';
import { Alert } from '../ui/ask/alert';
import { whatsappActionOffered } from '../spaces/clients/whatsapp/clientWhatsappStore';
import { ReportPulseIcon } from './reportPhotoSave/ReportPhotoParts';

const avisar = (texto: string) => ToastAndroid.show(texto, ToastAndroid.SHORT);

/**
 * La barra de los mensajes elegidos con pulsación larga (FL9; auditoría §46.2:
 * solo había «Eliminar», de a uno, sin confirmar, y aparecía en mensajes
 * ajenos).
 *
 * Como WhatsApp: responder y editar (con uno), copiar, reenviar y eliminar,
 * que pregunta «para todos» (solo si todo es propio) o «para mí» (se oculta en
 * este teléfono). Reemplaza a la cabecera mientras dura.
 */
export function SeleccionDeMensaje(params: {
  /** Los elegidos, uno o más. */
  mensajes: ChatMessage[];
  yo: string;
  chatSecreto: boolean;
  /** The chat with myself (José 13/11): my messages are deleted on the server, so every device sees it. */
  selfChat?: boolean;
  /** The channel's apps, when I admin it (José 13/11): their cards I delete for everyone. */
  appCardsIDelete?: ReadonlySet<string>;
  /** Para pedir la «Info» de un mensaje propio (FL9). */
  chatId: string;
  jwt: string;
  onCancelar: () => void;
  onResponder: (seq: number) => void;
  onEliminarParaTodos: (seq: number) => Promise<{ ok: boolean; motivo?: string }>;
  onEliminarParaMi: (seq: number) => void;
  /** Editar (José, 17/10/2026): el texto vuelve al campo de escribir. */
  onEditar: (seq: number, texto: string) => void;
  onError: (texto: string) => void;
  /** Fijar arriba del chat (19/10): en un grupo, solo los admins. */
  puedeFijar: boolean;
  fijados: ReadonlySet<number>;
  onFijar: (seq: number) => void;
  onDesfijar: (seq: number) => void;
  /** E3: abrir el hilo de este mensaje. */
  onAbrirHilo?: (seq: number) => void;
  /** La estrella personal (20/10): destacar o quitar los elegidos. */
  destacados?: DestacadosDelChat;
  /** Report someone else's message (Google Play, José 19/11): the author's name and the chat's apps, which are not reported. */
  nombreDe?: (userId: string) => string;
  appIds?: ReadonlySet<string>;
  /** «Guardar en el Drive» (José 22/12): only in a client's channel, for who sees its Drive, when all are savable. */
  onGuardarEnDrive?: (seqs: number[]) => void;
  /** «Enviar al grupo de WhatsApp» (José 23/12): a client's channel with a group, for a space admin, on photos, videos and documents. */
  onEnviarAlGrupo?: (seqs: number[]) => void;
  /** «Agregar al informe» (José 23/12): a client's channel, for who sees its reports; on only when all are photos, and then it pulses. */
  onAgregarAlInforme?: (seqs: number[]) => void;
}) {
  const colores = useColores();
  const margenes = useMargenes();
  const width = useAvailableWidth();
  const [reenviando, setReenviando] = useState(false);
  const [viendoInfo, setViendoInfo] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { mensajes } = params;
  const mensaje = mensajes[0];
  const texto = mensaje?.body?.trim() ?? '';
  const acciones = accionesDeVarios(
    mensajes.map((uno) =>
      accionesDeMensaje({
        // The server writes the notices: nobody can delete them for all or see their info.
        mio: uno.senderId === params.yo && uno.kind !== 'system',
        eliminado: Boolean(uno.deletedAt),
        conTexto: Boolean(uno.body?.trim()),
        // José 13/12: a card, location or contact forwards whole, like a photo.
        esMedia: Boolean(uno.media) || forwardsByReference(uno),
        chatSecreto: params.chatSecreto,
        selfChat: params.selfChat,
        appMessageByAdmin: params.appCardsIDelete?.has(uno.senderId),
        esRespuestaDeHilo: uno.hiloDe !== undefined,
        // A card (a debt's movement travels as text) is corrected in its own sheet: its words are not mine to rewrite.
        editable: !uno.ref && puedeEditar({
          yo: params.yo,
          autor: uno.senderId,
          kind: uno.kind,
          eliminado: Boolean(uno.deletedAt),
          secreto: params.chatSecreto,
          enviadoEn: uno.at,
          ahora: Date.now(),
        }).permitido,
        puedeFijar: params.puedeFijar,
        fijado: params.fijados.has(uno.seq),
        destacado: params.destacados?.seqs.has(uno.seq),
      })
    )
  );
  const seqs = mensajes.map((uno) => uno.seq);
  if (!mensaje) return null;
  const reportOffer = params.onAgregarAlInforme ? reportPhotoOffer(mensajes) : { offered: false, addable: false };
  const reportable = mensajes.length === 1 && canReportMessage({ mine: mensaje.senderId === params.yo, deleted: Boolean(mensaje.deletedAt), kind: mensaje.kind }) && !params.appIds?.has(mensaje.senderId);

  const eliminar = () => {
    const opciones: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar para mí',
        onPress: () => {
          seqs.forEach(params.onEliminarParaMi);
          params.onCancelar();
        },
      },
    ];
    if (acciones.eliminarParaTodos) {
      opciones.push({
        text: 'Eliminar para todos',
        style: 'destructive',
        onPress: () => {
          params.onCancelar();
          void Promise.all(seqs.map((seq) => params.onEliminarParaTodos(seq))).then((resultados) => {
            const fallo = resultados.find((resultado) => !resultado.ok);
            if (fallo) params.onError(fallo.motivo ?? 'No se pudo eliminar.');
          });
        },
      });
    }
    Alert.alert(seqs.length === 1 ? '¿Eliminar el mensaje?' : `¿Eliminar ${seqs.length} mensajes?`, undefined, opciones);
  };

  const disponibles = [
    acciones.responder ? 'responder' : null,
    acciones.hilo && params.onAbrirHilo ? 'hilo' : null,
    reportOffer.offered ? 'informe' : null,
    params.onGuardarEnDrive && mensajes.every((one) => isDriveSavable(one)) ? 'drive' : null,
    params.onEnviarAlGrupo && whatsappActionOffered(mensajes) ? 'whatsapp' : null,
    acciones.destacar && params.destacados ? 'destacar' : null,
    acciones.fijar ? 'fijar' : null,
    acciones.reenviar ? 'reenviar' : null,
    'eliminar',
    acciones.copiar ? 'copiar' : null,
    acciones.editar ? 'editar' : null,
    acciones.info ? 'info' : null,
    reportable ? 'denunciar' : null,
  ].filter((accion): accion is AccionDeBarra => accion !== null);
  // Todo en UNA línea (José, 19/10): lo que no entra va a «⋮», y eliminar nunca.
  const { visibles, enMenu } = repartirAcciones(disponibles, width);
  const icono = colores['on-surface'];
  const botones: Record<AccionDeBarra, { testID: string; etiqueta: string; icono: ReactNode; onPress: () => void }> = {
    responder: {
      testID: 'btn-responder-mensaje',
      etiqueta: 'Responder',
      icono: <CornerUpLeft size={20} color={icono} />,
      onPress: () => {
        params.onResponder(mensaje.seq);
        params.onCancelar();
      },
    },
    hilo: {
      testID: 'btn-hilo-mensaje',
      etiqueta: 'Responder en hilo',
      icono: <MessagesSquare size={20} color={icono} />,
      onPress: () => {
        params.onAbrirHilo?.(mensaje.seq);
        params.onCancelar();
      },
    },
    destacar: {
      testID: acciones.destacar === 'quitar' ? 'btn-quitar-destacado' : 'btn-destacar-mensaje',
      etiqueta: acciones.destacar === 'quitar' ? 'Quitar destacado' : 'Destacar',
      icono: acciones.destacar === 'quitar' ? <StarOff size={20} color={icono} /> : <Star size={20} color={icono} />,
      onPress: () => {
        void params.destacados?.alternar(seqs).then((resultado) => !resultado.ok && params.onError('No se pudo destacar. Revisa tu conexión.'));
        params.onCancelar();
      },
    },
    fijar: {
      testID: acciones.fijar === 'desfijar' ? 'btn-desfijar-mensaje' : 'btn-fijar-mensaje',
      etiqueta: acciones.fijar === 'desfijar' ? 'Desfijar' : 'Fijar',
      icono: acciones.fijar === 'desfijar' ? <PinOff size={20} color={icono} /> : <Pin size={20} color={icono} />,
      onPress: () => {
        if (acciones.fijar === 'desfijar') params.onDesfijar(mensaje.seq);
        else params.onFijar(mensaje.seq);
        params.onCancelar();
      },
    },
    informe: {
      testID: 'btn-agregar-al-informe',
      etiqueta: REPORT_PHOTO_ACTION,
      icono: <ReportPulseIcon pulsing={reportOffer.addable} color={reportOffer.addable ? colores.primary : colores['on-surface-variant']} />,
      onPress: reportOffer.addable
        ? () => {
            params.onAgregarAlInforme?.(seqs);
            params.onCancelar();
          }
        : () => avisar(reportOffer.reason ?? REPORT_PHOTO_ACTION),
    },
    drive: {
      testID: 'btn-guardar-en-drive',
      etiqueta: DRIVE_SAVE_ACTION,
      icono: <FolderUp size={20} color={colores.primary} />,
      onPress: () => {
        params.onGuardarEnDrive?.(seqs);
        params.onCancelar();
      },
    },
    whatsapp: {
      testID: 'btn-enviar-al-grupo',
      etiqueta: 'Enviar al grupo de WhatsApp',
      icono: <MessageCircle size={20} color={colores['en-linea']} />,
      onPress: () => {
        params.onEnviarAlGrupo?.(seqs);
        params.onCancelar();
      },
    },
    reenviar: { testID: 'btn-reenviar-mensaje', etiqueta: 'Reenviar', icono: <Forward size={20} color={icono} />, onPress: () => setReenviando(true) },
    eliminar: { testID: 'btn-eliminar-mensaje', etiqueta: 'Eliminar', icono: <Trash2 size={20} color={colores.error} />, onPress: eliminar },
    copiar: {
      testID: 'btn-copiar-mensaje',
      etiqueta: 'Copiar',
      icono: <Copy size={20} color={icono} />,
      onPress: () => {
        void Clipboard.setStringAsync(textoParaCopiar(mensajes)).then(() => avisar('Copiado'));
        params.onCancelar();
      },
    },
    editar: {
      testID: 'btn-editar-mensaje',
      etiqueta: 'Editar',
      icono: <Pencil size={19} color={icono} />,
      onPress: () => {
        params.onEditar(mensaje.seq, texto);
        params.onCancelar();
      },
    },
    info: { testID: 'btn-info-mensaje', etiqueta: 'Info', icono: <Info size={20} color={icono} />, onPress: () => setViendoInfo(true) },
    denunciar: { testID: 'btn-denunciar-mensaje', etiqueta: REPORT_ACTION_LABEL, icono: <Flag size={20} color={colores.error} />, onPress: () => setReporting(true) },
  };

  return (
    <>
      <View
        testID="barra-seleccion"
        className="flex-row items-center border-b border-outline/10 bg-surface px-2 pb-3"
        style={{ paddingTop: margenes.cabecera }}
      >
        <Accion testID="btn-cancelar-seleccion" etiqueta="Cancelar la selección" onPress={params.onCancelar}>
          <X size={22} color={colores['on-surface']} />
        </Accion>
        {/* Solo el número: con todas las acciones, «1 seleccionado» se partía en dos líneas. */}
        <Text
          testID="conteo-mensajes"
          accessibilityLabel={seqs.length === 1 ? '1 seleccionado' : `${seqs.length} seleccionados`}
          className="flex-1 pl-1 text-lg font-semibold text-on-surface"
          numberOfLines={1}
        >
          {seqs.length}
        </Text>
        {visibles.map((accion) => (
          <Accion key={accion} testID={botones[accion].testID} etiqueta={botones[accion].etiqueta} onPress={botones[accion].onPress}>
            {botones[accion].icono}
          </Accion>
        ))}
        {enMenu.length ? (
          <Accion testID="btn-mas-acciones" etiqueta="Más acciones" onPress={() => setMenuAbierto(true)}>
            <EllipsisVertical size={20} color={colores['on-surface']} />
          </Accion>
        ) : null}
      </View>
      <Modal visible={menuAbierto} transparent animationType="fade" onRequestClose={() => setMenuAbierto(false)} statusBarTranslucent>
        <Pressable className="flex-1" onPress={() => setMenuAbierto(false)} accessibilityLabel="Cerrar el menú">
          <View testID="menu-mas-acciones" className="absolute right-2 min-w-[180px] rounded-xl border border-outline/10 bg-surface py-1" style={{ top: margenes.cabecera + 48, elevation: 6 }}>
            {enMenu.map((accion) => (
              <Pressable
                key={accion}
                testID={botones[accion].testID}
                onPress={() => {
                  setMenuAbierto(false);
                  botones[accion].onPress();
                }}
                android_ripple={{ color: colores.outline }}
                className="min-h-[48px] flex-row items-center gap-3 px-4"
              >
                {botones[accion].icono}
                <Text className="text-base text-on-surface">{botones[accion].etiqueta}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
      <InfoDelMensaje
        visible={viendoInfo}
        chatId={params.chatId}
        seq={mensaje.seq}
        jwt={params.jwt}
        onCerrar={() => setViendoInfo(false)}
      />
      {reporting ? (
        <ReportSheet
          jwt={params.jwt}
          subject={{ target: 'message', chatId: params.chatId, seq: mensaje.seq }}
          personName={params.nombreDe?.(mensaje.senderId) ?? 'esta persona'}
          onClose={() => {
            setReporting(false);
            params.onCancelar();
          }}
        />
      ) : null}
      <ForwardScreen
        visible={reenviando}
        steps={planDeReenvio(mensajes.map((uno) => ({ ...uno, chatId: params.chatId })), { secret: params.chatSecreto })}
        token={params.jwt}
        onError={params.onError}
        onClose={() => setReenviando(false)}
        onSent={(nombres) => {
          setReenviando(false);
          params.onCancelar();
          avisar(`Reenviado a ${nombres.join(', ')}`);
        }}
      />
    </>
  );
}

function Accion(props: { testID: string; etiqueta: string; onPress: () => void; children: React.ReactNode }) {
  const colores = useColores();
  return (
    <Pressable
      testID={props.testID}
      accessibilityLabel={props.etiqueta}
      onPress={props.onPress}
      android_ripple={{ color: colores.outline, borderless: true, radius: 22 }}
      className="h-11 w-11 items-center justify-center"
    >
      {props.children}
    </Pressable>
  );
}
