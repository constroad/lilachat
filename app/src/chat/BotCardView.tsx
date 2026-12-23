import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, ChevronRight, Copy, FileText } from 'lucide-react-native';
import { cardActionLayout, cardContextOf, formatClock, isOrderCard, reportCardTargetOf, viewableLinkOf, visitBlocksOf, visitCardActionOf, type BotCard, type CardAccent, type CardAction, type CardActionStyle, type CardContext, type CardTone, type ViewableFile } from '@lilachat/shared';
import { BASE_URL } from '../api/client';
import { useFileViewer } from '../spaces/clients/useFileViewer';
import { InVisitCardContext } from '../spaces/visits/visitCardContext';
import { VisitAddress, VisitKicker, VisitText } from '../spaces/visits/VisitCardBlocks';
import { VisitCardButtons } from '../spaces/visits/VisitCardButtons';
import { useColores } from '../ui/tema';
import { AccionesDeTarjetaContext, useAccionesDeTarjeta } from './accionesDeTarjeta';
import { BotBlocksView } from './botBlocks/BotBlocksView';
import { BotCardDetail } from './botBlocks/BotCardDetail';
import { TONE_COLOR } from './botBlocks/tones';
import { cardWidthOf } from './cardWidth';
import type { ThreadLane } from './threadLane';
import { useAvailableWidth } from '../ui/availableWidth';
import { LiveCardKey, LiveEntryKey } from './botBlocks/liveCard';
import { liveCardKey, liveEntryKey } from '@lilachat/shared';

/** A card of text only (One UI, prototype `botCard`: 286 wide): narrower than one with blocks, and never thinner than this. */
const CARD_TEXT_WIDTH = 286;
const CARD_MIN_FILL = 240;
const ACCENT_HEIGHT = 4;

/** The status pill's tone (design `e-21`): background faint, border at 30 %, text strong. */
export const TONE: Record<CardTone, { pill: string; text: string }> = {
  ok: { pill: 'border-en-linea/30 bg-en-linea/10', text: 'text-en-linea' },
  warn: { pill: 'border-warning/30 bg-warning/10', text: 'text-warning' },
  error: { pill: 'border-error/30 bg-error/10', text: 'text-error' },
  info: { pill: 'border-primary/30 bg-primary/10', text: 'text-primary' },
  neutral: { pill: 'border-outline/30 bg-background', text: 'text-on-surface-variant' },
};
/** The card's status (One UI `.st`): no border, the tone's fill at 13 % and its text strong. */
const STATUS_PILL: Record<CardTone, { box: string; text: string }> = {
  ok: { box: 'bg-en-linea/[0.13]', text: 'text-en-linea' },
  warn: { box: 'bg-warning/[0.13]', text: 'text-warning' },
  error: { box: 'bg-error/[0.13]', text: 'text-error' },
  info: { box: 'bg-primary/[0.13]', text: 'text-primary' },
  neutral: { box: 'bg-on-surface-variant/[0.13]', text: 'text-on-surface-variant' },
};
/** The bar on top (Stitch a10): the space's brand or a tone; never a color of the message. */
const ACCENT_COLOR = (accent: CardAccent) => (accent === 'brand' ? ('primary-brand' as const) : TONE_COLOR[accent]);
/** One UI's pill button (`.fc`: 34 tall, radius 17, outline); the primary is filled with ink (`.fc.on`). */
const PILL = 'h-[34px] flex-row items-center justify-center rounded-[17px] border px-[13px]';
const ACTION: Record<CardActionStyle, { box: string; text: string }> = {
  primary: { box: 'border-on-surface bg-on-surface', text: 'text-background' },
  secondary: { box: 'border-outline/25', text: 'text-on-surface' },
  danger: { box: 'border-outline/25', text: 'text-error' },
};

/**
 * Kicker, status, title and subtitle; every text wraps, none is cut (Stitch a10). The status rides
 * the kicker's line (Stitch gst-01): beside the title it took half its width and «S/ 500.00 ·
 * Ferretería» broke into three lines (José 13/11).
 */
function CardHead({ card }: { card: BotCard }) {
  const head = Boolean(card.kicker || card.updatedAt || card.status);
  return (
    <>
      {head ? (
        <View testID="tarjeta-cabecera" className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          {card.kicker ? <Text className="min-w-0 grow text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant">{card.kicker}</Text> : <View className="grow" />}
          {card.updatedAt ? <Text testID="tarjeta-actualizada" className="text-[11px] text-on-surface-variant">Actualizado {formatClock(card.updatedAt)}</Text> : null}
          {card.status ? (
            <View testID="tarjeta-estado" className={`max-w-[60%] rounded-full px-2 py-0.5 ${STATUS_PILL[card.status.tone].box}`}>
              <Text className={`text-[11px] font-extrabold uppercase ${STATUS_PILL[card.status.tone].text}`}>{card.status.label}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <Text className={`${head ? '-mt-1' : ''} text-[16px] font-extrabold leading-[21px] text-on-surface`}>{card.title}</Text>
      {card.subtitle ? <Text testID="tarjeta-subtitulo" className="-mt-2 text-[13px] leading-[18px] text-on-surface-variant">{card.subtitle}</Text> : null}
    </>
  );
}

/** lv01's head: the kicker split in two, the stage in a square neutral pill, the title at 18 and the address with its pin. */
function VisitCardHead({ card }: { card: BotCard }) {
  return (
    <>
      <View testID="tarjeta-cabecera" className="flex-row items-center gap-2">
        <VisitKicker kicker={card.kicker} />
        {card.status ? (
          <View testID="tarjeta-estado" className={`rounded-md border px-2 py-0.5 ${TONE.neutral.pill}`}>
            <Text className={`text-[10px] font-bold uppercase ${TONE.neutral.text}`}>{card.status.label}</Text>
          </View>
        ) : null}
      </View>
      <Text className="text-[18px] font-bold leading-6 text-on-surface">{card.title}</Text>
      {card.subtitle ? <VisitAddress text={card.subtitle} /> : null}
    </>
  );
}

/** lv01 has no clock on the kicker line: a visit card says when it changed beside who changed it. */
const withUpdateInFooter = (card: BotCard): BotCard => (card.footer && card.updatedAt ? { ...card, footer: `${card.footer} · ${formatClock(card.updatedAt)}` } : card);

/** «Copiar enlace» beside a card's link (José 20/11): the same clipboard the chat uses elsewhere. */
function CopyLinkButton({ url }: { url: string }) {
  const colors = useColores();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Pressable testID="tarjeta-copiar-enlace" accessibilityLabel={copied ? 'Enlace copiado' : 'Copiar enlace'} onPress={() => void copy()} hitSlop={6} className="h-[34px] w-[34px] items-center justify-center rounded-full border border-outline/25">
      {copied ? <Check size={15} color={colors['on-surface-variant']} /> : <Copy size={15} color={colors['on-surface-variant']} />}
    </Pressable>
  );
}

/** A card's address: a file (a quote's PDF) opens in Lilachat's viewer in one tap (José 13/11 and 15/12); a page, outside. */
type OpenAddress = (address: { label: string; url: string; mime?: string }) => void;

/**
 * The link and the footer (One UI `botCard`): a solid link is the ink pill (`.fc.on`), a plain one the
 * accent's «Ver … ›»; the footer is the muted line under the content, beside the link when both come.
 */
function CardLink({ card, onOpen }: { card: BotCard; onOpen: OpenAddress }) {
  const colors = useColores();
  const { link, footer } = card;
  if (!link) return footer ? <Text testID="tarjeta-pie" className="mt-0.5 text-[12px] text-on-surface-variant">{footer}</Text> : null;
  const solid = link.style === 'button';
  const button = (
    <View className="flex-row items-center" style={{ gap: 6 }}>
      <Pressable testID="tarjeta-enlace" accessibilityRole="link" onPress={() => onOpen(link)} hitSlop={solid ? 0 : 6} className={solid ? `${PILL} gap-1 ${ACTION.primary.box}` : 'min-h-[34px] flex-row items-center gap-0.5'}>
        <Text className={`text-[13px] font-bold ${solid ? ACTION.primary.text : 'text-primary'}`}>{link.label}</Text>
        <ChevronRight size={15} color={solid ? colors.background : colors.primary} />
      </Pressable>
      <CopyLinkButton url={link.url} />
    </View>
  );
  if (!solid && !footer) return <View className="flex-row items-center justify-between" style={{ gap: 8 }}>{button}</View>;
  return (
    <View testID="tarjeta-pie" className="mt-0.5 flex-row flex-wrap items-center justify-between" style={{ gap: 8 }}>
      {footer ? <Text className="text-[12px] text-on-surface-variant" style={FOOTER_ROOM}>{footer}</Text> : <View />}
      {button}
    </View>
  );
}

/** Beside a wide button the footer keeps almost half the line; what does not fit sends the button under it. */
const FOOTER_ROOM = { flexGrow: 1, flexShrink: 1, flexBasis: '45%' } as const;

type SentAction = { id: string; state: 'sending' | 'sent' } | null;
const sentLabel = (action: CardAction, sent: SentAction) => (sent?.id === action.id ? (sent.state === 'sending' ? 'Enviando…' : 'Enviado ✓') : action.label);

/**
 * The buttons as One UI pills (`.fc`): side by side and wrapping, or (Stitch gst-01) stacked across the
 * card — «Completar gasto» over «Descartar». The primary is filled with ink; a danger one reads in error.
 */
function CardButtons(props: { buttons: CardAction[]; sent: SentAction; onPress: (action: CardAction) => void }) {
  const { buttons, sent } = props;
  const stacked = cardActionLayout(buttons) === 'stacked';
  return (
    <View testID={stacked ? 'tarjeta-acciones-apiladas' : undefined} className={`px-3.5 pb-3 ${stacked ? 'gap-1.5' : 'flex-row flex-wrap gap-1.5'}`}>
      {buttons.map((action) => (
        <Pressable key={action.id} testID={`accion-tarjeta-${action.id}`} disabled={sent !== null} onPress={() => props.onPress(action)} className={`${PILL} ${ACTION[action.style].box} ${stacked ? 'self-stretch' : ''} ${sent !== null ? 'opacity-60' : ''}`}>
          <Text numberOfLines={1} className={`text-[13px] font-bold ${ACTION[action.style].text}`}>{sentLabel(action, sent)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * A card with `url` opens it from its body (Stitch a10); its buttons and command rows answer
 * first, since RN gives the tap to the innermost. Without `url` it is a plain view, not a disabled button.
 */
function CardBody(props: { card: BotCard; onOpen: OpenAddress; children: ReactNode }) {
  const { url, title } = props.card;
  if (!url) return <View className="gap-2 px-3.5 py-3">{props.children}</View>;
  return <Pressable testID="tarjeta-cuerpo" accessibilityRole="link" onPress={() => props.onOpen({ label: title, url })} className="gap-2 px-3.5 py-3">{props.children}</Pressable>;
}

/** Between the head and the link: the fields, the blocks, «Ver detalle» and an order's «Ver despachos y fotos». */
function CardMiddle(props: { card: BotCard; visit: boolean; seq: number; onShowDetail: () => void }) {
  const { card, visit } = props;
  const colors = useColores();
  const { openOrderCard } = useAccionesDeTarjeta();
  return (
    <>
        {card.fields.length ? (
          <View className="mt-0.5 flex-row flex-wrap gap-y-2">
            {card.fields.map((field) => (
              <View key={`${field.label}-${field.value}`} className="w-1/2 pr-2.5">
                <Text className="text-[11px] text-on-surface-variant">{field.label}</Text>
                <Text className="text-[14px] font-bold text-on-surface">{field.value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {card.blocks ? <InVisitCardContext.Provider value={visit}><BotBlocksView blocks={visit ? visitBlocksOf(card.blocks).body : card.blocks} /></InVisitCardContext.Provider> : null}
        {card.detail ? (
          <Pressable testID="tarjeta-ver-detalle" onPress={props.onShowDetail} hitSlop={6} className="min-h-[32px] flex-row items-center gap-0.5 self-start">
            <Text className="text-[13px] font-bold text-on-surface-variant">Ver detalle</Text>
            <ChevronRight size={14} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
        {openOrderCard && props.seq && isOrderCard(card) ? (
          <Pressable testID="tarjeta-ver-pedido" onPress={() => openOrderCard(props.seq)} className={`${PILL} gap-1 self-start ${ACTION.secondary.box}`}>
            <Text className="text-[13px] font-bold text-on-surface">Ver despachos y fotos</Text>
            <ChevronRight size={14} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
    </>
  );
}

/** The card's buttons: a visit's grid or the row, and «Abrir informe» of a report card. */
function CardFoot(props: { buttons: CardAction[]; visit: boolean; sent: SentAction; onPress: (action: CardAction) => void; openReport: (() => void) | null }) {
  const { buttons, visit, sent, onPress } = props;
  return (
    <>
      {buttons.length && visit ? <VisitCardButtons actions={buttons} sent={sent} onPress={onPress} /> : null}
      {buttons.length && !visit ? <CardButtons buttons={buttons} sent={sent} onPress={onPress} /> : null}
      {props.openReport ? <OpenReportButton onPress={props.openReport} /> : null}
    </>
  );
}

/** What one tap on a card's row answers (`button.click`): the card only says it was sent. */
function useCardActionTap(chatId: string, jwt: string, seq: number) {
  const [sent, setSent] = useState<SentAction>(null);
  const [error, setError] = useState('');
  const tap = async (actionId: string) => {
    setSent({ id: actionId, state: 'sending' });
    setError('');
    const response = await fetch(`${BASE_URL}/api/chats/${chatId}/card-actions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ seq, action_id: actionId }) }).catch(() => null);
    if (response?.ok) return setSent({ id: actionId, state: 'sent' });
    const data = response ? ((await response.json().catch(() => ({}))) as { message?: string }) : {};
    setSent(null);
    setError(data.message ?? 'No se pudo enviar. Revisa tu conexión.');
  };
  return { sent, error, tap };
}

/** «Abrir informe» under an «INFORME» card: the report itself, over the service's Informes (José 25/11). */
function OpenReportButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <View className="px-3.5 pb-3">
      <Pressable testID="tarjeta-abrir-informe" accessibilityRole="button" onPress={onPress} className={`${PILL} gap-1.5 self-start ${ACTION.primary.box}`}>
        <FileText size={15} color={colors.background} />
        <Text className={`text-[13px] font-bold ${ACTION.primary.text}`}>Abrir informe</Text>
      </Pressable>
    </View>
  );
}

/**
 * A bot's card in the chat (`specs/BOTS-API.spec.md` §b; design `e-21`), like
 * the web's: kicker, title, status, fields, link and up to three actions. A
 * tap reaches the bot as `button.click`; the bot closes the card, so after the
 * tap the buttons only say it was sent.
 */
/** `visitId`: a technical visit's card (lv01, agentes 14/11): its `visita_*` buttons open Lilachat's visit screen. */
/** The card's frame: a visit's lv01 box or the One UI surface of radius 20; bare in the chat, no margin around it. */
const cardFrameClass = (bare: boolean, visit: boolean) => `${bare ? '' : 'm-1 '}overflow-hidden bg-surface ${visit ? 'rounded-[10px] border border-outline/15' : 'rounded-[20px]'}`;

export function BotCardView(props: { card: BotCard; chatId: string; seq: number; jwt: string; visitId?: string; /** The message's Portal refs: an «INFORME» card opens its report (José 25/11). */ clientRef?: { kind?: string; serviceId?: string; recordId?: string }; /** Bare in the chat, out of any bubble (prototype `botCard()`, José 15/12): no margin around it. */ bare?: boolean; /** A thread's reply shows as it is: only the conversation's cards move when they change (José 17/12). */ still?: boolean; /** An answer only for me: its card fills once when it appears (José 18/12). */ answerId?: string }) {
  const { card } = props;
  const colors = useColores();
  // The kit (§118.4): the detail opens in a sheet with the data that came with the message.
  const [detailOpen, setDetailOpen] = useState(false);
  const actions = useAccionesDeTarjeta();
  const { runLine, openVisit, openService, openThread } = actions;
  // A row with a lane opens THIS card's thread in that lane (José 23/12); a thread's reply or an answer only for me has none.
  const openLane = openThread && !props.still && props.seq > 0 ? (lane: ThreadLane) => openThread(props.seq, lane) : undefined;
  const runRow = runLine ? (line: string, _seq?: number, _context?: CardContext, label?: string) => runLine(line, props.seq, cardContextOf(card) ?? undefined, label) : undefined;
  const { sent, error, tap } = useCardActionTap(props.chatId, props.jwt, props.seq);
  // A button with a `command` runs its line and the card stays open: its form can be closed.
  const press = (action: CardAction) => {
    if (action.open?.route === 'service') return openService?.(action.open.serviceId);
    const visitAction = props.visitId && openVisit ? visitCardActionOf(action.id) : null;
    if (visitAction) return openVisit!(props.visitId!, visitAction);
    return action.command ? runRow?.(action.command, undefined, undefined, action.label) : void tap(action.id);
  };
  const reportTarget = reportCardTargetOf(card, props.clientRef, Boolean(actions.seesMoney));
  const buttons = card.actions?.filter((action) => (!action.command || runRow) && (!action.open || openService)) ?? [];
  const width = cardWidthOf(useAvailableWidth());
  const visit = Boolean(props.visitId);
  // One viewer per card: the link and the body's address open a file in it at the first tap.
  const files = useFileViewer();
  const openAddress: OpenAddress = (address) => {
    const file: ViewableFile | null = viewableLinkOf(address);
    if (file) return files.open(file);
    void Linking.openURL(address.url);
  };
  return (
    <LiveCardKey.Provider value={liveCardKey(props.chatId, props.seq, props.still)}>
    <LiveEntryKey.Provider value={liveEntryKey(props.chatId, props.seq, props.answerId)}>
    <AccionesDeTarjetaContext.Provider value={{ ...actions, runLine: runRow, openLane }}>
    <View testID="tarjeta-bot" className={cardFrameClass(Boolean(props.bare), visit)} style={{ minWidth: Math.min(CARD_MIN_FILL, width), maxWidth: card.blocks ? width : Math.min(CARD_TEXT_WIDTH, width), width: card.blocks ? width : undefined }}>
      {card.accent ? <View testID="tarjeta-acento" style={{ height: ACCENT_HEIGHT, backgroundColor: colors[ACCENT_COLOR(card.accent)] }} /> : null}
      <CardBody card={card} onOpen={openAddress}>
        {visit ? <VisitCardHead card={card} /> : <CardHead card={card} />}
        <CardMiddle card={card} visit={visit} seq={props.seq} onShowDetail={() => setDetailOpen(true)} />
        <CardLink card={visit ? withUpdateInFooter(card) : card} onOpen={openAddress} />
      </CardBody>
      <CardFoot buttons={buttons} visit={visit} sent={sent} onPress={press} openReport={reportTarget && openService ? () => openService(reportTarget.serviceId, reportTarget.reportId) : null} />
      {visit && card.blocks ? visitBlocksOf(card.blocks).missing.map((block, index) => <View key={`falta-${index}`} className="px-3.5 pb-3"><VisitText block={block} /></View>) : null}
      {error ? <Text className="border-t border-outline/10 px-3.5 py-2 text-[12px] text-error">{error}</Text> : null}
      <BotCardDetail card={card} visible={detailOpen} onClose={() => setDetailOpen(false)} />
      {card.link || card.url ? files.viewer : null}
    </View>
    </AccionesDeTarjetaContext.Provider>
    </LiveEntryKey.Provider>
    </LiveCardKey.Provider>
  );
}
