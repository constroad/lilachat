/**
 * What is new in each version (pending 66, José 23/10), like WhatsApp Web's
 * «What's new»: shown once after updating, in the app and on the web. The
 * same catalog writes the notes published to LilaStore. Newest first. PURE.
 */
/**
 * Who a version is for (José, 24/10: someone with only personal chats should
 * not update for a company-mode change, and vice versa):
 * `spaces` only matters to who is in a company space, `personal` to who has
 * personal chats; without it, everyone.
 */
export type ReleaseAudience = 'all' | 'personal' | 'spaces';
export type ReleaseNote = { version: string; items: readonly string[]; audience?: ReleaseAudience };

/** At most this many versions at once, for someone who skipped several. */
const MAX_VERSIONS_SHOWN = 3;

export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    version: '0.1.200',
    audience: 'all',
    items: [
      'Los PDF y los planos se amplían hasta 1600 % y el detalle se ve nítido.',
      'Abre Word, Excel y planos DWG o DXF dentro de Obrix, y conviértelos a PDF.',
      'Mapa de obra: recorre la obra con «Seguirme», marca gibas, buzones y postes donde estás y registra el avance.',
      'En el canal del cliente, agrega fotos del chat a un informe en borrador y envía fotos y documentos al grupo de WhatsApp.',
    ],
  },
  {
    version: '0.1.199',
    audience: 'all',
    items: [
      'Área adicional con AR: mueves cada esquina con lupa y tocas una medida para corregirla con la wincha.',
      'Puedes ocultar las medidas sobre la foto: queda el contorno y tampoco salen en el informe.',
      'En el canal del cliente, el pedido tiene dos hilos: el de planta y el de obra, con las fotos de cada unidad.',
      'Guarda una foto o un video del chat en el Drive del servicio, o envíalo al grupo de WhatsApp con un mensaje si quieres.',
    ],
  },
  {
    version: '0.1.198',
    audience: 'all',
    items: [
      'Los videos se achican en tu teléfono antes de subir: llegan más rápido y gastan menos datos.',
      'Puedes cancelar una foto, un video o un archivo mientras sube: toca la × sobre el círculo.',
      'La cámara ya no suena al tomar una foto.',
    ],
  },
  {
    version: '0.1.197',
    audience: 'all',
    items: [
      'Las llamadas de grupo suenan en tu teléfono aunque esté bloqueado: deslizas para contestar o rechazas.',
      'El ícono se ve más grande, y Ajustes dice al pie si abriste el APK o la web instalada (PWA).',
      'Un recordatorio de una sola vez se puede borrar solo después de sonar.',
      'Sin señal puedes llenar casi todos los formularios (asistencia, gastos, pagos, materiales): se envían cuando vuelve.',
    ],
  },
  {
    version: '0.1.196',
    audience: 'all',
    items: [
      'Logo nuevo de Obrix: dos piezas que encajan, más grande, y se mueve mientras la app carga.',
      'En la web del celular ya puedes acercar las fotos con dos dedos.',
      'En la web del celular, «Atrás» cierra el hilo o la foto y te deja en el chat.',
      'La ubicación se ve mejor en el chat, y ya puedes enviarla desde la web del celular.',
    ],
  },
  {
    version: '0.1.195',
    audience: 'all',
    items: [
      'Obrix tiene dirección nueva: obrix.constroad.com. Los enlaces de antes siguen funcionando.',
      'El logo se dibuja solo cada vez que abres la app.',
    ],
  },
  {
    version: '0.1.194',
    audience: 'all',
    items: [
      'Lilachat ahora se llama Obrix: nombre y logo nuevos en el teléfono, en la computadora y en los avisos.',
      'Tus chats, espacios y archivos siguen igual, y no tienes que volver a entrar.',
      'Cuando salga una versión nueva, la app te la ofrece sola: tocas «Actualizar» y se instala.',
    ],
  },
  {
    version: '0.1.193',
    audience: 'all',
    items: [
      'La cámara ofrece el zoom que tiene tu teléfono: .6x, 1x, 2x, 3x, 5x y 10x.',
      'Mantén presionado un zoom o pellizca la pantalla para ajustar con una barra, hasta el máximo del teléfono.',
      'La barra de zoom se oculta sola a los 2 segundos.',
      'En la web del celular también: los mismos zooms, la barra y el pellizco.',
    ],
  },
  {
    version: '0.1.192',
    audience: 'all',
    items: [
      'El zoom de la cámara ya funciona: .6x, 1x, 2x y al pellizcar la pantalla.',
      'Los PDF y las fotos se abren a pantalla completa, como en WhatsApp.',
      'Las tarjetas de informe traen «Abrir informe»; los de plata solo los abren los administradores.',
      'Cada vista de Dali dice cuántos prospectos tienen mensajes sin leer.',
    ],
  },
  {
    version: '0.1.191',
    audience: 'all',
    items: [
      'Un video grande que no se subía ahora avisa si no pudo, en vez de quedarse colgado para siempre.',
      'El nombre de la obra ya no se corta en el chat ni en el mapa: ocupa dos líneas si hace falta.',
      'El Drive del canal muestra las carpetas como son, sin mezclar los archivos de las de adentro.',
      'Las tarjetas de un bot llevan «Copiar enlace», y el panel de «/lila» se cierra solo al terminar.',
    ],
  },
  {
    version: '0.1.190',
    // Company spaces: compact CTL-IMP, «Terminar unidad», the client channel redesign and Play's account tools.
    audience: 'spaces',
    items: [
      'Control de pista: «Terminar unidad» muestra las fotos de la unidad, eliges cuáles van y se envían al grupo del cliente.',
      'Control de imprimación más compacto: progresivas y horas de a dos, y basta una bandeja completa.',
      'El canal del cliente tiene nuevo diseño: servicios con sus cifras, Drive con hoja de opciones y Pendientes con casilla y cámara.',
      'Ajustes: puedes borrar tu cuenta y denunciar o bloquear a una persona desde su perfil.',
    ],
  },
  {
    version: '0.1.187',
    // Company spaces: the IAA's AR traced like José's reference app.
    audience: 'spaces',
    items: [
      'El AR muestra con puntos el piso que ya reconoció.',
      'Cada lado lleva sus metros sobre la línea, y el lado que trazas crece en vivo.',
      'Al cerrar la zona queda pintada con su área en el centro; toca «Listo» para confirmar.',
      'Una zona sin wincha sale como «AR» en el informe; con un lado medido, «AR + wincha».',
    ],
  },
  {
    version: '0.1.186',
    // Company spaces: the IAA's AR after the second test on a phone.
    audience: 'spaces',
    items: [
      'La zona medida con AR se guarda sin wincha; si mides un lado, la wincha manda.',
      'La foto que toma el AR se ve grande en la tarjeta de la zona, con el contorno.',
      'El espesor se escribe con el teclado del teléfono, sin el teclado grande.',
      'Cada esquina se fija con varias lecturas del AR: la medida sale más estable.',
    ],
  },
  {
    version: '0.1.185',
    // Company spaces: the IAA's AR measure reworked after the first test on a phone.
    audience: 'spaces',
    items: [
      'Medir con AR primero escanea el piso; luego tocas la pantalla para marcar cada esquina.',
      'El lado que vas trazando muestra sus metros en vivo y el contorno queda fijo en el piso.',
      'Al apuntar a la primera esquina, el toque cierra la zona y la foto sale sola del AR.',
      'La calle y la progresiva de la zona salen de tu GPS.',
    ],
  },
  {
    version: '0.1.184',
    // Company spaces: the IAA zone measured with the camera's AR and the tape.
    audience: 'spaces',
    items: [
      'En el informe de áreas adicionales puedes medir la zona con la cámara (AR) marcando sus esquinas en el piso.',
      'Al menos un lado se confirma con la wincha: si el AR y la wincha no coinciden, manda la wincha.',
      'Si la diferencia pasa del 15 %, la zona no se guarda hasta revisar ese lado.',
      'Las lecturas de espesor van entre 1 y 50 cm.',
    ],
  },
  {
    version: '0.1.183',
    // Everyone: a video call shrinks to a small window, the camera's .6x, photos waiting in the composer.
    audience: 'all',
    items: [
      'Al salir de la app en una videollamada, la llamada sigue en una ventana pequeña.',
      'La cámara del chat tiene .6x (gran angular, si tu teléfono lo tiene), 1x y 2x.',
      'Las fotos que eliges esperan como miniaturas dentro del campo de texto.',
      'Los mensajes reenviados dicen «Reenviado».',
    ],
  },
  {
    version: '0.1.182',
    // Everyone: Lottie stickers, answering with a photo, GIF or wink, sharp GIFs, deleting a space.
    audience: 'all',
    items: [
      'Los stickers animados se mueven más fluidos, saltan con rebote y pesan diez veces menos.',
      'Puedes responder a un mensaje con una foto, un GIF o un guiño.',
      'Los GIF se ven nítidos al elegirlos.',
      'El dueño de un espacio puede eliminarlo desde Ajustes del espacio.',
    ],
  },
  {
    version: '0.1.181',
    // Company spaces: the work map, Cubicar, the ⚡ and the photos of the plant forms.
    audience: 'spaces',
    items: [
      'La pestaña Mapa de un servicio muestra la obra sobre las calles reales, con el avance por trabajo y por etapa.',
      'Cubicar se abre desde el ⚡ sin enrolar el equipo.',
      'Las fotos de galería de tanques y materiales llevan la fecha en que se tomaron.',
      'Una acción del ⚡ que tarda ya no dice que la app no respondió.',
    ],
  },
  {
    version: '0.1.180',
    // Everyone: the sign-in by workspace (spec INGRESO-POR-ESPACIO).
    audience: 'all',
    items: [
      'Ahora entras con tu correo de trabajo y un código, como en Slack. El teléfono sigue siendo una opción.',
      'Después del código ves tus espacios y tus invitaciones, y te unes con un toque.',
      'Quien entra por primera vez solo escribe su nombre. La foto es opcional.',
      'La lista de un espacio ya no salta cuando terminan de cargar los clientes.',
    ],
  },
  {
    version: '0.1.179',
    // Everyone: plan 1 of fluidity, F4 + F5 (the message base in SQLCipher, the chat painted from disk).
    audience: 'all',
    items: [
      'Los chats se abren ya pintados, sin esperar a leer el teléfono.',
      'Los mensajes guardados en tu teléfono quedan cifrados por completo y se leen más rápido.',
      'Al mandar un guiño, el panel se cierra sin trabarse.',
    ],
  },
  {
    version: '0.1.178',
    // Everyone: plan 1 of fluidity, F3 + F4, and José's «enviar un sticker aún se siente tosco» (02/11).
    audience: 'all',
    items: [
      'Arrastra el chat hacia abajo para cerrar el teclado, como en Telegram.',
      'El sticker aparece apenas lo tocas, y la grilla ya no se mueve bajo tu dedo.',
      'Los guiños y zumbidos se ven en el acto y el panel se cierra solo.',
      'Pestañas, contactos, menciones y botones responden al toque al instante.',
    ],
  },
  {
    version: '0.1.177',
    // Everyone: plan 1 of fluidity, F1 + F2 (José, 02/11: «que se sienta como Telegram»).
    audience: 'all',
    items: [
      'Al tocar una foto, crece desde su burbuja; al cerrarla, vuelve a su lugar.',
      'Arrastra una foto hacia abajo para cerrarla: el chat aparece detrás.',
      'Adjuntar, fijar, avisos y la ficha de una persona se abren al instante y se cierran arrastrando.',
      'Abrir y cerrar el teclado en un chat es más fluido.',
    ],
  },
  {
    version: '0.1.176',
    // Everyone: Lilachat as a share target from other apps (José, 02/11), and the «Te ataco» winks.
    audience: 'all',
    items: [
      'Obrix aparece al tocar «Compartir» en YouTube, Instagram, TikTok, Facebook y cualquier otra app.',
      'Comparte un enlace, fotos, videos o archivos y elige hasta 5 chats para mandarlos.',
      'Si lo mandas a un solo chat, ese chat se abre para que sigas la conversación.',
      'Guiños nuevos en «Te ataco»: chancletazo, pastelazo, huevazo y más, con «Devolver» para responder.',
    ],
  },
  {
    version: '0.1.175',
    // Everyone: phone screen sharing and the launch crash guard; spaces get the service detail (José, 30/10).
    audience: 'all',
    items: [
      'En una videollamada puedes compartir la pantalla de tu teléfono desde «Más opciones».',
      'La app ya no se cierra al abrir: el registro de actualizaciones se limpia antes de arrancar.',
      'En los canales de clientes, toca un servicio para ver sus pedidos, despachos e informes.',
      'Una sola pestaña Archivos con lo subido al canal y el Drive del Portal de cada servicio.',
    ],
  },
  {
    version: '0.1.174',
    // Everyone: live location (backlog 11); spaces get their emojis and the stages checklist (19, 21).
    audience: 'all',
    items: [
      'Puedes compartir tu ubicación en tiempo real por 15 minutos, 1 hora u 8 horas, aunque cierres la app.',
      'En tu tarjeta aparece «Dejar de compartir», en el teléfono y en la computadora.',
      'Girar la cámara en una videollamada ya no da error, y puedes minimizarla para seguir chateando.',
      'En los espacios: emojis propios para reaccionar y un checklist por etapas en cada canal.',
    ],
  },
  {
    version: '0.1.173',
    // Everyone: calls answered on a locked phone, voice notes and attachments (backlog 110-115).
    audience: 'all',
    items: [
      'Si contestas una llamada con el teléfono bloqueado, quien te llama espera en «Conectando…» y la llamada ya no se corta mientras lo desbloqueas.',
      'Con el teléfono bloqueado, «Contestar» avisa al instante a quien llama y abre la llamada encima del bloqueo.',
      'La pantalla no se apaga mientras grabas una nota de voz.',
      'Puedes adjuntar varias fotos y videos a la vez, y la galería muestra todas las fotos del teléfono.',
    ],
  },
  {
    version: '0.1.172',
    // Everyone: tapping a notice with the app closed works again (B4, 28/10).
    audience: 'all',
    items: [
      'Tocar un aviso con la app cerrada abre el espacio, el chat y el mensaje, igual que con la app abierta.',
      'Una respuesta en un hilo abre ese hilo con la respuesta resaltada.',
      'Si la conexión falla justo al tocar un aviso, la app lo vuelve a intentar sola unos segundos.',
      'El recordatorio a pantalla completa y «Contestar» una llamada también funcionan con la app cerrada.',
    ],
  },
  {
    version: '0.1.171',
    // Everyone: the app now updates its own code in silence.
    audience: 'all',
    items: [
      'Las mejoras pequeñas llegan solas: se descargan en silencio y se aplican cuando vuelves a abrir la app después de un rato, sin instalar nada.',
      'Ajustes → Diagnóstico dice qué código está corriendo en tu teléfono.',
      'Si una app tarda unos segundos en contestar un formulario, el resultado aparece igual, sin quedarse en «Enviando…».',
    ],
  },
  {
    version: '0.1.170',
    // Everyone: the person card works in personal chats and in spaces.
    audience: 'all',
    items: [
      'Toca el nombre o la foto de una persona para ver su ficha: «Enviar mensaje» abre su chat o lo crea.',
      'En un espacio, la ficha abre el chat directo de ese mismo espacio; las apps instaladas abren su propio chat.',
      'En un canal privado, «Agregar miembros» lista a los miembros del espacio aunque nunca hayas hablado con ellos.',
      'Los zumbidos y los guiños de un canal aparecen en el compositor del modo empresa cuando están activados.',
    ],
  },
  {
    version: '0.1.169',
    // Company mode only: the apps' forms and cards.
    audience: 'spaces',
    items: [
      'Las fechas de los formularios se eligen con un selector y arrancan en hoy; la hora, con su reloj.',
      'Transportista, cantera, planta y los nombres largos se eligen en una lista desplegable.',
      'Si no se puede enviar un formulario, el aviso sale junto al botón.',
      'Las tarjetas de las apps siempre llevan su logo y su nombre, y los datos largos caben en dos líneas.',
    ],
  },
  {
    version: '0.1.168',
    // Company mode only: the apps' forms. The first release the 0.1.167 filter skips for personal-only users.
    audience: 'spaces',
    items: [
      'Marcar asistencia eligiendo tu nombre: las listas largas se abren con un buscador.',
      'Si tu empresa te pide un PIN al marcar, se escribe oculto y no se guarda.',
      'En la medida de tanque y el ingreso de material puedes subir varias fotos, quitarlas y volver a tomarlas.',
      'La foto de la wincha o de la guía abre la cámara de atrás, no la selfie.',
    ],
  },
  {
    version: '0.1.167',
    // For everyone: from this version on the app skips updates that are not for what each one uses.
    audience: 'all',
    items: [
      'Solo te avisamos de una versión nueva si trae cambios para lo que usas: tus chats o el modo empresa.',
      'En un espacio, la pestaña Ajustes empieza con el espacio: miembros, canales, apps e invitar.',
      'Toca un tanque en la tarjeta para ver su detalle: nivel, disponible, mínimo y última medida.',
      'Antes de actualizar ves solo las novedades que te tocan.',
    ],
  },
  {
    version: '0.1.166',
    items: [
      '/clima ahora es como el de Google: la temperatura por horas, la lluvia, el viento y 8 días; toca un día para verlo.',
      'En una llamada puedes mandar guiños y stickers: aparecen en la pantalla de los dos.',
      'Los formularios de las apps muestran los nombres de tanques y materiales, no códigos.',
      'Los botones y enlaces de las apps ya no se cortan a mitad de palabra.',
    ],
  },
  {
    version: '0.1.165',
    items: [
      'En una videollamada puedes girar entre la cámara frontal y la trasera.',
      'Cada app dice con qué cuenta estás conectado, y puedes desconectarla.',
      'Los avisos con montos, como la planilla, no se publican hasta que un admin elija un canal privado.',
      'Si una app pide permisos nuevos, su detalle te avisa y la reinstalas desde ahí.',
    ],
  },
  {
    version: '0.1.164',
    items: [
      'Al marcar, el formulario queda abierto con «Enviando…» hasta que la app confirme o te diga qué corregir.',
      'Si una marca no se confirma en 30 segundos, te lo dice para que revises antes de volver a marcar.',
      'Un comando que no existe en el chat ya no se manda como mensaje: te dice cuáles hay.',
      'Las respuestas y los formularios de cada app llevan su logo, y desinstalar te dice qué se pierde.',
    ],
  },
  {
    version: '0.1.163',
    items: [
      'Marcar asistencia en un toque: eliges el tipo y la selfie se toma con la cámara frontal en vivo.',
      'La foto lleva sellada la fecha, la hora y el lugar, y la ubicación se lee en ese momento, nunca la guardada.',
      'Los tanques se ven como en el reporte: el %, el nivel y el estado en palabras.',
      'Si una app te corrige un formulario después de enviarlo, se abre otra vez con lo que hay que arreglar.',
    ],
  },
  {
    version: '0.1.162',
    items: [
      '«Conecta tu cuenta» de una app se hace dentro de Obrix: tu correo o WhatsApp y el código, sin salir de la app.',
      'El formulario sube con el teclado, trae lo que la app ya sabe y te dice por qué te lo pide.',
      'Cerrar un formulario lo descarta, y el paso siguiente se abre solo.',
      '«Trabajando…» ya no se queda pegado: si la app no responde, te lo dice para que lo intentes de nuevo.',
    ],
  },
  {
    version: '0.1.161',
    items: [
      'Un canal que creas o al que te unes aparece al toque en la lista, y sus admins lo pasan a privado o le cambian el nombre.',
      'Un admin puede sacar una app de un canal, y no vuelve sola.',
      'El formulario de asistencia muestra siempre el botón «Marcar» y solo pide actividades a la salida.',
      'Los gráficos de la semana entran enteros en la tarjeta, y el «1» de no leídos ya no se queda pegado.',
    ],
  },
  {
    version: '0.1.160',
    items: [
      'El ⚡ en la cabecera de tu espacio: marca asistencia y usa las acciones de las apps sin entrar a un canal.',
      'Las apps te piden lo que necesitan en un formulario: tu ubicación, una selfie y la acción, y te dicen qué falta.',
      'El admin elige a qué canal llega cada aviso de una app, como la asistencia o los tanques, y lo prueba.',
      'El admin decide qué comandos y acciones salen en el ⚡ y en qué canales funcionan.',
    ],
  },
  {
    version: '0.1.159',
    items: [
      'Lo que una app te responde a un comando ahora se puede «Enviar al canal», con «usó /clima» arriba.',
      'Al mandar un comando ves al instante que la app está trabajando.',
      'Los álbumes se ven en cuadrícula, como en WhatsApp, y un enlace de Google Maps muestra el punto o el lugar.',
      'Después de instalar una app vuelves a tu espacio, con la app abierta.',
    ],
  },
  {
    version: '0.1.158',
    items: [
      'En cada espacio, la sección «Apps» reúne tus chats con apps y las que ya están instaladas, como en Slack.',
      'El directorio de apps: búscalas, fíltralas por categoría y mira qué hace cada una, sus comandos y sus permisos.',
      'Un admin instala una app desde su detalle, y la desinstala desde el menú ⋮.',
      'El chat con una app muestra quién la hizo y su información, sin botón de llamada.',
    ],
  },
  {
    version: '0.1.157',
    items: [
      'Escribe «/» en un chat de tu empresa y aparecen los comandos de cada app, como /clima o /tanques.',
      'Lo que una app te responde a un comando lo ves solo tú, con su tarjeta, hasta que lo descartes.',
      'Si la app tarda, ves «está trabajando…» y la respuesta llega sola.',
      'El número de no leídos de «Personal» baja al leer el chat, también si lo leíste en la web.',
    ],
  },
  {
    version: '0.1.156',
    items: [
      'Los avisos de las apps se dibujan: tanques, gráficos y cifras, con su detalle a un toque.',
      'Las apps llevan su robot, para no confundirlas con una persona.',
      'Ajustes del espacio → Integraciones: instala apps como Lila desde ahí.',
      'Las listas vuelven arriba como filtros, con un lápiz para editarlas o borrarlas, y los chats ocupan menos espacio.',
    ],
  },
  {
    version: '0.1.155',
    items: ['Un video que te mandaron sigue sonando con la pantalla apagada o en otra app, con su control en el aviso.'],
  },
  {
    version: '0.1.154',
    items: [
      'Las listas de chats se pliegan como secciones, igual que en Slack.',
      'Tocar un recordatorio que sonó lo abre con su nota, su imagen y sus enlaces.',
      'Guiño nuevo: «Rockero furioso».',
      'Esta ventana: lo nuevo de cada versión, una sola vez.',
    ],
  },
  {
    version: '0.1.153',
    items: [
      'Guiños de temporada para todo el año, cinco por temporada.',
      'Los videos de YouTube, TikTok, Instagram y Facebook se ven dentro de Obrix.',
      'Comparte tu ubicación desde el clip.',
      'Ajustes → Almacenamiento: cuánto ocupa Obrix y qué liberar.',
    ],
  },
];

/** Version numbers compared part by part («0.1.154» is newer than «0.1.99»). */
export function compareVersions(first: string, second: string): number {
  const a = first.split('.').map((part) => Number(part) || 0);
  const b = second.split('.').map((part) => Number(part) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The notes to show now: those after the last version seen, up to the one
 * running. With nothing seen yet (a fresh install, or the update that brings
 * this window, 0.1.154) only the running version's, once.
 */
export function notesToShow(notes: readonly ReleaseNote[], lastSeen: string | null, current: string): ReleaseNote[] {
  if (!lastSeen) return notes.filter((note) => compareVersions(note.version, current) === 0);
  if (compareVersions(current, lastSeen) <= 0) return [];
  return notes.filter((note) => compareVersions(note.version, lastSeen) > 0 && compareVersions(note.version, current) <= 0).slice(0, MAX_VERSIONS_SHOWN);
}

/** The line the published notes carry so an installed app knows who the version is for; LilaStore passes it through untouched. */
const AUDIENCE_LINES: Record<Exclude<ReleaseAudience, 'all'>, string> = { spaces: 'Para: modo empresa', personal: 'Para: chats personales' };

/** The `--notes` text for `lila apk publish`. */
export const releaseNotesText = (note: ReleaseNote): string => {
  const audience = note.audience && note.audience !== 'all' ? `${AUDIENCE_LINES[note.audience]}\n` : '';
  return `Obrix ${note.version}\n${audience}\n${note.items.map((item) => `- ${item}`).join('\n')}\n`;
};

/** Who published notes are for; notes without the line (every version before 0.1.167) are for everyone. */
export function audienceOfNotes(notes: string): ReleaseAudience {
  const lines = notes.split('\n').map((line) => line.trim());
  if (lines.includes(AUDIENCE_LINES.spaces)) return 'spaces';
  if (lines.includes(AUDIENCE_LINES.personal)) return 'personal';
  return 'all';
}

/** The audience line is for the app, not for people: the notes screen drops it. */
export const isAudienceLine = (line: string): boolean => Object.values(AUDIENCE_LINES).includes(line.trim());

/**
 * Does any version newer than the installed one matter to this person? What
 * they use is unknown (still loading) → yes: a missed update costs more than
 * one notice too many.
 */
export function updateMatters(audiences: readonly ReleaseAudience[], usage: { spaces: boolean; personal: boolean } | null): boolean {
  if (!usage || audiences.length === 0) return true;
  return audiences.some((audience) => audience === 'all' || (audience === 'spaces' && usage.spaces) || (audience === 'personal' && usage.personal));
}
