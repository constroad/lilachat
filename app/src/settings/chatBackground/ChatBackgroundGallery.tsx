import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { chatBackgroundsByGroup } from '@lilachat/shared';
import { PantallaEnModal } from '../../ui/PantallaEnModal';
import { Rotulo } from '../../ui/Rotulo';
import { chooseChatBackground, useChatBackground } from '../../ui/chatBackground';
import { ChatBackgroundTile } from './ChatBackgroundTile';
import { galleryLayout } from './galleryLayout';
import { Alert } from '../../ui/ask/alert';

const GROUPS = chatBackgroundsByGroup();

/**
 * «Fondo del chat» (José 15/12, «como un market»): every background by group, each with a mini chat over it.
 * A tap applies it at once in every chat, on this phone and, through the server, on the web.
 */
export function ChatBackgroundGallery(props: { visible: boolean; jwt: string; onClose: () => void }) {
  // The width the gallery really has: the screen's padding made the third tile wrap with the window's (E2E 15/12).
  const [contentWidth, setContentWidth] = useState(0);
  const layout = galleryLayout(contentWidth);
  const chosen = useChatBackground();
  const choose = useCallback(
    (id: string) => {
      void chooseChatBackground(props.jwt, id).then((saved) => {
        if (!saved) Alert.alert('No se guardó el fondo', 'Revisa tu conexión e inténtalo otra vez.');
      });
    },
    [props.jwt],
  );
  return (
    <PantallaEnModal visible={props.visible} titulo="Fondo del chat" onCerrar={props.onClose} testIDCerrar="fondos-volver">
      <View testID="galeria-de-fondos" className="self-center" style={{ width: '100%', maxWidth: 720 }} onLayout={(event) => setContentWidth(event.nativeEvent.layout.width)}>
        <Text className="text-[14px] text-on-surface-variant">Elige cómo se ve detrás de tus mensajes. Se guarda en tu cuenta y se ve igual en la web.</Text>
        {contentWidth > 0 && GROUPS.map((group) => (
          <View key={group.id}>
            <Rotulo>{group.name}</Rotulo>
            <View className="flex-row flex-wrap" style={{ gap: layout.gap }}>
              {group.backgrounds.map((background) => (
                <ChatBackgroundTile key={background.id} background={background} width={layout.tileWidth} height={layout.tileHeight} chosen={background.id === chosen} onChoose={choose} />
              ))}
            </View>
          </View>
        ))}
      </View>
    </PantallaEnModal>
  );
}
