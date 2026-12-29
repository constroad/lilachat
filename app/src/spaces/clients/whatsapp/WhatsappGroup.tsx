import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { MapPin } from 'lucide-react-native';
import { isWhatsappConvertible, WHATSAPP_SOMEONE, type WhatsappGroupMessage } from '@lilachat/shared';
import { PdfChipButton } from '../../../chat/officePdf/OfficePdfChip';
import { useColores } from '../../../ui/tema';
import { MediaThumb } from './WhatsappParts';
import { whatsappTimeOf } from './clientWhatsappStore';

/**
 * A message the client's WhatsApp group wrote, in the tab (José 24/12): on the left, with who wrote it, its photo or
 * file and its text, as WhatsApp draws what others say. Only an admin's view carries these. Its photo, video or
 * document opens in the chat's viewer (`onOpen`), never in another app (José 25/12: that restarted the APK).
 * A Word, Excel or CAD plan carries «Convertir a PDF» (José 29/12), which opens it in the viewer as its PDF.
 */
const PICTURE = 120;
const OPEN_LABEL: Record<string, string> = { image: 'Abrir la foto', video: 'Abrir el video' };

/** `onOpenPdf`: the chip shows the PDF (a plan's own tap opens the plan viewer, José 29/12). */
export function GroupMessage(props: { message: WhatsappGroupMessage; showGroup: boolean; onOpen: (id: string) => void; onOpenPdf?: (id: string) => void }) {
  const { message } = props;
  const colors = useColores();
  const pictured = Boolean(message.media) && message.kind !== 'audio';
  const openable = Boolean(message.media?.url);
  const convertible = isWhatsappConvertible(message);
  const thumb = <MediaThumb message={{ seq: -1, kind: message.kind, clientKey: message.id, media: message.media }} side={PICTURE} radius={12} />;
  return (
    <Animated.View entering={FadeIn.duration(300)} testID={`whatsapp-grupo-${message.id}`} className="max-w-[84%] gap-1 self-start rounded-[20px] rounded-bl-md bg-surface px-3 pb-1.5 pt-2">
      <Text numberOfLines={1} className="text-[12.5px] font-bold text-en-linea">
        {message.author ?? WHATSAPP_SOMEONE}
        {props.showGroup ? <Text className="font-normal text-on-surface-variant">{` · ${message.group}`}</Text> : null}
      </Text>
      {pictured ? (openable ? <Pressable testID={`whatsapp-abrir-${message.id}`} accessibilityRole="imagebutton" accessibilityLabel={OPEN_LABEL[message.kind] ?? 'Abrir el archivo'} onPress={() => props.onOpen(message.id)}>{thumb}</Pressable> : thumb) : null}
      {convertible ? <PdfChipButton testID={`whatsapp-pdf-${message.id}`} working={false} mine={false} onPress={() => (props.onOpenPdf ?? props.onOpen)(message.id)} /> : null}
      {message.kind === 'location' ? (
        <View className="flex-row items-center gap-1">
          <MapPin size={15} color={colors['on-surface']} />
          <Text className="text-[14px] text-on-surface">Ubicación</Text>
        </View>
      ) : null}
      {message.kind === 'audio' ? <Text className="text-[14px] text-on-surface-variant">Nota de voz</Text> : null}
      {message.text ? <Text selectable className="text-[15px] text-on-surface">{message.text}</Text> : null}
      <Text className="self-end text-[11.5px] text-on-surface-variant">{whatsappTimeOf(message.at)}</Text>
    </Animated.View>
  );
}
