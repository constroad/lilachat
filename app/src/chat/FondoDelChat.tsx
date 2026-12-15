import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { chatBackgroundSvg } from '@lilachat/shared';
import { useChatBackground } from '../ui/chatBackground';
import { useTema } from '../ui/tema';

/**
 * The conversation's background: the one the person chose (José 15/12; «Degradado» by default, the road works
 * doodles are now one option of `shared/chatBackgrounds`), behind chats, channels and groups, the same as the web.
 * ONE `Svg` behind the list: gradients and a small repeated pattern, no image to load or decode. It does not move
 * with the scroll.
 */
export const FondoDelChat = memo(function FondoDelChat() {
  const { oscuro } = useTema();
  const id = useChatBackground();
  const xml = useMemo(() => chatBackgroundSvg(id, oscuro ? 'dark' : 'light'), [id, oscuro]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
});
