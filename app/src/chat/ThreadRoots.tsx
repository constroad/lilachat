import { Pressable, Text, View } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { botFileCaption, botMessageParts, formatClock } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';
import { WhatsappMarkRow } from '../spaces/clients/whatsapp/WhatsappMark';
import { TarjetaDelChat } from './TarjetaDelChat';
import { MessageMedia } from './MessageMedia';
import { TextoConEnlaces } from './TextoConEnlaces';
import { BotCardView } from './BotCardView';
import { BotFilesAlbum } from './BotFilesAlbum';
import type { ChatMessage } from './useChat';

/**
 * The root of an open thread (moved out of `HiloScreen.tsx`, 25/12): its body, with the WhatsApp mark and
 * «Enviar al grupo de WhatsApp» of a client's channel, in the Slack format or as a card.
 */

/** «Enviar al grupo de WhatsApp» under the root's photo or document (José 25/12), for a space admin of a client with a group. */
function SendRootToGroup({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="btn-enviar-al-grupo-raiz" accessibilityRole="button" onPress={onPress} className="mt-1.5 min-h-[40px] flex-row items-center gap-2 self-start rounded-xl bg-en-linea/10 px-3 active:opacity-70">
      <MessageCircle size={16} color={colors['en-linea']} />
      <Text className="text-[13px] font-bold text-en-linea">Enviar al grupo de WhatsApp</Text>
    </Pressable>
  );
}

/** A reminder, poll, event or checklist opens its thread as its card (Wilson, 30/10: it read as plain text). */
const isCardRoot = (root: ChatMessage, jwt: string) => Boolean(root.ref && !root.deletedAt && jwt);

/** What the root says (José 13/11: a voucher's thread read «Archivo»): its card, its photo or file with the caption, or its text. */
function ThreadRootBody(props: { root: ChatMessage; jwt: string; me: string; names: ReadonlyMap<string, string>; textClass: string; onOpenPhoto?: (seq: number) => void; onSendToGroup?: () => void }) {
  const { root } = props;
  if (isCardRoot(root, props.jwt)) return <TarjetaDelChat item={root} mia={false} jwt={props.jwt} yo={props.me} everyName={props.names} />;
  if (root.deletedAt) return <Text className={props.textClass}>Se eliminó este mensaje</Text>;
  // An app's card, so its lane rows switch the lane here (José 23/12: the order's plant and site threads).
  const bot = botMessageParts(root);
  if (bot?.card) return <><BotCardView card={bot.card} chatId={root.chatId} seq={root.seq} jwt={props.jwt} visitId={root.clientRef?.visitId} clientRef={root.clientRef} />{bot.files ? <BotFilesAlbum seq={root.seq} files={bot.files} caption={botFileCaption(bot.card)} /> : null}</>;
  return (
    <>
      {root.media ? <MessageMedia item={root} mine={false} flat onOpen={props.onOpenPhoto} /> : null}
      {root.body ? <Text className={props.textClass}><TextoConEnlaces texto={root.body} /></Text> : null}
      {root.media ? <WhatsappMarkRow items={[root]} mine={false} /> : null}
      {props.onSendToGroup ? <SendRootToGroup onPress={props.onSendToGroup} /> : null}
    </>
  );
}

/**
 * The root of a thread in the Slack format (design `s-02-hilo-abierto`): the
 * message in a flat row with its role, and «N RESPUESTAS» with a line below.
 */
export function FlatThreadRoot(props: { root: ChatMessage; name: string; photo?: string; badge: string | null; count: number; myUserId: string; names: ReadonlyMap<string, string>; jwt: string; onOpenPhoto?: (seq: number) => void; onSendToGroup?: () => void }) {
  const { root } = props;
  return (
    <View className="-mx-3 mb-1">
      <View testID="raiz-del-hilo" className="flex-row gap-3 border-b border-outline/15 bg-surface px-3 pb-3 pt-1">
        <Avatar nombre={props.name} foto={props.photo} tamano={40} />
        <View className="min-w-0 flex-1">
          <View className="flex-row flex-wrap items-center gap-x-2">
            <Text className="text-[15px] font-bold text-on-surface">{props.name}</Text>
            {props.badge ? (
              <View className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5">
                <Text className="text-[11px] font-bold uppercase tracking-wide text-primary">{props.badge}</Text>
              </View>
            ) : null}
            <Text className="ml-auto text-[12px] text-on-surface-variant">{formatClock(root.at)}</Text>
          </View>
          <ThreadRootBody root={root} jwt={props.jwt} me={props.myUserId} names={props.names} textClass="mt-1 text-[15px] leading-[22px] text-on-surface" onOpenPhoto={props.onOpenPhoto} onSendToGroup={props.onSendToGroup} />
        </View>
      </View>
      <View className="flex-row items-center gap-3 px-3 pt-3">
        <Text className="text-[12px] font-bold uppercase tracking-wider text-on-surface-variant">{props.count === 1 ? '1 respuesta' : `${props.count} respuestas`}</Text>
        <View className="h-px flex-1 bg-outline/15" />
      </View>
    </View>
  );
}

export function ThreadHeader(props: { root: ChatMessage; name: string; photo?: string; count: number; jwt: string; me: string; names: ReadonlyMap<string, string>; onOpenPhoto?: (seq: number) => void; onSendToGroup?: () => void }) {
  return (
    <View className="mb-1 gap-2">
      <View testID="raiz-del-hilo" className="flex-row gap-3 rounded-xl border border-outline/10 bg-surface p-3">
        <Avatar nombre={props.name} foto={props.photo} tamano={36} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between">
            <Text className="text-[14px] font-semibold text-on-surface">{props.name}</Text>
            <Text className="text-[11px] text-on-surface-variant">{formatClock(props.root.at)}</Text>
          </View>
          <ThreadRootBody root={props.root} jwt={props.jwt} me={props.me} names={props.names} textClass="mt-0.5 text-[15px] text-on-surface" onOpenPhoto={props.onOpenPhoto} onSendToGroup={props.onSendToGroup} />
        </View>
      </View>
      <View className="flex-row items-center gap-3">
        <View className="h-px flex-1 bg-outline/15" />
        <Text className="text-[12px] text-on-surface-variant">{props.count === 1 ? '1 respuesta' : `${props.count} respuestas`}</Text>
        <View className="h-px flex-1 bg-outline/15" />
      </View>
    </View>
  );
}
