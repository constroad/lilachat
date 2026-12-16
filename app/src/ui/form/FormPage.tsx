import type { ReactNode, RefObject } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View, type RefreshControlProps } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ArrowLeft, type LucideIcon } from 'lucide-react-native';
import { ANCHO_MAXIMO_DE_CONTENIDO, isLowWindow } from '../disposicion';
import { useColores } from '../tema';
import { useMargenes } from '../useMargenes';
import { FocusedFieldProvider, useFocusedField } from './useFocusedField';

const SIDE = 16;
/** Between two cards of the page (prototype `.pd`). */
const GAP = 12;

type FormPageProps = {
  testID: string;
  /** Without it there is no arrow: a first screen. */
  onBack?: () => void;
  backTestID?: string;
  /** At the right of the header: «+», the pencil. `HeaderAction` draws them. */
  actions?: ReactNode;
  title?: string;
  subtitle?: ReactNode;
  /** Under the scroll, over the keyboard: the page's one main button. */
  footer?: ReactNode;
  /** Narrower than a list (the way in): six cells do not spread over a tablet. */
  maxWidth?: number;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  scrollRef?: RefObject<ScrollView | null>;
  children: ReactNode;
};

/**
 * A screen of the prototype (José 16/12, `out_o9/v9`): the arrow and its actions, the big title in the
 * scroll, cards 12 apart and the main button at the foot. On a tablet or turned, one readable column.
 * On a turned phone the arrow and the button scroll with the rest (`isLowWindow`).
 * It is not a window: put it inside `Modal` when it opens over another screen.
 */
export function FormPage(props: FormPageProps) {
  const margins = useMargenes();
  const low = isLowWindow(useWindowDimensions().height);
  const { content, scrollProps, scroll, tellFocus } = useFocusedField();
  const column = { width: '100%', maxWidth: props.maxWidth ?? ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' } as const;
  const keepScroll = (view: ScrollView | null) => {
    scroll.current = view;
    if (props.scrollRef) props.scrollRef.current = view;
  };
  const header = <TopBar {...props} inScroll={low} />;
  const foot = margins.pie + 12;
  return (
    // Edge to edge the window does not shrink with the keyboard.
    <KeyboardAvoidingView testID={props.testID} behavior="padding" className="flex-1 bg-background" style={{ flex: 1, paddingTop: margins.cabecera }}>
      <FocusedFieldProvider value={tellFocus}>
        {low ? null : header}
        <ScrollView {...scrollProps} ref={keepScroll} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={props.refreshControl}>
          <View ref={content} collapsable={false} style={[column, { flexGrow: 1, gap: GAP, paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: props.footer ? (low ? foot : GAP) : margins.pie + 24 }]}>
            {low ? header : null}
            {props.title ? <PageHeading title={props.title} subtitle={props.subtitle} /> : null}
            {props.children}
            {low && props.footer ? <View style={{ gap: 6, marginTop: 'auto' }}>{props.footer}</View> : null}
          </View>
        </ScrollView>
        {props.footer && !low ? <View style={[column, { gap: 6, paddingHorizontal: SIDE, paddingTop: 10, paddingBottom: foot }]}>{props.footer}</View> : null}
      </FocusedFieldProvider>
    </KeyboardAvoidingView>
  );
}

/** The arrow and the page's actions; `inScroll`, already inside the page's sides. */
function TopBar(props: Pick<FormPageProps, 'testID' | 'onBack' | 'backTestID' | 'actions'> & { inScroll: boolean }) {
  return (
    <View className={`flex-row items-center ${props.inScroll ? '-mx-2' : 'px-2'} ${props.onBack || props.actions ? 'min-h-[56px]' : ''}`}>
      {props.onBack ? <BackButton testID={props.backTestID ?? `${props.testID}-volver`} onPress={props.onBack} /> : null}
      <View className="flex-1" />
      {props.actions}
    </View>
  );
}

function BackButton({ testID, onPress }: { testID: string; onPress: () => void }) {
  return <HeaderAction testID={testID} label="Volver" Icon={ArrowLeft} onPress={onPress} />;
}

/** A round button of the header, 48 for a finger. */
export function HeaderAction(props: { testID: string; label: string; Icon: LucideIcon; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.label} onPress={props.onPress} android_ripple={{ color: colors.outline, borderless: true, radius: 24 }} className="h-12 w-12 items-center justify-center rounded-full">
      <props.Icon size={24} color={colors['on-surface']} />
    </Pressable>
  );
}

/** The big title and the line under it (prototype `.ttl`). */
export function PageHeading({ title, subtitle, centered }: { title: string; subtitle?: ReactNode; centered?: boolean }) {
  const align = centered ? 'text-center' : '';
  return (
    <View className="px-2 pb-2 pt-1">
      <Text accessibilityRole="header" className={`text-[30px] font-extrabold leading-[35px] tracking-tight text-on-surface ${align}`}>{title}</Text>
      {subtitle ? <Text className={`mt-2 text-[15px] leading-[22px] text-on-surface-variant ${align}`}>{subtitle}</Text> : null}
    </View>
  );
}
