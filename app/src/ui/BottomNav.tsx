import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { AtSign, BarChart3, ListTodo, MessageCircle, Phone, Settings, Users } from 'lucide-react-native';
import { tabsFor, type BarPlace, type Tab } from './bottomTabs';
import { useMargenes } from './useMargenes';
import { useColores } from './tema';
import { Logo } from './Logo';
import { RAIL_WIDTH } from './disposicion';

/**
 * La barra inferior.
 *
 * **Eventos y recordatorios son UNA sola pestaña, «Pendientes»** (José, 20/10;
 * antes «Agenda» con un segmentado): una línea por cuándo tocan, con los
 * recordatorios de los chats. El botón de crear ofrece los dos tipos.
 *
 * La primera versión tenía cuatro —Chats/Estado/Llamadas/Ajustes— copiadas del
 * mock en inglés, que es una generación anterior del diseño: los mocks en
 * español son los que traen las funciones de F5, y su navegación es la real.
 * Dos generaciones del mismo diseño conviven en el proyecto y hay que mirar
 * CUÁL corresponde a lo que se está construyendo.
 */
export type { Tab } from './bottomTabs';

/** Each tab's label and icon; which ones the bar shows comes from `tabsFor` (personal, a company space or one of prospects). */
const TAB_INFO: Record<Tab, { label: string; Icon: typeof MessageCircle }> = {
  chats: { label: 'Chats', Icon: MessageCircle },
  calls: { label: 'Llamadas', Icon: Phone },
  agenda: { label: 'Pendientes', Icon: ListTodo },
  encuestas: { label: 'Encuestas', Icon: BarChart3 },
  ajustes: { label: 'Ajustes', Icon: Settings },
  directory: { label: 'Directorio', Icon: Users },
  mentions: { label: 'Menciones', Icon: AtSign },
};

/** Más que esto se lee «99+»: el número exacto ya no informa. */
const TOPE_DEL_CONTADOR = 99;

export function BottomNav({
  active,
  onChange,
  vertical = false,
  cuentas,
  place = 'personal',
  trailing,
  footer,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
  /** Lo que espera en cada pestaña (eventos por responder, encuestas por votar). */
  cuentas?: Partial<Record<Tab, number>>;
  /** Riel a la izquierda (FL10): girado o en tablet, la altura no alcanza para la barra abajo. */
  vertical?: boolean;
  /** Which bar it is (`bottomTabs.ts`). */
  place?: BarPlace;
  /** The round button beside the floating bar (the list's «new chat», prototype `.round`). */
  trailing?: React.ReactNode;
  /** At the foot of the rail: the avatar that opens Ajustes (One UI, José 15/12). */
  footer?: React.ReactNode;
}) {
  const margenes = useMargenes();
  const short = useWindowDimensions().height < RAIL_FULL_HEIGHT_DP;
  const tabs = tabsFor(place).map((key) => <TabButton key={key} tab={key} selected={key === active} vertical={vertical} count={cuentas?.[key]} onPress={() => onChange(key)} />);
  if (vertical) {
    // One UI batch 3 (prototype `out_o9/v5`, tablet): top to bottom, the logo, the tabs, and at the foot the pencil and me.
    // No spaces here: the space is picked top left of the list.
    return (
      <View testID="riel-de-pestanas" className="items-center border-r border-outline/10 bg-background" style={{ width: RAIL_WIDTH, paddingTop: margenes.cabecera + RAIL_TOP_GAP, paddingBottom: margenes.pie + RAIL_FOOT_GAP }}>
        {/* Turned, a phone has no room for the logo and four tabs; on the shortest ones the tabs scroll, they never run under the foot. */}
        {short ? null : <Logo tamano={RAIL_LOGO_DP} />}
        <ScrollView className={`flex-1 self-stretch ${short ? '' : 'mt-5'}`} contentContainerStyle={{ alignItems: 'center', gap: short ? RAIL_SHORT_GAP : RAIL_TAB_GAP }} showsVerticalScrollIndicator={false} bounces={false}>{tabs}</ScrollView>
        <View className="items-center gap-3">
          {trailing}
          {footer}
        </View>
      </View>
    );
  }
  // One UI (José 15/12): a floating rounded bar over the background, the active tab in a tinted pill.
  // It sits in its own strip and does not cover the screens: none of them has to make room for it.
  return (
    <View className="flex-row items-center gap-2.5 bg-background px-3.5 pt-2" style={{ paddingBottom: margenes.pie + FLOATING_BAR_GAP }}>
      <View testID="barra-de-pestanas" className="h-[62px] flex-1 flex-row items-center justify-around rounded-full border border-outline/10 bg-surface px-1.5 shadow-lg">
        {tabs}
      </View>
      {trailing}
    </View>
  );
}

/** Gap under the floating bar and at the foot of the rail (dp). */
const FLOATING_BAR_GAP = 10;
const RAIL_FOOT_GAP = 8;
const RAIL_TOP_GAP = 6;
const RAIL_LOGO_DP = 40;
const RAIL_TAB_GAP = 14;
const RAIL_SHORT_GAP = 2;
/** Under this window height the rail goes without the logo and with its tabs close together. */
const RAIL_FULL_HEIGHT_DP = 480;

function TabButton(props: { tab: Tab; selected: boolean; vertical: boolean; count?: number; onPress: () => void }) {
  const colores = useColores();
  const { label, Icon } = TAB_INFO[props.tab];
  const { selected, count } = props;
  if (props.vertical) return <RailTabButton {...props} />;
  return (
    <Pressable
      testID={`tab-${props.tab}`}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={props.onPress}
      android_ripple={{ color: colores.outline, borderless: true }}
      // Up to 84, less when four tabs share the bar with the round button of Chats.
      className={`h-[50px] max-w-[84px] flex-1 items-center justify-center gap-0.5 rounded-full ${selected ? 'bg-primary/10' : ''}`}
    >
      <View>
        <Icon size={20} color={selected ? colores.primary : colores['on-surface-variant']} />
        <TabCount tab={props.tab} count={count} />
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className={`text-[11px] font-bold ${selected ? 'text-primary' : 'text-on-surface-variant'}`}>{label}</Text>
    </Pressable>
  );
}

/** A rail tab as the prototype draws it: only the icon in the tinted pill (56 × 34), the word under it. */
function RailTabButton(props: { tab: Tab; selected: boolean; count?: number; onPress: () => void }) {
  const colors = useColores();
  const { label, Icon } = TAB_INFO[props.tab];
  const { selected } = props;
  return (
    <Pressable testID={`tab-${props.tab}`} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={props.onPress} className="min-h-[52px] items-center justify-center gap-0.5">
      {/* Mounted again when it lights: Android drew square corners when the background arrived later. */}
      <View key={selected ? 'lit' : 'unlit'} className={`h-[34px] w-14 items-center justify-center rounded-full ${selected ? 'bg-primary/10' : ''}`}>
        <View>
          <Icon size={20} color={selected ? colors.primary : colors['on-surface-variant']} />
          <TabCount tab={props.tab} count={props.count} />
        </View>
      </View>
      <Text className={`text-[11px] font-bold ${selected ? 'text-primary' : 'text-on-surface-variant'}`}>{label}</Text>
    </Pressable>
  );
}

function TabCount({ tab, count }: { tab: Tab; count?: number }) {
  if (!count) return null;
  return (
    <View testID={`contador-${tab}`} className="absolute -right-3 -top-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-badge px-1">
      <Text className="text-[10px] font-bold text-on-badge" allowFontScaling={false}>
        {count > TOPE_DEL_CONTADOR ? `${TOPE_DEL_CONTADOR}+` : count}
      </Text>
    </View>
  );
}

/**
 * The header the tab screens share. In Chats, the space switcher top left (One
 * UI, José 15/12); as the list scrolls, «Chats» fades in over it. In the
 * others, the tab's name (audit §48: all four said «Lilachat» and nothing told
 * you where you were).
 */
export function AppHeader({ tab, children, chatsTitle, subtitle }: {
  tab: Tab;
  /** One muted line under the tab's name («48 personas en CONSTROAD», prototype `big()`). */
  subtitle?: string;
  children?: React.ReactNode;
  /** The space switcher (E1), top left, with «Chats» fading in over it as the list scrolls (`ChatsBarTitle`). */
  chatsTitle?: React.ReactNode;
}) {
  const margenes = useMargenes();
  return (
    <View className="min-h-[56px] flex-row items-center gap-1 bg-background pb-2 pl-4 pr-2" style={{ paddingTop: margenes.cabecera }}>
      {tab === 'chats' ? (
        chatsTitle
      ) : (
        // The prototype's large title on every tab (`big()` in `out_o9/v5`: 30, 800, tight), like «Chats».
        <View className="min-w-0 flex-1">
          <Text testID="titulo-pestana" accessibilityRole="header" numberOfLines={1} className="text-[30px] font-extrabold leading-[34px] tracking-tight text-on-surface">
            {TAB_INFO[tab].label}
          </Text>
          {subtitle ? <Text testID="subtitulo-pestana" numberOfLines={1} className="mt-1 text-[14px] text-on-surface-variant">{subtitle}</Text> : null}
        </View>
      )}
      {children}
    </View>
  );
}
