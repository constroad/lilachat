# Auditoría · Obrix frente al prototipo One UI (claro y oscuro, APK y web)

Prototipo: `.stitch-work/out_o9/v5/index.html` (fuera de git), «Grafito + lila», 390×844 con Playwright y movimiento reducido.
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/proto/oscuro-01-chats-espacio.png (móvil 390, prototipo oscuro) · Huella: b79c1196ed79
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/proto/claro-01-chats-espacio.png (móvil 390, prototipo claro) · Huella: 65970106a5d3
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/app/despues-oscuro-01-chats.png (móvil 390, APK 0.1.194 con el OTA 4c2075b2) · Huella: 222bdaf44a6c
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/app/despues-claro-01-chats.png (móvil 390, APK 0.1.194 con el OTA 4c2075b2) · Huella: d5a5b42d48ad
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/web/despues-oscuro-01-chats.png (móvil 390, web 22a372f9) · Huella: ad8aaa9bdf49
Captura: /private/tmp/claude-501/s/028655010149/scratchpad/web/despues-claro-01-chats.png (móvil 390, web 22a372f9) · Huella: 57f4e677f2ef
Revisor: subagente independiente (recibió solo las 14 parejas prototipo/app del «antes»)
Fecha: 2026-12-16 01:17 (APK en el emulador con la cuenta de José, solo lectura; web de producción en su Chrome, tema devuelto a «oscuro»)
Lámina con prototipo, antes y después: https://claude.ai/artifact/NJVruBpHqyxjKXHJrmqUod

Motivo: José (16/12), «en el modo oscuro no veo que se parezca, en el modo claro tampoco». La causa era la paleta: la app
seguía con Vivid Pulse. Se corrigió en `shared/src/tokens.ts` (APK y web a la vez). Los colores se midieron por píxel en
las capturas.

| Elemento | Stitch | Implementación | Estado |
| --- | --- | --- | --- |
| Fondo · oscuro | #000000 | #000000 (antes #0f172a) | igual |
| Tarjeta · oscuro | #161618 | #161618 (antes #1a2337) | igual |
| Fondo del chat · oscuro | #0b0b0c | #0b0b0c (antes #0b1222) | igual |
| Burbuja ajena · oscuro | #161618 | #161618 (antes #232f47) | igual |
| Texto secundario · oscuro | #a0a0a8 | #a0a0a8 (antes #a8b0c6) | igual |
| Acento · oscuro | #b39dff | #b39dff (antes #d0bcff) | igual |
| Fondo · claro | #f3f3f5 | #f3f3f5 (antes #f8f9ff) | igual |
| Tarjeta · claro | #ffffff | #ffffff | igual |
| Fondo del chat · claro | #eeeef1 | #eeeef1 (antes #f3f1fb) | igual |
| Tinta · claro | #111113 | #111113 (antes #0b1c30) | igual |
| Lápiz, micrófono, enviar, contadores | violeta lleno con blanco (#6a45d9 / #8b6cf0) | token `badge` (antes lavanda con ícono oscuro en oscuro) | igual |
| Pestaña activa del panel de emojis y stickers | rellena de tinta | rellena de tinta (antes el violeta de la burbuja) | igual |
| Chip de filtro activo (Personal, web) | relleno de tinta | relleno de tinta (antes tinte lila) | igual |
| Título de pestaña · tamaño (APK) | 30 px | 30 px (antes 22 px) | igual |
| Letra (web) | Manrope | Manrope (antes Inter) | igual |
| Burbuja propia · claro | #141416 con texto blanco | #141416 con texto blanco (antes violeta #6a45d9) | igual desde el 16/12 (José: «la burbuja de mi mensaje es negro en light mode») |
| Burbuja propia · oscuro | #f4f4f5 con texto #111113 | #f4f4f5 con texto #111113 (antes violeta #5b3fc4) | igual desde el 16/12 (José: «blanco en dark mode») |
| Llamada de voz | degradado #2b2440 a #0e0d12, foto de 120 px, botones de 64 px con nombre, emojis a la vista, colgar de 72 px | igual, con «Más» en lugar de «Teclado» y sin «Video» | diferencia justificada: specs/as-is/llamadas.md (no marca números; sumar video pide renegociar) |
| Videollamada | remoto a pantalla completa, barra flotante de 76 px, mi vista de 100×140 px abajo a la derecha | igual, con «Más» y minimizar | igual desde el 16/12 |
| Llamada de grupo | mosaicos de 4 px de separación y radio 22 px, cada uno con su color | igual | igual desde el 16/12 |
| Entrada al chat | push lateral | fundido con subida | diferencia justificada: specs/CHAT-MOTION.spec.md (José 15/12) |
| Letra (APK) | Manrope | Roboto del sistema | falta: hay que embeberla en un APK nuevo, con sus pesos |
| Lista de la web · claro | #f3f3f5 | #f3f3f5 (antes #f3effc lila) | igual |
| Lista de la web · oscuro | #000000 | #000000 (antes #161618, el mismo gris de sus tarjetas; la primera versión de esta auditoría lo omitió) | igual |
| Panel de stickers | hoja flotante, márgenes 10 px, radio 30 px, gris propio (v7, opción B) | hoja flotante, márgenes 10 px, radio 30 px, token `sheet` | igual desde el 16/12 (José eligió B) |
| Línea entre filas de una tarjeta | 1 px desde los 72 px | 1 px desde los 72 px (antes ninguna) | igual desde el 16/12 |
| Fila de lista · nombre y foto | 16 px en 700, foto de 48 px | 16 px en 700, foto de 48 px | igual desde el 16/12 |
| Canal en la cabecera (web) | nombre sin «#» | nombre sin «#» (antes «#planta») | igual desde el 16/12 |
| Ajustes · orden | perfil primero, el espacio con cuatro accesos, valor a la derecha (v7, opción B) | perfil primero, el espacio con cuatro accesos, valor a la derecha | igual desde el 16/12 (José eligió B) |
| ⚡ en la barra de escribir | gris, sin relleno (v7, opción B) | gris, sin relleno | igual desde el 16/12 (José eligió B) |
| Color de personas y canales | seis tonos sólidos con blanco (`AV`) | pasteles en claro, apagados en oscuro, letras violetas: no se detectó en la primera auditoría; lo señaló José | igual desde el 16/12 |
| Logo de espacio sin foto | tinta del tema | violeta | igual desde el 16/12 |
| Canal en la cabecera | nombre sin «#», mismo color que en la lista | «# planta» y otro color | igual desde el 16/12 |


### Segunda pasada: las 45 pantallas del prototipo (16/12, 08:22)

José señaló la burbuja y las llamadas, que la primera pasada no comparó. Se capturaron las 45 pantallas de `out_o9/v5` en los dos
modos y se recorrió la app con el OTA 6387d598. Lo que todavía no es igual:

| Pantalla | Prototipo | App hoy | Estado |
| --- | --- | --- | --- |
| Hoja de espacios | «Espacios», filas en una tarjeta con línea y visto relleno | una tarjeta con borde por espacio, contorno violeta | corregido (lote 4) |
| Acciones rápidas (⚡) | título de 18 px en 800, filas en tarjeta, sin ✕ | rótulo en mayúsculas, ✕ y borde | corregido (lote 4) |
| Adjuntar | una tarjeta con ocho íconos de color sólido | secciones con rótulo violeta e íconos lila | corregido (lote 4) |
| Pendientes | rótulos grises, filas en una tarjeta, ícono cuadrado de color | rótulos violetas en mayúsculas, una tarjeta por fila | corregido (lote 4) |
| Hilos y Menciones | filas en una tarjeta, sin separación | una tarjeta por hilo, con más margen que el resto | corregido (lote 4) |
| Directorio | «N personas en…», filas por área con mensaje y llamada | bloque del espacio con «Invitar» y buscador con borde | corregido (lote 4) |
| Información del canal | cuatro acciones en una tarjeta, filas con valor | pestañas subrayadas y tarjetas sueltas | corregido (lote 4) |
| Menú ⋮ del chat | hoja con ícono por fila | menú flotante sin íconos | corregido (lote 4) |
| Llamadas (pestaña) | historial con Todas, Perdidas y Programadas | en la web sí; el APK no la tiene | corregido (lote 4) |
| Riel de la web (José 16/12) | fondo de la lista, línea fina, pestaña activa en píldora del acento | tinta violeta en claro | corregido (lote 4) |
| Íconos de Obrix en el escritorio (José 16/12) | el del riel y otro en la cabecera | el del riel y otro en la cabecera | diferencia justificada: José 16/12, «solo debe permanecer el del riel» |
| Íconos de Obrix en tablet (José 16/12) | el del riel y otro en la cabecera | el del riel y otro en la cabecera | diferencia justificada: José 16/12, «sí, quita también el doble ícono en tablet» (lote 5) |
| Interruptor en oscuro | perilla blanca sobre el acento | perilla negra, se perdía | corregido (lote 4) |
| Barra de escribir del hilo | igual a la del chat | otra barra | corregido (lote 4, `writingBar/`) |
| Preguntas y avisos (74 lugares) | el prototipo no los dibuja; su lenguaje es la tarjeta flotante `.sheet` | cuadro de Android con letras verdes; en la web, tres avisos del navegador | corregido (lote 5) |

No se compararon en el APK el selector de espacio, ⚡, Personal y el canal de cliente: la cabecera de Chats no respondía
al toque con los OTA 38d7e793 y a6f9f6af (lo arregla la sesión «fix-push-badge-header»). Visores y editor de sticker
quedaron sin pareja por falta de un mensaje de prueba con video o PDF.

### Lote 6: ingreso, deudas, pendientes y encuestas (16/12)

Comparado con el prototipo aprobado (`out_o9/v9`) en el emulador (teléfono vertical y girado, tableta en las dos
orientaciones) y en la web (teléfono y escritorio), en claro y oscuro, contra el servidor local de pruebas.

| Pantalla | Diferencia que queda | Por qué |
| --- | --- | --- |
| Ingreso | «Privacidad · Seguridad infantil» en lugar de «aceptas los Términos» | no existe una página de términos y Google Play pide esos dos enlaces |
| Crear espacio | «Unirme con código» arriba | ya estaba y no se pierde |
| Código sin conexión | «Intentar de nuevo» | el código sigue escrito; antes era el botón «Entrar» |
| Deudas | montos con coma («S/ 1,400.00») y el aviso con su hora | es el formato de los mensajes ya enviados |
| Chat de la deuda | «Movimientos» abre su página y el chat conserva los mensajes | el prototipo los juntaba y se perdía el chat |
| Alarma | «Posponer 5 min» | es el valor que ya tenía |
| Recordatorio | «30 min» en «Avisar antes»; la foto, solo desde un chat | son los que ya había |
| Encuesta anónima | cuántos votos lleva cada opción | ya se veía |

Este lote reemplaza los diseños `du-01` a `du-05` (deudas, 10/12): manda el prototipo del 16/12.
