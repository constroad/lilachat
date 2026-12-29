import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { DraftingCompass, Eye, FileText, Info, MoreHorizontal } from 'lucide-react-native';
import { CAD_CARD_TEXT, cadCardMeta, type CadThumbState } from '@lilachat/shared';
import { useAvailableWidth } from '../../ui/availableWidth';
import { Sheet } from '../../ui/Sheet';
import { useTema } from '../../ui/tema';
import { useCadThumb } from './useCadThumb';

/**
 * A DWG or DXF in a chat or in the WhatsApp tab of the APK (José 29/12, prototype `cad-card`: «se ve feo… con imagen
 * rota»): a 16:10 picture of the real plan, the file's line with its AutoCAD, «Ver plano», the PDF button and «⋯»
 * (a sheet). At most 360 dp; on a phone «Ver plano» takes the whole row.
 */
export type CadCardAction = { id: string; label: string; icon: ReactNode; onPress: () => void };
export type CadCardPdf = { label: string; busy: boolean; note?: string; onPress: () => void };

const MAX_WIDTH = 360;
const SHARE_OF_SCREEN = 0.8;
const PHONE_WIDTH = 480;
const ASPECT = 16 / 10;

function Preview({ state, extension, width }: { state: CadThumbState; extension: string; width: number }) {
  const { oscuro, colores } = useTema();
  const badge = (
    <View className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5">
      <Text className="text-[11px] font-bold text-white">{extension.toUpperCase()}</Text>
    </View>
  );
  const size = { width, height: Math.round(width / ASPECT) };
  if (state.state === 'ready') {
    const picture = (oscuro ? state.thumb.dark : state.thumb.light) ?? state.thumb.dark ?? state.thumb.light ?? '';
    return (
      <View style={size} className="overflow-hidden rounded-xl border border-outline/15">
        <Image testID="plano-tarjeta-vista" source={{ uri: picture }} style={size} contentFit="cover" transition={160} />
        {badge}
        <View className="absolute bottom-2 right-2 flex-row items-center gap-1.5 rounded-full bg-primary px-2.5 py-1.5">
          <Eye size={15} color={colores['on-primary']} />
          <Text className="text-[13px] font-semibold text-on-primary">{CAD_CARD_TEXT.view}</Text>
        </View>
      </View>
    );
  }
  const preparing = state.state === 'loading';
  return (
    <View testID={preparing ? 'plano-tarjeta-preparando' : 'plano-tarjeta-sin-vista'} style={size} className="items-center justify-center gap-2 overflow-hidden rounded-xl border border-outline/15 bg-surface-variant">
      {preparing ? <ActivityIndicator color={colores['on-surface-variant']} /> : <DraftingCompass size={36} strokeWidth={1.5} color={colores['on-surface-variant']} />}
      <Text className="text-[13px] text-on-surface-variant">{preparing ? CAD_CARD_TEXT.preparing : CAD_CARD_TEXT.none}</Text>
      {preparing ? null : badge}
    </View>
  );
}

function ActionsSheet({ open, actions, onClose }: { open: boolean; actions: CadCardAction[]; onClose: () => void }) {
  return (
    <Sheet fullWindow visible={open} onClose={onClose} testID="plano-tarjeta-opciones" className="px-3" dragArea="handle">
      {actions.map((action) => (
        <Pressable key={action.id} testID={`plano-tarjeta-${action.id}`} accessibilityRole="button" onPress={() => (onClose(), action.onPress())} className="min-h-[52px] flex-row items-center gap-3 rounded-xl px-3 active:bg-on-surface/5">
          {action.icon}
          <Text className="text-[15px] font-semibold text-on-surface">{action.label}</Text>
        </Pressable>
      ))}
    </Sheet>
  );
}

const BUTTON = 'h-10 flex-row items-center justify-center gap-1.5 rounded-full px-3 active:scale-95';

/** The bubble's inks: the card sits in my bubble, in someone else's, or on the tab's surface. */
type Inks = { text: string; muted: string; soft: string; color: 'on-burbuja-propia' | 'on-burbuja-ajena' | 'on-surface'; mutedColor: 'on-burbuja-propia-suave' | 'on-surface-variant' };
const INKS: Record<'mine' | 'other', Inks> = {
  mine: { text: 'text-on-burbuja-propia', muted: 'text-on-burbuja-propia-suave', soft: 'bg-on-burbuja-propia/15', color: 'on-burbuja-propia', mutedColor: 'on-burbuja-propia-suave' },
  other: { text: 'text-on-burbuja-ajena', muted: 'text-on-surface-variant', soft: 'bg-on-burbuja-ajena/[0.08]', color: 'on-burbuja-ajena', mutedColor: 'on-surface-variant' },
};

export function CadFileCard(props: { testId: string; name: string; extension: string; sizeBytes?: number; thumbUrl: string | null; jwt: string; pdf: CadCardPdf | null; actions: CadCardAction[]; onView: () => void; onLongPress?: () => void; mine?: boolean }) {
  const { colores } = useTema();
  const inks = INKS[props.mine ? 'mine' : 'other'];
  const screen = useAvailableWidth();
  const state = useCadThumb(props.thumbUrl, props.jwt);
  const [menuOpen, setMenuOpen] = useState(false);
  const width = Math.min(Math.round(screen * SHARE_OF_SCREEN), MAX_WIDTH);
  const phone = screen < PHONE_WIDTH;
  const version = state.state === 'ready' ? state.thumb.version : state.state === 'none' ? state.version : null;
  return (
    <View testID={`plano-tarjeta-${props.testId}`} style={{ width, margin: 3 }}>
      <Pressable testID={`plano-tarjeta-abrir-${props.testId}`} accessibilityRole="imagebutton" accessibilityLabel={`${CAD_CARD_TEXT.view} ${props.name}`} onPress={props.onView} onLongPress={props.onLongPress} delayLongPress={350}>
        <Preview state={state} extension={props.extension} width={width} />
      </Pressable>
      <View className="flex-row items-center gap-2.5 px-1 pb-1.5 pt-2.5">
        <View className="h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-primary/10">
          <Text className="text-[11px] font-extrabold text-primary">{props.extension.toUpperCase()}</Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text testID={`archivo-nombre-${props.testId}`} numberOfLines={1} className={`text-[14px] font-semibold ${inks.text}`}>{props.name}</Text>
          <Text testID={`plano-tarjeta-meta-${props.testId}`} numberOfLines={1} className={`text-[12px] ${inks.muted}`}>{cadCardMeta(props.sizeBytes, version)}</Text>
        </View>
      </View>
      <View className={`flex-row gap-1.5 ${phone ? 'flex-wrap' : ''}`}>
        <Pressable testID={`plano-tarjeta-ver-${props.testId}`} accessibilityRole="button" onPress={props.onView} className={`${BUTTON} flex-1 bg-primary`} style={phone ? { flexBasis: '100%' } : undefined}>
          <Eye size={17} color={colores['on-primary']} />
          <Text className="text-[14px] font-semibold text-on-primary">{CAD_CARD_TEXT.view}</Text>
        </Pressable>
        {props.pdf ? (
          <Pressable testID={`plano-tarjeta-pdf-${props.testId}`} accessibilityRole="button" disabled={props.pdf.busy} onPress={props.pdf.onPress} className={`${BUTTON} flex-1 ${inks.soft}`}>
            {props.pdf.busy ? <ActivityIndicator size="small" color={colores[inks.color]} /> : <FileText size={16} color={colores[inks.color]} />}
            <Text className={`text-[14px] font-semibold ${inks.text}`}>{props.pdf.busy ? CAD_CARD_TEXT.converting : props.pdf.label}</Text>
          </Pressable>
        ) : null}
        {props.actions.length ? (
          <Pressable testID={`plano-tarjeta-mas-${props.testId}`} accessibilityRole="button" accessibilityLabel={CAD_CARD_TEXT.more} onPress={() => setMenuOpen(true)} className={`${BUTTON} w-10 px-0 ${inks.soft}`}>
            <MoreHorizontal size={18} color={colores[inks.color]} />
          </Pressable>
        ) : null}
      </View>
      {props.pdf?.note ? (
        <View className="mt-2 flex-row items-start gap-1.5 px-1">
          <Info size={14} color={colores[inks.mutedColor]} />
          <Text className={`flex-1 text-[12px] ${inks.muted}`}>{props.pdf.note}</Text>
        </View>
      ) : null}
      <ActionsSheet open={menuOpen} actions={props.actions} onClose={() => setMenuOpen(false)} />
    </View>
  );
}
