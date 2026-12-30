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

## Falta (orden de trabajo)

1. Tarjeta de abajo: carrusel de trabajos (deslizar o ‹ ›) con «Modo campo» y «Registrar avance»; en tablet y
   escritorio, panel a la derecha.
2. «Modo campo» a pantalla completa: «Seguirme», chip de tramo y progresiva, mapa sin señal y «Marcar aquí».
3. «Registrar avance» en 4 pasos.
4. «+ Etapa» y hoja «Etapas»; «Editar» y «+ Nuevo tramo» en «Tramos» (enlaces de Google Maps, tocar o caminar).
5. «Editar mapa» con su barra de herramientas.
