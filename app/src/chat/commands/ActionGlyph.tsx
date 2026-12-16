import { View } from 'react-native';
import { Archive, Banknote, CloudSun, Cylinder, FileText, Fingerprint, Fuel, Gauge, Link2, MapPin, Receipt, Ruler, ShoppingCart, Slash, Sparkles, Truck, UserRound, Zap, type LucideIcon } from 'lucide-react-native';
import { actionIconOf, type ActionIcon, type ShortcutRow } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

const GLYPH: Record<ActionIcon, LucideIcon> = {
  truck: Truck, fingerprint: Fingerprint, tank: Cylinder, material: Archive, ruler: Ruler, fuel: Fuel, money: Banknote, receipt: Receipt, gauge: Gauge, place: MapPin,
  link: Link2, person: UserRound, order: ShoppingCart, document: FileText, weather: CloudSun, sparkle: Sparkles, bolt: Zap, command: Slash,
};
const SIZE = { tile: { box: 'h-11 w-11', icon: 24 }, row: { box: 'h-10 w-10', icon: 20 } } as const;

/** What an action is about, drawn in the accent over its tint (prototype `.qk span`, `.srow .c`). */
export function ActionGlyph(props: { row: Pick<ShortcutRow, 'kind' | 'key'>; size: keyof typeof SIZE }) {
  const colors = useColores();
  const Icon = GLYPH[actionIconOf(props.row)];
  return (
    <View className={`items-center justify-center rounded-full bg-primary/10 ${SIZE[props.size].box}`}>
      <Icon size={SIZE[props.size].icon} color={colors.primary} />
    </View>
  );
}
