import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { MessagesSquare } from 'lucide-react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColores } from './tema';
import { InSidePanelContext } from './sidePanel';

/**
 * The chat beside the list (One UI batch 3): it reaches the top of the screen
 * like the rail and the list, so it keeps the status bar's margin, but the
 * sides are the shell's (rail on the left, the shell pads the right).
 */
export function SideChatInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaInsetsContext.Provider value={{ ...insets, left: 0, right: 0 }}>
      {/* Beside the list the chat's header drops its back arrow (`sidePanel.ts`). */}
      <InSidePanelContext.Provider value>{children}</InSidePanelContext.Provider>
    </SafeAreaInsetsContext.Provider>
  );
}

/**
 * Girado, la barra de navegación o el recorte de la cámara quedan a un costado
 * (FL10): el contenido no se mete debajo.
 */
export function ConMargenesLaterales({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>{children}</View>;
}

/** El panel derecho cuando todavía no se eligió un chat, como WhatsApp. */
export function SinChatElegido() {
  const colores = useColores();
  return (
    <View className="flex-1 items-center justify-center bg-background px-10" testID="sin-chat-elegido">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
        <MessagesSquare size={28} color={colores.primary} />
      </View>
      <Text className="mt-4 text-lg font-semibold text-on-surface">Elige un chat</Text>
      <Text className="mt-1 text-center text-sm leading-5 text-on-surface-variant">
        Tus conversaciones se abren aquí, al lado de la lista.
      </Text>
    </View>
  );
}
