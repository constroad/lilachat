import { useEffect, useState, type CSSProperties } from 'react';
import EmojiPicker, { Categories, EmojiStyle, SuggestionMode, Theme } from 'emoji-picker-react';
import { hasTouchKeyboard } from '../ui/touchKeyboard';
import { frozenSuggested } from './emojiPickerRecents';

/** The picker's own spacing variables, smaller: more emojis per row. */
const TIGHT = { '--epr-emoji-size': '24px', '--epr-emoji-padding': '4px', '--epr-category-label-height': '28px' } as CSSProperties;

/** Las categorías en español, como el panel de la app. */
const CATEGORIAS = [
  { category: Categories.SUGGESTED, name: 'Recientes' },
  { category: Categories.SMILEYS_PEOPLE, name: 'Caras y personas' },
  { category: Categories.ANIMALS_NATURE, name: 'Animales y naturaleza' },
  { category: Categories.FOOD_DRINK, name: 'Comida y bebida' },
  { category: Categories.TRAVEL_PLACES, name: 'Viajes y lugares' },
  { category: Categories.ACTIVITIES, name: 'Actividades' },
  { category: Categories.OBJECTS, name: 'Objetos' },
  { category: Categories.SYMBOLS, name: 'Símbolos' },
  { category: Categories.FLAGS, name: 'Banderas' },
];

/**
 * El panel de emojis (W2), con los emojis NATIVOS del sistema: sin imágenes de
 * un CDN. Se carga recién al abrirlo (`lazy` en el Composer): pesa y la
 * mayoría de las visitas no lo usa.
 */
export default function PanelDeEmojis({ onElegir }: { onElegir: (emoji: string) => void }) {
  // The recents row stays still while the panel is open (José 30/11); the picks are stored on close.
  const [recents] = useState(() => frozenSuggested(localStorage));
  useEffect(() => () => recents.close(), [recents]);
  return (
    <EmojiPicker
      // The page's own theme (the `dark` class), not the system's: in dark mode it was a white box (José, 21/10).
      theme={document.documentElement.classList.contains('dark') ? Theme.DARK : Theme.LIGHT}
      emojiStyle={EmojiStyle.NATIVE}
      categories={CATEGORIAS}
      searchPlaceholder="Buscar emoji"
      suggestedEmojisMode={SuggestionMode.RECENT}
      previewConfig={{ showPreview: false }}
      skinTonesDisabled
      // On a phone its search raised the keyboard over the emojis nobody had seen yet (José 16/12).
      autoFocusSearch={!hasTouchKeyboard()}
      lazyLoadEmojis
      width="100%"
      height={360}
      className="oneui-stk-fill"
      // Tighter, like WhatsApp (José, 22/10: «el panel de la lista está muy separado»).
      style={TIGHT}
      onEmojiClick={(dato) => {
        recents.pick(dato.unified);
        onElegir(dato.emoji);
      }}
    />
  );
}
