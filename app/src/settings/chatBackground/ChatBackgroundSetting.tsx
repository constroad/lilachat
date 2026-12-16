import { Wallpaper } from 'lucide-react-native';
import { resolveChatBackground } from '@lilachat/shared';
import { FilaDeAjuste } from '../../ui/FilaDeAjuste';
import { useChatBackground } from '../../ui/chatBackground';
import { openChatBackgroundGallery } from './galleryRequest';

/** Ajustes → «Fondo del chat»: the one in use, and the gallery to change it (José 15/12). */
export function ChatBackgroundSetting() {
  const chosen = resolveChatBackground(useChatBackground());
  return <FilaDeAjuste testID="btn-fondo-del-chat" icono={Wallpaper} titulo="Fondo del chat" valor={chosen.name} onPress={openChatBackgroundGallery} />;
}
