/**
 * Vivid Pulse — la ÚNICA fuente de los tokens de marca (spec §2.1).
 *
 * Valores extraídos del design system del proyecto Stitch
 * (`assets/78ffeb6efbad4591b2dcc89131e1c5f5`), no inventados. De acá salen:
 * - `web/`: el puente a las variables CSS de shadcn (se genera en F6).
 * - `app/`: el `tailwind.config` de NativeWind.
 *
 * Regla dura: ningún componente escribe un hex. Si un color no está acá, no
 * existe.
 */
export const vividPulse = {
  colors: {
    light: {
      /** The One UI prototype's accent (José 15/12, `out_o9/v5`, «Grafito + lila»). */
      primary: '#6a45d9',
      primaryContainer: '#8455ef',
      /** Base de marca del design system (overridePrimaryColor). */
      brandPrimary: '#8b5cf6',
      secondary: '#0058be',
      brandSecondary: '#3b82f6',
      tertiary: '#a12e70',
      brandTertiary: '#f472b6',
      neutral: '#64748b',
      /**
       * One UI (José 15/12, prototype `out_o9/v5`): a NEUTRAL grey ground under white cards.
       * The bluish `#f8f9ff` of Vivid Pulse made the white cards vanish into it.
       */
      background: '#f3f3f5',
      surfaceContainerLowest: '#ffffff',
      /**
       * Neutro, apenas violeta (FL13, 18/10). Stitch lo había sacado del azul
       * secundario (`#d3e4fe`) y salía celeste en «Cerrar sesión», campos y chips.
       */
      surfaceVariant: '#ececf0',
      /** The prototype's ink and muted grey: graphite, not the navy of Vivid Pulse. */
      onSurface: '#111113',
      onSurfaceVariant: '#6c6c74',
      outline: '#77777f',
      error: '#ba1a1a',
      onPrimary: '#ffffff',
      /**
       * La conversación (FL3, diseño «Conversación 1:1 · Claro» de Stitch):
       * ajenas blancas, propias lavanda clara con texto oscuro, sobre un fondo
       * apenas violeta que separa el chat de la lista.
       */
      chatBackground: '#eeeef1',
      /**
       * Light mode option A (José 12/11: «muy triste, muy blanco»): the rail in violet ink with
       * light icons and the active one in a white square. Its lilac list ended on 16/12.
       */
      rail: '#1e1338',
      onRail: '#cbc2e8',
      railActive: '#ffffff',
      onRailActive: '#6b38d4',
      /** The Obrix mark (15/12/2026): graphite tile, white blocks, one block in the accent. */
      logoTile: '#141416',
      onLogoTile: '#ffffff',
      /** The web's list column: the prototype's ground (José 16/12, «el fondo debe respetar el prototipo»). */
      listBackground: '#f3f3f5',
      /**
       * My bubble is the prototype's ink (`--fill`): black with white text (José 16/12; it was violet from 18/10).
       * Inside it nothing is written white or black by hand: in dark the bubble is white.
       */
      bubbleOwn: '#141416',
      onBubbleOwn: '#ffffff',
      /** The time and the icons on my bubble: the prototype's 70 % of its ink. */
      onBubbleOwnMuted: '#b8b8bf',
      /** The read tick on my bubble: the accent of the other mode, the one that reads on this ground. */
      readTickOwn: '#b39dff',
      bubbleOther: '#ffffff',
      onBubbleOther: '#111113',
      /** El doble check de leído: el azul de marca, como en WhatsApp. */
      readTick: '#3b82f6',
      /** El nombre de cada persona en un grupo (`colorDeAutor`): legibles sobre blanco. */
      author1: '#c0266d',
      author2: '#1d6fd8',
      author3: '#1f8a4c',
      author4: '#b45309',
      author5: '#7c3aed',
      author6: '#0e7490',
      /** El punto de «en línea» de la lista: verde, como toda mensajería. */
      online: '#16a34a',
      /** «Por confirmar» on a bot's card (the status tones): amber, readable on white. */
      warning: '#b45309',
      /** A person or a channel without a photo: the prototype's six solid tones (`AV` in `out_o9/v7`), white on them, in both modes (José 16/12). */
      avatar1: '#b4533c',
      avatar2: '#3d7a6b',
      avatar3: '#6a5acd',
      avatar4: '#8a6d3b',
      avatar5: '#4a6fa5',
      avatar6: '#9c4f7a',
      onAvatar: '#ffffff',
      /**
       * A call is always on its own dark ground, whatever the mode (prototype `callScreen`, José 16/12): the
       * gradient of a voice call, the stage behind the video, its floating bar, hanging up and the people's tiles.
       */
      callTop: '#2b2440',
      callBottom: '#0e0d12',
      callStage: '#111111',
      callBar: '#1e1e21',
      callEnd: '#e5484d',
      callTile1: '#3a3f4a',
      callTile2: '#4a3f3a',
      callTile3: '#3a4a42',
      callTile4: '#40394a',
      onCall: '#ffffff',
      /**
       * The prototype's `--badge`: the filled round buttons (new chat, mic, send) and the unread
       * counts. In light it is the accent; in dark a deeper violet than the accent text, with white on it.
       */
      /** A sheet or a panel that floats over a chat (`--sheet` of the prototype): in dark, one step over the cards. */
      sheet: '#f3f3f5',
      badge: '#6a45d9',
      onBadge: '#ffffff',
    },
    /**
     * El modo oscuro (27/08/2026). Hasta acá tenía DOS colores —`background` e
     * `inversePrimary`— y eso no es una paleta: es una intención. La app se
     * dibujaba siempre en claro.
     *
     * Las claves son las MISMAS que en `light` a propósito: `paletaDe()` hace
     * `{...light, ...dark}`, así que un color que falte hereda el claro en
     * silencio. El test `todos los nombres resuelven en los DOS modos` más el de
     * «superficie y texto cambian» son los que impiden que eso vuelva a pasar.
     */
    dark: {
      /**
       * Violeta CLARO, no el de marca. En oscuro `primary` se usa sobre todo
       * como texto (título, pestaña activa) sobre el navy: el violeta del modo
       * claro ahí no se lee. Es el `inversePrimary` de Material, que existe
       * exactamente para esto — y por eso deja de estar como clave suelta.
       */
      primary: '#b39dff',
      /** What goes ON `bg-primary` turns dark: the prototype's ink. */
      onPrimary: '#111113',
      primaryContainer: '#4f378b',
      brandPrimary: '#a78bfa',
      secondary: '#9ecaff',
      brandSecondary: '#60a5fa',
      tertiary: '#ffb1c8',
      brandTertiary: '#f9a8d4',
      neutral: '#94a3b8',
      /**
       * One UI black (José 15/12, prototype `out_o9/v5`). It was navy (`#0f172a`, Vivid Pulse §2.1)
       * and José: «en el modo oscuro no veo que se parezca». Depth comes from the cards, not a blue ground.
       */
      background: '#000000',
      /**
       * Las tarjetas van MÁS CLARAS que el fondo, no más oscuras.
       *
       * Es el reflejo de la regla del modo claro (blanco sobre gris): la
       * elevación se lee como «más cerca de la luz». Una tarjeta más oscura que
       * su fondo parece un agujero.
       */
      surfaceContainerLowest: '#161618',
      surfaceVariant: '#232326',
      /** Casi blanco, no blanco puro (the prototype's ink). */
      onSurface: '#f4f4f5',
      onSurfaceVariant: '#a0a0a8',
      /**
       * Más claro que el del modo claro, y no es un descuido: los bordes de la
       * app se dibujan con `border-outline/10`. El gris del modo claro a un 10 %
       * sobre navy es literalmente invisible.
       */
      outline: '#8a8a92',
      error: '#ffb4ab',
      /** En oscuro la propia es violeta PROFUNDO: una lavanda clara deslumbra. */
      chatBackground: '#0b0b0c',
      /** The rail a bit off the black ground (neutral since 16/12, One UI). */
      rail: '#0b0b0c',
      onRail: '#a0a0a8',
      railActive: '#232326',
      onRailActive: '#f4f4f5',
      /** Dark variant of the Obrix mark: light tile, near-black blocks. */
      logoTile: '#f4f4f5',
      onLogoTile: '#111113',
      /** The ground, not the cards' grey: on `#161618` the list's cards vanished. */
      listBackground: '#000000',
      /** White in dark, with near-black text (José 16/12, prototype `--fill`). */
      bubbleOwn: '#f4f4f5',
      onBubbleOwn: '#111113',
      onBubbleOwnMuted: '#58585f',
      readTickOwn: '#6a45d9',
      /** The prototype's card on the chat's near-black: the bubble reads as a bubble, not a hole. */
      bubbleOther: '#161618',
      onBubbleOther: '#f4f4f5',
      readTick: '#60a5fa',
      /** Los mismos tonos, claros: legibles sobre la burbuja ajena oscura. */
      author1: '#f9a8d4',
      author2: '#93c5fd',
      author3: '#86efac',
      author4: '#fcd34d',
      author5: '#c4b5fd',
      author6: '#67e8f9',
      online: '#4ade80',
      warning: '#fcd34d',
      avatar1: '#b4533c',
      avatar2: '#3d7a6b',
      avatar3: '#6a5acd',
      avatar4: '#8a6d3b',
      avatar5: '#4a6fa5',
      avatar6: '#9c4f7a',
      onAvatar: '#ffffff',
      /** The same in both modes. */
      callTop: '#2b2440',
      callBottom: '#0e0d12',
      callStage: '#111111',
      callBar: '#1e1e21',
      callEnd: '#e5484d',
      callTile1: '#3a3f4a',
      callTile2: '#4a3f3a',
      callTile3: '#3a4a42',
      callTile4: '#40394a',
      onCall: '#ffffff',
      sheet: '#1c1c1f',
      badge: '#8b6cf0',
      onBadge: '#ffffff',
    },
  },
  typography: {
    /**
     * Manrope, the One UI prototype's face (José 15/12, `out_o9/v5`): the web loads it from
     * `web/index.html`. The APK still draws with the system font (Roboto) until it embeds one.
     */
    fontFamily: 'Manrope',
    display: { size: 48, weight: '700', lineHeight: 56, letterSpacing: -0.02 },
    headlineLg: { size: 32, weight: '600', lineHeight: 40, letterSpacing: -0.01 },
    headlineLgMobile: { size: 24, weight: '600', lineHeight: 32 },
    titleMd: { size: 18, weight: '600', lineHeight: 24 },
    bodyLg: { size: 16, weight: '400', lineHeight: 24 },
    bodyMd: { size: 14, weight: '400', lineHeight: 20 },
    labelMd: { size: 12, weight: '500', lineHeight: 16, letterSpacing: 0.01 },
  },
  radius: {
    sm: 4,
    md: 12,
    lg: 16,
    xl: 24,
    /** Link views' surfaces: cards, chips, search field, segmented control, sheet rows and buttons (design nl-01..03, 18/11). */
    card: 12,
    /** Thumbnails, the active segment and the desktop category rows (design nl-01..03, 18/11). */
    thumb: 8,
    /** Esquina-cola de la burbuja de chat: apunta al emisor. */
    bubbleTail: 4,
    full: 9999,
  },
  spacing: {
    unit: 4,
    /** Mensajes consecutivos del MISMO emisor. */
    stackSameSender: 8,
    /** Cambio de emisor o de bloque. */
    stackNewSender: 16,
    gutter: 16,
    marginMobile: 16,
    marginDesktop: 40,
  },
  /** Área táctil mínima en toda superficie (spec §2.1). */
  minTouchTarget: 44,
} as const;

export type VividPulseTokens = typeof vividPulse;
