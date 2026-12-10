import { useState } from 'react';
import { Pressable } from 'react-native';
import { HandCoins, MoreVertical } from 'lucide-react-native';
import type { Debt } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { HeaderDropdown } from '../HeaderDropdown';
import { DebtsScreen } from './DebtsScreen';

const OPTIONS = [{ id: 'deudas', label: 'Deudas', Icon: HandCoins }] as const;
/** Under the ⋮, which has my photo on its right (dp). */
const MENU_RIGHT = 60;

/** The ⋮ of the personal chat list: «Deudas». A space's list has its own menu. */
export function ChatListMenu(props: { jwt: string; onOpenDebt: (debt: Debt) => void }) {
  const colors = useColores();
  const [open, setOpen] = useState<'menu' | 'deudas' | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Pressable testID="btn-menu-chats" accessibilityRole="button" accessibilityLabel="Más opciones" onPress={() => setOpen('menu')} android_ripple={{ color: colors.outline, borderless: true, radius: 24 }} className="h-12 w-12 items-center justify-center">
        <MoreVertical size={20} color={colors['on-surface-variant']} />
      </Pressable>
      <HeaderDropdown testID="menu-chats" visible={open === 'menu'} options={OPTIONS} right={MENU_RIGHT} onSelect={setOpen} onClose={close} />
      {open === 'deudas' ? <DebtsScreen jwt={props.jwt} onClose={close} onOpenDebt={(debt) => { close(); props.onOpenDebt(debt); }} /> : null}
    </>
  );
}
