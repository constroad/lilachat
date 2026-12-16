import { Archive, Banknote, CloudSun, Cylinder, FileText, Fingerprint, Fuel, Gauge, Link2, MapPin, Receipt, Ruler, ShoppingCart, Slash, Sparkles, Truck, UserRound, Zap, type LucideIcon } from 'lucide-react';
import { actionIconOf, type ActionIcon, type ShortcutRow } from '@lilachat/shared';

const GLYPH: Record<ActionIcon, LucideIcon> = {
  truck: Truck, fingerprint: Fingerprint, tank: Cylinder, material: Archive, ruler: Ruler, fuel: Fuel, money: Banknote, receipt: Receipt, gauge: Gauge, place: MapPin,
  link: Link2, person: UserRound, order: ShoppingCart, document: FileText, weather: CloudSun, sparkle: Sparkles, bolt: Zap, command: Slash,
};
const SIZE = { tile: { box: 'h-11 w-11', icon: 24 }, row: { box: 'h-[38px] w-[38px]', icon: 20 } } as const;

/** What an action is about, drawn in the accent over its tint (prototype `.qk span`, `.srow .c`). */
export function ActionGlyph(props: { row: Pick<ShortcutRow, 'kind' | 'key'>; size: keyof typeof SIZE }) {
  const Icon = GLYPH[actionIconOf(props.row)];
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-primary/10 text-primary ${SIZE[props.size].box}`}><Icon size={SIZE[props.size].icon} /></span>;
}
