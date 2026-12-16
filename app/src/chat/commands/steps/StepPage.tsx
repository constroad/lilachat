import type { ReactNode, RefObject } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { ArrowLeft, X } from 'lucide-react-native';
import { Modal } from '../../../ui/Modal';
import { isLowWindow } from '../../../ui/disposicion';
import { useColores } from '../../../ui/tema';
import { useDisposicion } from '../../../ui/useDisposicion';
import { useMargenes } from '../../../ui/useMargenes';

/** A question never grows wider than this: on a tablet it is a card in the middle. */
const PAGE_MAX_WIDTH = 600;
const TABLET_HEIGHT = 0.92;
const TABLET_MAX_HEIGHT = 900;
const PROGRESS_WIDTH = 120;

type PageProps = {
  testID: string;
  title: string;
  /** 0 to 1; without it the header has no bar (a signing, the closing). */
  progress?: number;
  /** The arrow and Android's back. */
  onBack: () => void;
  onClose: () => void;
  footer?: ReactNode;
  /** No header: the closing screen. */
  bare?: boolean;
  scroll?: RefObject<ScrollView | null>;
  children: ReactNode;
};

/**
 * The page of a form by steps (José 16/12, prototype v13): the whole window on a phone, the arrow that goes one
 * question up, how far one is, and the button always in sight over the keyboard.
 */
export function StepPage(props: PageProps) {
  const { tablet } = useDisposicion();
  const { width, height } = useWindowDimensions();
  const margins = useMargenes();
  // A turned phone with the keyboard up leaves no room for what is fixed: the button scrolls with the rest.
  const low = isLowWindow(height);
  const frame = tablet ? { width: Math.min(width, PAGE_MAX_WIDTH), height: Math.min(height * TABLET_HEIGHT, TABLET_MAX_HEIGHT) } : { flex: 1, alignSelf: 'stretch' as const };
  const foot = props.footer ? <View className="px-4 pt-2" style={{ paddingBottom: (tablet ? 0 : margins.pie) + 12 }}>{props.footer}</View> : null;
  return (
    <Modal visible transparent animationType="slide" fullWindow onRequestClose={props.onBack}>
      <View className={tablet ? 'flex-1 items-center justify-center bg-black/40' : 'flex-1 bg-background'}>
        <View testID={props.testID} className={`overflow-hidden bg-background ${tablet ? 'rounded-[30px]' : ''}`} style={frame}>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
            <View style={{ height: tablet ? 8 : margins.cabecera }} />
            {props.bare ? null : <PageHeader {...props} />}
            <ScrollView ref={props.scroll} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: PAGE_MAX_WIDTH, alignSelf: 'center' }}>
              <View className="flex-1 gap-3 px-4 pb-4">{props.children}</View>
              {low ? foot : null}
            </ScrollView>
            {low ? null : <View style={{ width: '100%', maxWidth: PAGE_MAX_WIDTH, alignSelf: 'center' }}>{foot}</View>}
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
}

function PageHeader(props: Pick<PageProps, 'title' | 'progress' | 'onBack' | 'onClose'>) {
  const colors = useColores();
  return (
    <View className="min-h-[60px] flex-row items-center px-2">
      <Pressable testID="btn-paso-atras" accessibilityRole="button" accessibilityLabel="Volver" onPress={props.onBack} className="h-12 w-12 items-center justify-center rounded-full"><ArrowLeft size={26} color={colors['on-surface']} /></Pressable>
      <View className="min-w-0 flex-1 items-center">
        <Text numberOfLines={1} accessibilityRole="header" className="text-[16px] font-bold text-on-surface">{props.title}</Text>
        {props.progress === undefined ? null : (
          <View testID="avance-formulario" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(props.progress * 100) }} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-outline/20" style={{ width: PROGRESS_WIDTH }}>
            <View className="h-full rounded-full bg-primary" style={{ width: PROGRESS_WIDTH * props.progress }} />
          </View>
        )}
      </View>
      <Pressable testID="btn-cerrar-formulario" accessibilityRole="button" accessibilityLabel="Cerrar" onPress={props.onClose} className="h-12 w-12 items-center justify-center rounded-full"><X size={26} color={colors['on-surface']} /></Pressable>
    </View>
  );
}
