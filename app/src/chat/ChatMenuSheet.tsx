import { ScrollView, useWindowDimensions } from 'react-native';
import { Bell, BellOff, Images, Info, Search, Tags, UserPlus, Wallpaper, type LucideIcon } from 'lucide-react-native';
import { CardRows } from '../ui/CardRows';
import { Sheet } from '../ui/Sheet';
import { SheetRow } from '../ui/SheetMenu';
import type { ChatMenuId, ChatMenuOption } from './chatHeaderMenu';

const MAX_SCREEN_SHARE = 0.85;
const ICONS: Record<ChatMenuId, LucideIcon> = {
  'add-members': UserPlus,
  info: Info,
  media: Images,
  search: Search,
  mute: BellOff,
  unmute: Bell,
  'link-sorting': Tags,
  background: Wallpaper,
};

/** The chat's ⋮ as a sheet of rows (José 16/12, prototype `mas`); it was a menu hanging from the header. */
export function ChatMenuSheet(props: { visible: boolean; options: readonly ChatMenuOption[]; onSelect: (id: ChatMenuId) => void; onClose: () => void }) {
  const { height } = useWindowDimensions();
  return (
    <Sheet fullWindow visible={props.visible} onClose={props.onClose} testID="menu-del-chat" tone="background" className="px-3" dragArea="handle" maxHeight={height * MAX_SCREEN_SHARE}>
      <ScrollView>
        <CardRows>
          {props.options.map((option) => (
            <SheetRow
              key={option.id}
              testID={`menu-del-chat-${option.id}`}
              Icon={ICONS[option.id]}
              label={option.label}
              onPress={() => {
                props.onClose();
                props.onSelect(option.id);
              }}
            />
          ))}
        </CardRows>
      </ScrollView>
    </Sheet>
  );
}
