import { useEffect } from 'react';
import { AppState } from 'react-native';
import { syncChatBackground } from '../../ui/chatBackground';
import { ChatBackgroundGallery } from './ChatBackgroundGallery';
import { closeChatBackgroundGallery, useChatBackgroundGalleryOpen } from './galleryRequest';

/**
 * The session's chat background: brings the person's choice from the server at start and whenever the app comes
 * back (a change made on the web shows here), and holds the one gallery that Ajustes and the chat's ⋮ open.
 */
export function ChatBackgroundHost(props: { jwt: string }) {
  const open = useChatBackgroundGalleryOpen();
  useEffect(() => {
    void syncChatBackground(props.jwt);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncChatBackground(props.jwt);
    });
    return () => subscription.remove();
  }, [props.jwt]);
  return <ChatBackgroundGallery visible={open} jwt={props.jwt} onClose={closeChatBackgroundGallery} />;
}
