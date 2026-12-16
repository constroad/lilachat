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
| Burbuja propia | tinta (negro o blanco) | violeta | diferencia justificada: José 18/10 y 25/11 (`shared/src/tema.test.ts`, «colores del chat») |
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

No se compararon en el APK el selector de espacio, ⚡, Personal y el canal de cliente: la cabecera de Chats no respondía
al toque con los OTA 38d7e793 y a6f9f6af (lo arregla la sesión «fix-push-badge-header»). Visores y editor de sticker
quedaron sin pareja por falta de un mensaje de prueba con video o PDF.
