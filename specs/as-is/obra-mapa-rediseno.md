# Mapa de la obra: rediseño del prototipo (José 30/12)

> AS-IS. El prototipo que José aprobó el 30/12/2026 («ok implementa el prototipo en el APK y la web»):
> https://claude.ai/artifact/KToiaBzbGHLPuGR1i8CQx2 (One UI, teléfono, tablet y escritorio). Este archivo dice qué
> de ese prototipo ya está en la app y qué falta. El mapa de antes sigue en `obra-mapa.md` (lleno: no crece),
> las etapas y «Capas» en `obra-mapa-etapas-y-capas.md`, «Seguirme» y el mapa sin señal en `obra-mapa-campo.md`.

## Hecho

### Gibas, buzones y postes con su icono (30/12)

José: «por qué no se ven los iconos del toolbar, veo un chip y letra, no debería ser así». Cada elemento del
croquis de Portal se dibuja como en Portal: ficha blanca de 27 px con aro de su color y, adentro, su glifo en ese
color (antes, un punto). Los glifos son los trazos de Portal (`MAP_MARK_ELEMENT_GLYPHS`): la giba es el rombo de
advertencia MTC P-33 con el perfil del rompemuelle, el buzón un círculo con cruz, la bocacalle la T con sus
esquinas redondeadas, etc.

- `shared/src/workMapMarks.ts`: `markGlyphPath`, `markIconId` (`mark-<tipo>`; uno desconocido es `mark-otro`),
  `markGlyphSvg(tipo, px)` y `MARK_GLYPH_LAYOUT` (capa de símbolos, `icon-size` 0,36 sobre imágenes de 48 px).
  Cada punto de `mapMarkCollection` lleva `icon`. Test en `workMapMarks.test.ts`.
- APK: `scripts/mark-glyphs.mts` hace los PNG de `app/assets/map/marks/` con el SVG de `markGlyphSvg` (sharp de
  Portal, como `iconos-de-la-app.mts`); `WorkMapSurface` los registra en `<Images>` junto a los de fotos.
- Web: `web/src/spaces/clients/workMap/markGlyphsWeb.ts` decodifica el SVG una vez por página y lo agrega al mapa;
  al cambiar de tema el estilo se rehace y `styleimagemissing` los vuelve a poner.

### Tarjeta de abajo: carrusel de trabajos (30/12)

José: «no es intuitivo cambiar entre partidas o trabajos como imprimación, asfalto, fresado; tengo que dar click al
botón cambiar». Los chips de trabajo de arriba se van; la tarjeta de abajo es un carrusel con una tarjeta por
trabajo (nombre, «20 169 de 20 383 m²», % y barra en su color). En el teléfono se desliza (encaja una por vez y la
siguiente asoma), con ‹ › y puntos, y dice «Trabajo 1 de 2 · desliza para cambiar»; la que queda a la vista pinta el
mapa. En tablet y escritorio (panel al costado) es una lista: un toque elige, la elegida con borde de marca. Debajo,
las dos acciones del día: «Recorrer obra» (José 30/12: «modo campo» no decía que es el recorrido tipo Google
Earth; icono de pasos; por ahora abre el mapa a pantalla completa con «Seguirme») y «Registrar
avance» (el mismo flujo de antes; el «⋯» no lo repite). Un trabajo sin calles (Movilización) no tiene tarjeta.

- `shared/src/workCarousel.ts`: `workCarouselOf`, `carouselHeader`, `carouselNext`, `CARD_ACTIONS`. Test al lado.
- APK `WorkCarousel.tsx` (FlatList con `snapToInterval`, `CardActions`, `useWorkCards`); `LayerSheet` recibe
  `carousel` y `actions`; `WorkMapBoard` ya no pasa `LayerChips` a `MapTop` cuando hay carrusel.
- Web `WorkCarousel.tsx` (scroll-snap) con su test; mismos cambios en `LayerSheet` y `WorkMapBoard`.
- testID: `mapa-carrusel`, `mapa-carrusel-titulo`, `mapa-carrusel-tira`, `mapa-tarjeta-<id>`, `mapa-carrusel-anterior|siguiente`,
  `mapa-recorrer`; «Registrar avance» sigue siendo `capa-registrar`. «Seguirme» usa la mira de «Mi ubicación»
  (antes una flecha, que José leyó como puntero o «compartir»), en el APK y en la web.
- Probado en la web contra el arnés con el mapa real de COPSAC (Chrome, 412 px y ancho): en el teléfono la flecha
  pasa a «Trabajo 2 de 2» y la tira se desliza; en ancho, lista a la derecha. El APK falta en el emulador.

## Falta (orden de trabajo)

1. Probar el carrusel en el emulador (teléfono y tablet) con `map-card.yaml`.
2. «Recorrido» (lo que abre «Recorrer obra») a pantalla completa: «Seguirme», chip de tramo y progresiva, mapa sin señal y «Marcar aquí».
3. «Registrar avance» en 4 pasos.
4. «+ Etapa» y hoja «Etapas»; «Editar» y «+ Nuevo tramo» en «Tramos» (enlaces de Google Maps, tocar o caminar).
5. «Editar mapa» con su barra de herramientas.
