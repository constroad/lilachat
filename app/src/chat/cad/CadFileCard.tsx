import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ChevronDown, Eye, FileText } from 'lucide-react-native';
import { CAD_CARD_TEXT, cadCardMeta, cadMoreTriggersOf, cadSheetMetaOf } from '@lilachat/shared';
import { useAvailableWidth } from '../../ui/availableWidth';
import { useTema } from '../../ui/tema';
import { CadActionsSheet, CadDocGlyph, CadPreview, type CadCardAction } from './CadCardParts';
import { cadCardInksOf, type CadCardInks } from './cadCardInks';
import { useCadThumb } from './useCadThumb';

/**
 * A DWG or DXF in a chat or in the WhatsApp tab of the APK, design A (José 30/12, prototype `cad-card-v2`, «como
 * WhatsApp»): the plan's 16:10 preview, the file's row (glyph, name, size and AutoCAD, the time and the chevron
 * «Más opciones») and two text actions split by hairlines, «Ver plano» and the PDF. At most 360 dp.
 */
export type { CadCardAction };
export type CadCardPdf = { label: string; busy: boolean; onPress: () => void };

const MAX_WIDTH = 360;
const SHARE_OF_SCREEN = 0.8;
/** In the WhatsApp tab the bubble is 84 % of the row with 12 of padding: the card takes less. */
export const TAB_SHARE_OF_SCREEN = 0.72;
/** The card's inset in the bubble: the actions' hairlines reach the bubble's edges. */
const INSET = 3;
const LONG_PRESS_MS = 350;

type FileRowProps = { testId: string; name: string; meta: string; time?: ReactNode; inks: CadCardInks; extension: string; onMore: (() => void) | null };

function FileRow(props: FileRowProps) {
  const { colores } = useTema();
  const { inks } = props;
  return (
    <View className="min-h-[56px] flex-row items-center gap-2.5 pb-1.5 pl-2 pr-0.5 pt-2">
      <CadDocGlyph extension={props.extension} inks={inks} testID={`plano-tarjeta-extension-${props.testId}`} />
      <View className="min-w-0 flex-1">
        <Text testID={`archivo-nombre-${props.testId}`} numberOfLines={1} className={`text-[14px] font-semibold leading-[19px] ${inks.text}`}>{props.name}</Text>
        <View className="mt-px flex-row items-center gap-2">
          <Text testID={`plano-tarjeta-meta-${props.testId}`} numberOfLines={1} className={`min-w-0 flex-1 text-[12px] leading-[17px] ${inks.muted}`}>{props.meta}</Text>
          {props.time ?? null}
        </View>
      </View>
      {props.onMore ? (
        <Pressable testID={`plano-tarjeta-mas-${props.testId}`} accessibilityRole="button" accessibilityLabel={CAD_CARD_TEXT.more} onPress={props.onMore} hitSlop={4} className={`h-11 w-9 items-center justify-center rounded-xl ${inks.pressed}`}>
          <ChevronDown size={18} color={colores[inks.mutedColor]} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Actions({ testId, inks, pdf, onView }: { testId: string; inks: CadCardInks; pdf: CadCardPdf | null; onView: () => void }) {
  const { colores } = useTema();
  const button = `h-[46px] flex-1 flex-row items-center justify-center gap-[7px] ${inks.pressed}`;
  return (
    <View className={`flex-row border-t ${inks.hairline}`} style={{ marginHorizontal: -INSET, marginBottom: -INSET, marginTop: 2 }}>
      <Pressable testID={`plano-tarjeta-ver-${testId}`} accessibilityRole="button" onPress={onView} className={button}>
        <Eye size={17} color={colores[inks.actionColor]} />
        <Text className={`text-[14px] font-semibold ${inks.action}`}>{CAD_CARD_TEXT.view}</Text>
      </Pressable>
      {pdf ? (
        <Pressable testID={`plano-tarjeta-pdf-${testId}`} accessibilityRole="button" accessibilityState={{ busy: pdf.busy }} disabled={pdf.busy} onPress={pdf.onPress} className={`${button} border-l ${inks.hairline}`}>
          {pdf.busy ? <ActivityIndicator size="small" color={colores[inks.color]} /> : <FileText size={17} color={colores[inks.color]} />}
          <Text className={`text-[14px] font-semibold ${inks.text}`}>{pdf.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function CadFileCard(props: { testId: string; name: string; extension: string; sizeBytes?: number; thumbUrl: string | null; jwt: string; pdf: CadCardPdf | null; actions: CadCardAction[]; onView: () => void; /** In a chat: selects the message. Without it a long press opens «Más opciones». */ onLongPress?: () => void; mine?: boolean; /** The message's time and ticks, in the file's row. */ time?: ReactNode; shareOfScreen?: number }) {
  const inks = cadCardInksOf(Boolean(props.mine));
  const screen = useAvailableWidth();
  const state = useCadThumb(props.thumbUrl, props.jwt);
  const [menuOpen, setMenuOpen] = useState(false);
  const width = Math.min(Math.round(screen * (props.shareOfScreen ?? SHARE_OF_SCREEN)), MAX_WIDTH);
  const version = state.state === 'ready' ? state.thumb.version : state.state === 'none' ? state.version : null;
  const openMenu = props.actions.length ? () => setMenuOpen(true) : null;
  const triggers = cadMoreTriggersOf({ platform: 'apk', selectable: Boolean(props.onLongPress) });
  const longPress = triggers.longPress ? (openMenu ?? undefined) : props.onLongPress;
  return (
    <Pressable testID={`plano-tarjeta-${props.testId}`} onPress={props.onView} onLongPress={longPress} delayLongPress={LONG_PRESS_MS} style={{ width, margin: INSET }}>
      <Pressable testID={`plano-tarjeta-abrir-${props.testId}`} accessibilityRole="imagebutton" accessibilityLabel={`${CAD_CARD_TEXT.view} ${props.name}`} onPress={props.onView} onLongPress={longPress} delayLongPress={LONG_PRESS_MS} className="active:opacity-90">
        <CadPreview state={state} width={width} />
      </Pressable>
      <FileRow testId={props.testId} name={props.name} meta={cadCardMeta(props.sizeBytes, version)} time={props.time} inks={inks} extension={props.extension} onMore={openMenu} />
      <Actions testId={props.testId} inks={inks} pdf={props.pdf} onView={props.onView} />
      <CadActionsSheet open={menuOpen} head={{ name: props.name, meta: cadSheetMetaOf(props.sizeBytes, version), extension: props.extension, inks: cadCardInksOf(false) }} actions={props.actions} onClose={() => setMenuOpen(false)} />
    </Pressable>
  );
}
