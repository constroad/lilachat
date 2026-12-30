/**
 * «Planta» and «Mapa» of a client's service in the local E2E (José 26/12, prototype pm-01…pm-05):
 * `E2E_PLANTA=1 npx tsx scripts/e2e-dali.ts` puts a client's channel with one service, «Aucallama QA», and answers
 * as Portal and agentes do: its detail with an order and two dispatches (one driver with phone and license, one
 * without phone), the service's link, and the work map behind that link with two tramos that meet (0+702).
 * Everybody and everything is made up; nothing leaves this machine (`e2eDispatchFetch.mjs` sends Portal here).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

type Raw = Record<string, unknown>;
type Post = (path: string, body: unknown, method?: string) => Promise<unknown>;

export const PLANTA_ON = process.env.E2E_PLANTA === '1';
export const PLANTA_CLIENT = '64b7f0c2a1b2c3d4e5f60a01';
export const PLANTA_SERVICE = '64b7f0c2a1b2c3d4e5f60a18';
const SERVICE_NAME = 'Aucallama QA';
const LINK_TOKEN = 'qa-planta-aucallama-0001';
const SERVICE_LINK_ACTION = 'crear_enlace_de_servicio';
/** Portal's public path for a service's work map, as `workMapRequest` builds it; the server's fetch sends it here. */
export const CLIENT_PORTAL_PATH = '/api/public/client-portal/services/';
const PDF_URL = 'https://cdn.jsdelivr.net/gh/mozilla/pdf.js@v4.0.379/web/compressed.tracemonkey-pldi-09.pdf';

export const PLANTA_SHORTCUTS = PLANTA_ON ? [{ key: SERVICE_LINK_ACTION, name: 'Crear enlace del servicio', description: 'El enlace del servicio para el cliente' }] : [];

const ORDER = { id: 'o-qa-planta-1', date: '2026-12-26', product: 'MAC-2', quantity: 75, unit: 'm³', status_label: 'Despachado', tone: 'ok' };
const DISPATCHES: Raw[] = [
  { id: 'd-qa-planta-1', order_id: ORDER.id, plate: 'T2T-809', driver: 'Julio Quispe Huamán', driver_phone: '987 654 321', driver_license: 'Q12345678 · A-IIIb', at: '2026-12-26T06:45:00.000Z', arrived_at: '2026-12-26T08:20:00.000Z', quantity: 25, unit: 'm³', status_label: 'Entregado', tone: 'ok', vale_url: PDF_URL },
  { id: 'd-qa-planta-2', order_id: ORDER.id, plate: 'C9R-753', driver: 'Rosa Mendoza Ccori', driver_license: 'Q87654321 · A-IIIc', at: '2026-12-26T09:00:00.000Z', quantity: 25, unit: 'm³', status_label: 'En camino', tone: 'info', url: 'https://qa-portal.constroad.com/admin/despachos/d-qa-planta-2' },
];

/**
 * `E2E_PLANTA_STAGES=1` (José 30/12, the stage chips and the tramo select): «Etapa 1» holds both tramos and
 * «Etapa 2» none yet, so the map shows «Todas · Etapa 1 · Etapa 2», «Todos los tramos» and the empty stage's note.
 */
const STAGES = process.env.E2E_PLANTA_STAGES === '1' ? [{ _id: 'et-qa-1', name: 'Etapa 1', order: 1 }, { _id: 'et-qa-2', name: 'Etapa 2', order: 2 }] : [];

/** Two tramos of one road that meet: «Tramo 1» 702 m east, «Tramo 2» 911 m south from its end. */
const JOINT = { lat: -11.56, lng: -77.233_563 };
const WORK_STREETS = {
  streets: [
    { _id: 'st-qa-tramo-1', name: 'Tramo 1', geometry: [{ lat: -11.56, lng: -77.24 }, { lat: -11.56, lng: -77.2368 }, JOINT], lengthM: 702, widthM: 6 },
    { _id: 'st-qa-tramo-2', name: 'Tramo 2', geometry: [JOINT, { lat: -11.568_193, lng: -77.233_563 }], lengthM: 911, widthM: 6 },
  ],
  scopes: [
    { _id: 'sc-qa-1', streetId: 'st-qa-tramo-1', fromM: 0, toM: 702, tagIds: ['imp'], partidaIds: [], stageId: 'et-qa-1' },
    { _id: 'sc-qa-2', streetId: 'st-qa-tramo-2', fromM: 0, toM: 911, tagIds: ['imp'], partidaIds: [], stageId: 'et-qa-1' },
  ],
  progress: [
    { streetId: 'st-qa-tramo-1', tagId: 'imp', fromM: 0, toM: 702, date: '2026-12-20' },
    { streetId: 'st-qa-tramo-2', tagId: 'imp', fromM: 0, toM: 455, date: '2026-12-22' },
  ],
  tags: [{ _id: 'imp', name: 'Imprimación asfáltica', color: '#2563eb', order: 1 }],
  stages: STAGES,
};

/**
 * `E2E_PLANTA_MAP=<folder>` (José 30/12, the field map with no signal): the service's map is a real one read from
 * Portal into a folder OUTSIDE the repo — `workStreets.json` (as `loadClientWorkStreets` gives it), and optionally
 * `marks.json` (the drawings) and `partidas.json` (`[{ _id, description }]`). Nothing of it is committed.
 */
const PLANTA_MAP_DIR = process.env.E2E_PLANTA_MAP;
const readJson = (file: string): unknown => {
  try {
    return JSON.parse(readFileSync(path.join(PLANTA_MAP_DIR ?? '', file), 'utf8'));
  } catch {
    return undefined;
  }
};
const portalDetail = (): Raw => (PLANTA_MAP_DIR ? { workStreets: readJson('workStreets.json'), workMapMarks: readJson('marks.json') ?? [], partidas: readJson('partidas.json') ?? [] } : { workStreets: WORK_STREETS });

const serviceDetail = (): Raw => ({ service: { id: PLANTA_SERVICE, name: SERVICE_NAME, status: 'in_progress', has_map: true }, orders: [ORDER], dispatches: DISPATCHES, reports: [] });
const serviceLink = (): Raw => ({ response_type: 'ephemeral', text: 'Enlace del servicio listo.', shareable: false, card: { title: 'Enlace del servicio', link: { label: 'Abrir', url: `https://constroad.com/public/service-report/${LINK_TOKEN}`, style: 'button' } } });

/** The answer to an event of this client, or null when the event is not one of them. */
export function plantaAnswer(type: string | undefined, data: Raw | undefined): Raw | null {
  if (!PLANTA_ON || !data) return null;
  if (type === 'client.service.requested' && data.service_id === PLANTA_SERVICE) return serviceDetail();
  if (type === 'form.submitted' && data.form_id === SERVICE_LINK_ACTION) return serviceLink();
  return null;
}

/** Portal's public detail of the service behind its link (`GET /api/public/client-portal/services/:id?token=`); null otherwise. */
export function plantaPortalAnswer(url: string | undefined): Raw | null {
  if (!PLANTA_ON || !url?.startsWith(`${CLIENT_PORTAL_PATH}${PLANTA_SERVICE}`)) return null;
  return new URL(url, 'http://stub').searchParams.get('token') === LINK_TOKEN ? { detail: portalDetail() } : null;
}

/** The client's channel as Portal opens it, with its one service. */
export async function seedPlantaClient(post: Post): Promise<void> {
  if (!PLANTA_ON) return;
  await post(`/bots/clients/${PLANTA_CLIENT}`, { name: 'CORPORACIÓN QA-PLANTA', last_activity_at: new Date().toISOString(), last_order_at: null, services: [{ id: PLANTA_SERVICE, name: SERVICE_NAME, status: 'in_progress' }] }, 'PUT');
}
