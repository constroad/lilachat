# As-is · Chofer del despacho (Planta) e inicio y fin de tramos (Mapa)

> Fecha de corte: **26/12/2026**. Rama `feat/dispatch-driver-and-tramo-ends`. Prototipo aprobado por José el 26/12
> («Sí, implementa el prototipo»): https://claude.ai/artifact/9zRv84drbJWUyJxUKBpRft. Pantallas de Stitch
> `pm-01` a `pm-05` (`design/stitch/registro.jsonl`, `INVENTARIO.md` «Planta: chofer del despacho…»).
> Archivo propio porque `obra-canal-cliente-y-tutoriales.md` y `obra-mapa.md` están en el tope de 80 KB.

## 1. Chofer del despacho (pestaña «Planta» del canal de cliente)

Pedido de José (26/12): al tocar un despacho, ver el número y la licencia del chofer, listo para llamar o escribir
por WhatsApp.

- **Datos.** El detalle del servicio trae por despacho `driver_phone` y `driver_license` (agentes `2a0f724`; Portal
  los manda con la misma regla que `driver`, nunca en un grupo). `serviceDetailOf` los lee como `driverPhone` y
  `driverLicense`: texto recortado; vacío o no texto, no pasa.
- **Motor puro** `shared/src/driverContact.ts`: `driverContactOf` arma la tarjeta (nombre, iniciales, placa,
  celular, licencia, `callUrl`, `whatsappUrl`); `whatsappUrlOf` deja solo dígitos y antepone `51` a un celular
  peruano de 9 dígitos que empieza en 9 (`+51`, `0051` o `51` no se duplican; un número con `+` de otro país queda
  igual); un fijo (p. ej. `01 4567890`) llama pero no tiene WhatsApp; un «celular» sin dígitos cuenta como sin
  teléfono. `phoneLabelOf` muestra «+51 987 654 321». Sin nombre pero con teléfono, la tarjeta dice «Chofer».
- **Hoja del despacho** (`detailSheet` › `dispatchSheet`): `sheet.driver` con la tarjeta; «Chofer» sale de «Datos»
  (quedan Cantidad y Pedido). Un pedido, un informe o una cotización no tienen tarjeta.
- **UI** (APK `app/src/spaces/clients/DriverCard.tsx`, web `web/src/spaces/clients/DriverCardWeb.tsx`), entre los
  tiempos y «Documentos», en la misma columna que los papeles (pm-02): iniciales, nombre y «Unidad <placa>»;
  «Celular» con botón de copiar (APK `expo-clipboard`, web `copiarTexto`; dice «Copiado» 1,5 s); «Licencia»; y dos
  botones de 56 dp, «Llamar» (`tel:`) y «WhatsApp» (`wa.me`), el segundo solo si el número es celular.
- **Sin teléfono** (pm-03, apilado como en el prototipo): «Sin teléfono del chofer · Agrégalo en el despacho para
  poder llamarlo» y, si el despacho tiene página en Portal, «Abrir en el Portal». No hay botones falsos.
- Distinto del prototipo: debajo del nombre va «Unidad <placa>» (el prototipo decía la empresa de transporte, que el
  detalle no trae).
- Test ids: `ficha-chofer`, `chofer-nombre`, `chofer-celular`, `chofer-copiar`, `chofer-licencia`, `chofer-llamar`,
  `chofer-whatsapp`, `chofer-sin-telefono`, `chofer-portal`.
- Pruebas: `shared/src/driverContact.test.ts`, `serviceDetail.test.ts`, `serviceDetailSheet.test.ts`,
  `web/src/spaces/clients/RecordSheetWeb.test.tsx`.
