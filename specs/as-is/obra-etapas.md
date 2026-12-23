# As-is · Etapas de la obra desde el campo (dentro de «Mapa» › «Etapas» de un servicio)

> Fecha de corte: **23/12/2026** (pedido de José del mismo día). Contrato con Portal: sesión «Etapas, avance
> por partida y mapa del informe del cliente» y su prototipo «Etapas de obra · prototipo», pestaña «Obrix · campo».

## 1. Qué es

En la obra, un miembro del canal elige una etapa del servicio, fija con el GPS del teléfono dónde **empieza**
y, después de caminarla, dónde **termina**. Portal traza la vía entre los dos puntos como la calle de la etapa.
Luego marca cuánto de cada partida de m² está hecho en esa etapa. Los datos viven en Portal; Obrix no guarda
etapas propias (solo una copia para ver sin señal).

## 2. Qué hace hoy

- **Dentro del mapa, no en una pestaña propia** (José 23/12: «es lo mismo, vamos a definir inicio y fin de la
  obra»). En «Mapa» › «⋯» › «Etapas» (la hoja «Partir la obra»), arriba, el botón «Fijar inicio y fin con GPS»
  (`etapas-gps-abrir`) cambia la hoja a esta pantalla; «Volver a las etapas» (`etapas-gps-volver`) regresa a las
  tarjetas. Ese «volver» está solo en la lista (`StageEndsExit`); dentro de una etapa queda únicamente «Etapas», para que
  nunca haya dos «volver» juntos (E2E del APK, 23/12). El servicio la entrega por `StageEndsSlot` (`clients/stages/stageEndsSlot.tsx`): APK en
  `ServiceDetailView` → `WorkLayersSheet`, web en `MapWorkspace` → `WorkLayers`. Sin pestaña «Etapas» en `serviceTabs`.
- **Lista**: cada etapa con «812 m · Imprimación 50 % · Carpeta 0 %», o «Sin inicio ni fin», «Inicio fijado · falta
  el fin», «Inicio y fin fijados · se traza con señal». Abajo, «Nueva etapa»: nace como «Etapa N» (el número
  siguiente al mayor «Etapa N»), sin escribir nada, y existe en Portal cuando se fija su inicio.
- **Una etapa a la vez, una sola acción visible** (`stageStepOf`): «Fijar el inicio aquí» → «Fijar el fin aquí» →
  «Marcar avance de la etapa». Con los dos extremos guardados en el teléfono y sin trazar, dice que se traza sola
  con señal. En «⋯» (etapa trazada): «Mover el inicio aquí» y «Mover el fin aquí».
- **GPS automático y visible**: «Tu ubicación ±6 m» se actualiza mientras la pantalla está abierta (APK
  `watchPositionAsync`, web `geolocation.watchPosition`), y la tarjeta dice «Inicio: fijado ±6 m · Fin: falta».
  Sin permiso o con más de ±500 m (Portal lo rechaza) el botón queda apagado y dice por qué.
- **Marcar avance**: partida (las de m² que Portal manda en la etapa, con su % actual) y cuánto: 25 %, 50 %, 75 % o
  «Toda la etapa». La fecha es el día de Lima del toque. Marcar otra vez la misma partida reemplaza, no suma.
  Sin informe de respaldo desde el campo (lo pone la oficina en Portal).
- **Sin ancho no hay avance**: una etapa trazada sin `anchoM` dice «Falta el ancho de la vía de la etapa: la oficina
  lo pone en Portal.» y el botón queda apagado (`progressProblemOf`); Portal rechazaría la marca con 409.
- **Extremo ya guardado que Portal todavía no lista** (`withLandedEnds`): hasta que `sinTrazar` traiga `inicio`/`fin`,
  el teléfono recuerda los extremos que llegaron (APK en disco, `<espacio>:site-stages-landed:<servicio>`, hasta 20;
  web en memoria) y los pone solo donde Portal no dice nada. Así, al volver, la etapa pide el fin y no otra vez el inicio.
- Una respuesta de la lista sin `data` (agentes no la entrega) se lee como fallo, nunca como «sin etapas».

### APK (`app/src/spaces/clients/stages/`)

- `SiteStagesPanel.tsx` (lista, etapa, hoja de avance y «⋯»), `useSiteStages.ts`, `useLiveFix.ts`, `stageJobs.ts`.
- **Sin señal**: toda escritura va por la cola de campo (`stage_write`), con señal o sin ella; lo encolado se
  ve al instante sobre la lista (`withQueuedStageWrites`, «· en cola»). Una etapa nacida sin señal se encuentra
  después por su nombre. La lista se guarda en el disco del espacio (`<espacio>:site-stages:<servicio>`) y sin
  señal (o si Portal no responde) se ve con «No se pudieron cargar las etapas: se ve lo guardado en el teléfono.» y «Reintentar». Al llegar un trabajo, se pide de nuevo.
- El manejador de la cola se registra en `App.tsx` y en `sync/drainInBackground.ts` (sale también con la app cerrada).

### Web/PWA (`web/src/spaces/clients/stages/`)

- `SiteStagesWeb.tsx`, `useSiteStagesWeb.ts`. Misma pantalla; cada escritura se manda en el acto por la misma
  puerta del mapa (la web no tiene cola de campo) y la lista se pide de nuevo. Si falla, dice el motivo.

### Server (`server/src/bots/siteStageForms.ts`)

Por `POST …/services/:serviceId/reports/forms` (la puerta de los informes y del mapa), formularios sin campos:

| Kind | Herramienta de Portal | Contexto |
| --- | --- | --- |
| `work_stages` | `etapas_de_obra` | `servicioId` |
| `work_stage_ends` (`stage_id?`, `name`, `start` o `end` con `lat`, `lng`, `precision_m?`) | `fijar_extremos_de_etapa` | `servicioId`, `etapaId` o `nombre`, `inicio` o `fin` `{lat, lng, precisionM?}` |
| `work_stage_progress` (`stage_id`, `partida_id`, `pct` 0–100, `date` AAAA-MM-DD) | `marcar_avance_de_etapa` | `servicioId`, `etapaId`, `partidaId`, `porcentaje`, `fecha` |

Un solo extremo por envío; fuera de contrato es 400. El `entry_id` del teléfono no viaja a Portal (sus esquemas son estrictos).

### Shared (`shared/src/stageEnds.ts`)

Motor puro con test: lee `{ etapas, sinTrazar }` (`workStagesOf`), el paso siguiente, el nombre nuevo, la línea del
GPS, los pedidos, la proyección de lo encolado y los textos. `workStages.ts` es otro módulo (las etapas del plan de trabajo).

### Lo que depende de otros sistemas

- **Portal** guarda y valida todo, traza la vía (OSRM) y calcula m² y %. `sinTrazar` debe traer el `inicio` ya fijado
  (pedido a Portal el 23/12) para que, al volver a abrir, se vea «falta el fin».
- **Agentes**: las tres herramientas deben estar en `WORK_MAP_WRITES` de agentes (`core/notices/work-map.ts`: servicio forzado y `data` de vuelta; es del repo de agentes, no de Portal) y
  **José las aprueba** en agentes.constroad.com/monitor/herramientas. Mientras no estén aprobadas, la lista dice
  «No se pudieron cargar las etapas» y la cola reintenta sola cada 10 min.

## 3. Diferencias APK vs web

El APK encola (funciona sin señal); la web manda en el acto. La web lleva el avance en un panel bajo la etapa; el APK, en una hoja.

## 4. Historia

- **23/12/2026** · Nace (APK y web en el mismo lote).

## 5. Pendientes

- Mapa de la etapa con su trazo en la pantalla del campo (el prototipo lo muestra; Portal no manda la línea en `etapas_de_obra`).
- Elegir el informe que respalda el avance desde el campo.

## 6. Pruebas

- `shared/src/stageEnds.test.ts` (20), `server/src/bots/siteStageForms.test.ts` (7), `web/src/spaces/clients/stages/SiteStagesWeb.test.tsx` (2).
