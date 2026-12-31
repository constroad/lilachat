import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Download, ExternalLink, MapPin } from 'lucide-react-native';
import { CAD_CARD_TEXT, cadMenuItemsOf, cadPdfButtonOf, isCadDocument, isWhatsappConvertible, officeExtensionOf, whatsappGroupPicture, WHATSAPP_SOMEONE, type WhatsappGroupMessage, type WhatsappMediaSource } from '@lilachat/shared';
import { CadFileCard, TAB_SHARE_OF_SCREEN, type CadCardAction } from '../../../chat/cad/CadFileCard';
import { nombreLimpio } from '../../../chat/archivoDescargado';
import { downloadToPhone } from '../../../chat/fileActions';
import { abrirConOtraApp } from '../../../chat/guardarYCompartir';
import { PdfChipButton } from '../../../chat/officePdf/OfficePdfChip';
import { useColores } from '../../../ui/tema';
import { useChatFont } from '../../../ui/chatFont';
import { MediaThumb } from './WhatsappParts';
import { WhatsappTabPictures } from './WhatsappTabPictures';
import { whatsappTimeOf } from './clientWhatsappStore';

/**
 * A message the client's WhatsApp group wrote, in the tab (José 24/12): on the left, with who wrote it, its photo or
 * file and its text, as WhatsApp draws what others say. Only an admin's view carries these. Its photo, video or
 * document opens in the chat's viewer (`onOpen`), never in another app (José 25/12: that restarted the APK).
 * A Word, Excel or CAD plan carries «Convertir a PDF» (José 29/12), which opens it in the viewer as its PDF.
 */
const PICTURE = 120;
const OPEN_LABEL: Record<string, string> = { image: 'Abrir la foto', video: 'Abrir el video' };

/** How the tab asks a plan's card for its picture (José 29/12, prototype `cad-card`), and where it says what failed. */
export type GroupCadCard = { jwt: string; thumbUrlOf: (messageId: string) => string; notice: (reason: string) => void };

/** A plan the group sent: its card, whose PDF is only seen here (it never goes to the group). */
function GroupCad({ message, cad, onOpen, onOpenPdf }: { message: WhatsappGroupMessage; cad: GroupCadCard; onOpen: (id: string) => void; onOpenPdf: (id: string) => void }) {
  const colors = useColores();
  const media = message.media!;
  const extension = officeExtensionOf(media) ?? 'dwg';
  const name = media.fileName ? nombreLimpio(media.fileName) : `Plano.${extension}`;
  const file = { url: media.url ?? '', cuando: new Date(message.at), mime: media.mime, seq: -1, nombre: name };
  const rows: Record<string, CadCardAction> = {
    descargar: { id: 'descargar', label: CAD_CARD_TEXT.download(extension), icon: <Download size={20} color={colors['on-surface-variant']} />, onPress: () => void downloadToPhone(file, cad.notice) },
    'otra-app': { id: 'otra-app', label: CAD_CARD_TEXT.openWith, icon: <ExternalLink size={20} color={colors['on-surface-variant']} />, onPress: () => void abrirConOtraApp(file).then((opened) => !opened.ok && cad.notice(opened.motivo)) },
  };
  // The tab cannot forward (design A's `MORE_WA`): what goes from here reaches no chat.
  const actions = cadMenuItemsOf({ openWith: true, forward: false }).flatMap((id) => rows[id] ?? []);
  const pdf = { ...cadPdfButtonOf(true, false), onPress: () => onOpenPdf(message.id) };
  const time = <Text className="text-[11px] text-on-surface-variant">{whatsappTimeOf(message.at)}</Text>;
  return <CadFileCard testId={message.id} name={name} extension={extension} sizeBytes={media.sizeBytes} thumbUrl={cad.thumbUrlOf(message.id)} jwt={cad.jwt} pdf={pdf} actions={actions} onView={() => onOpen(message.id)} time={message.text ? undefined : time} shareOfScreen={TAB_SHARE_OF_SCREEN} />;
}

/** Whether the group's message draws as a plan's card, which carries its own time (design A). */
const drawsCadCard = (message: WhatsappGroupMessage, cad: GroupCadCard | undefined): boolean => Boolean(cad && message.media?.url && isCadDocument(message.media));

type GroupOpeners = { onOpen: (id: string) => void; onOpenPdf?: (id: string) => void };

/** The tab's gallery (José 29/12): what the chat's messages say of each line, each picture's place, and the viewer. */
export type TabPictureOpeners = { lookup: ReadonlyMap<number, WhatsappMediaSource>; seqOf: (key: string) => number; onOpen: (seq: number) => void };

/** The message's photo, video or file: a plan's card, or its thumbnail with «Convertir a PDF» under an office file. */
function GroupFile({ message, cad, onOpen, onOpenPdf, pictures }: GroupOpeners & { message: WhatsappGroupMessage; cad?: GroupCadCard; pictures?: TabPictureOpeners }) {
  const showPdf = onOpenPdf ?? onOpen;
  if (cad && drawsCadCard(message, cad)) return <GroupCad message={message} cad={cad} onOpen={onOpen} onOpenPdf={showPdf} />;
  // A photo or video: whole, as the chat draws it, opening the viewer across the tab's pictures (José 29/12).
  const picture = pictures ? whatsappGroupPicture(message) : null;
  if (picture && pictures) return <WhatsappTabPictures pictures={[picture]} seqOf={pictures.seqOf} onOpen={pictures.onOpen} />;
  const thumb = <MediaThumb message={{ seq: -1, kind: message.kind, clientKey: message.id, media: message.media }} side={PICTURE} radius={12} />;
  const pictured = Boolean(message.media) && message.kind !== 'audio';
  return (
    <>
      {pictured ? (message.media?.url ? <Pressable testID={`whatsapp-abrir-${message.id}`} accessibilityRole="imagebutton" accessibilityLabel={OPEN_LABEL[message.kind] ?? 'Abrir el archivo'} onPress={() => onOpen(message.id)}>{thumb}</Pressable> : thumb) : null}
      {isWhatsappConvertible(message) ? <PdfChipButton testID={`whatsapp-pdf-${message.id}`} working={false} mine={false} onPress={() => showPdf(message.id)} /> : null}
    </>
  );
}

/** `onOpenPdf`: the chip shows the PDF (a plan's own tap opens the plan viewer, José 29/12). `cad`: plans get their card. */
export function GroupMessage(props: GroupOpeners & { message: WhatsappGroupMessage; showGroup: boolean; cad?: GroupCadCard; pictures?: TabPictureOpeners }) {
  const { message } = props;
  const colors = useColores();
  const font = useChatFont();
  return (
    <Animated.View entering={FadeIn.duration(300)} testID={`whatsapp-grupo-${message.id}`} className="max-w-[84%] gap-1 self-start rounded-[20px] rounded-bl-md bg-surface px-3 pb-1.5 pt-2">
      <Text numberOfLines={1} className="text-[12.5px] font-bold text-en-linea">
        {message.author ?? WHATSAPP_SOMEONE}
        {props.showGroup ? <Text className="font-normal text-on-surface-variant">{` · ${message.group}`}</Text> : null}
      </Text>
      <GroupFile message={message} cad={props.cad} onOpen={props.onOpen} onOpenPdf={props.onOpenPdf} pictures={props.pictures} />
      {message.kind === 'location' ? (
        <View className="flex-row items-center gap-1">
          <MapPin size={15} color={colors['on-surface']} />
          <Text className="text-[14px] text-on-surface">Ubicación</Text>
        </View>
      ) : null}
      {message.kind === 'audio' ? <Text className="text-[14px] text-on-surface-variant">Nota de voz</Text> : null}
      {message.text ? <Text selectable className="text-on-surface" style={{ fontSize: font.size, lineHeight: font.line }}>{message.text}</Text> : null}
      {drawsCadCard(message, props.cad) && !message.text ? null : <Text className="self-end text-[11.5px] text-on-surface-variant">{whatsappTimeOf(message.at)}</Text>}
    </Animated.View>
  );
}
