# As-is · Plataforma · Marca: Obrix

## 1. Qué es

El nombre visible y el logo de la app de chat de ConstRoad. Desde el **15/12/2026** se llama
**Obrix** (antes Lilachat). José eligió el nombre y el logo en el prototipo One UI
(`.stitch-work/out_o9/v5/index.html`, opción «Nombre: Obrix», color «Grafito + lila»).

**Fecha de corte:** 15/12/2026.

## 2. Qué hace hoy

### Logo

- **Una sola geometría** en `shared/src/marca.ts` (`LOGO`, `svgDelLogo`): una baldosa grafito de
  esquinas redondeadas con cuatro bloques; tres blancos y el de abajo a la derecha en el acento
  lila. El prototipo lo dibuja en 32 unidades (radio 10, bloques de 6 en 9 y 17); acá va en 1024.
- **Colores de los tokens**, sin hex sueltos: `logoTile` y `onLogoTile` en `shared/src/tokens.ts`
  (claro: baldosa grafito y bloques blancos; oscuro: baldosa clara y bloques casi negros) y el
  acento `primary` (claro) o `brandPrimary` (oscuro). El test `marca.test.ts` lo exige.
- `<Logo>` lo dibuja igual en el APK (`app/src/ui/Logo.tsx`) y en la web (`web/src/ui/Logo.tsx`).
- **Íconos generados, nunca a mano:** `npx tsx scripts/iconos-de-la-app.mts` escribe:
  - APK (`app/assets/`): `icon.png`, `android-icon-foreground.png` (solo bloques, en el 66 % central),
    `android-icon-background.png` (grafito liso), `android-icon-monochrome.png` (bloques blancos,
    para el ícono temático), `splash-icon.png`, `favicon.png`, `store-icon.png` (el que sube LilaStore)
    y `notification-icon.png`.
  - El ícono chico de las notificaciones de llamada, por densidad
    (`app/modules/llamada-entrante/android/src/main/res/drawable-*/notification_icon.png`).
  - Web (`web/public/icons/`): `icon-192.png`, `icon-512.png`, `maskable-512.png` y
    `apple-touch-icon.png` (a sangre) y la tarjeta al compartir `og-1200x630.png`.
- El ícono y el nombre del APK son **nativos**: una OTA no los cambia, hace falta un APK nuevo.

## 3. Lo que NO cambió con el nombre (y por qué)

Si cambia, se cortan las apps instaladas y las sesiones:

| Qué | Valor que se queda |
| --- | --- |
| Paquete Android | `com.lilachat.app` |
| `slug` de Expo | `lilachat` |
| Slug en LilaStore | `lilachat` |
| App en Torre | `chat` |
| Dominio | `lilachat.constroad.com` |
| OTA | `updates.url` = `https://lilachat.constroad.com/api/ota/manifest` |
| Cookies, storage keys, cabecera `x-lilachat-build`, paquete `@lilachat/shared` | Igual |

## 4. Pruebas

**Unit (shared):** `shared/src/marca.test.ts` (geometría del prototipo, colores de tokens, zona
segura del adaptativo, variante a sangre y monocroma).
