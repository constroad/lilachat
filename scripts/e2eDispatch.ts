/**
 * A made-up plant for the local E2E of «Despachos» (José 16/12): it answers `dispatch.requested` as agentes does
 * (contract of 16/12) and remembers what was done, so the screens can be walked whole. Nobody here is real.
 * Plates that make it misbehave: «MAL001» is refused, «LEN001» answers late (cut, then the same id brings it).
 */
type Raw = Record<string, unknown>;
type Company = { id: string; nombre: string; siglas: string; color: string };
const A: Company = { id: 'a'.repeat(24), nombre: 'Empresa A', siglas: 'EA', color: '#111113' };
const B: Company = { id: 'b'.repeat(24), nombre: 'Empresa B', siglas: 'EB', color: '#0f7a5c' };
const PICTURE = 'https://obrix.constroad.com/icons/icon-192.png';
export const DISPATCH_ITEM = { key: 'cola_de_despachos', name: 'Despachos', description: 'La cola de la planta, unidad por unidad' };
/** The only address the app and our server take for a file; the E2E turns it back to this machine. */
/** This host exists and answers 410: on the web send it to the hook first (wrap `window.fetch`; Playwright's route drops a kept file's body). */
export const QA_PORTAL = 'https://qa-portal.constroad.com';
export const EVIDENCE_PATH = '/api/public/plant-dispatch-evidence/';
const TICKET_MS = 30 * 60_000;
const MB = 1_048_576;

type File = { id: string; nombre: string; tipo: string; clase: string; tomadaEl: string; url: string; miniaturaUrl: string; descargaUrl: string; removed?: boolean };
type Unit = { id: string; order: 'p1' | 'p2'; number: number; state: 'pendiente' | 'progreso' | 'despachado'; truck: Raw | null; driver: Raw | null; temperature: number | null; source: string | null; left: string | null; siteless?: boolean; files: File[] };
const ORDERS = {
  p1: { company: A, cliente: 'Cliente de prueba', obra: 'Mantenimiento de la avenida Ejemplo, km 12+400, carril derecho', diseno: 'MAC-2', programadoM3: 60, m3: 15 },
  p2: { company: B, cliente: 'Otro cliente', obra: 'Jr. Ejemplo, cuadras 4 a 9', diseno: 'MAC-1', programadoM3: 50, m3: 25 },
} as const;
const truck = (id: string, placa: string, m3: number | null) => ({ id, placa, m3, cubicado: m3 !== null });
const fleet = [truck('t1', 'ABC-123', 15.42), truck('t2', 'XYZ-987', 16.8), truck('t3', 'F7Q-215', null)];
const drivers: Raw[] = [{ id: 'c1', nombre: 'Chofer de prueba', licenciaFinal: '3766', completo: true }, { id: 'c2', nombre: 'Luis Ejemplo', licenciaFinal: '0011', completo: false }];
const plants = [{ id: 'pl1', nombre: 'Planta de prueba' }, { id: 'pl2', nombre: 'Planta dos' }];
const unitOf = (id: string, order: Unit['order'], number: number, over: Partial<Unit> = {}): Unit => ({ id, order, number, state: 'pendiente', truck: null, driver: null, temperature: null, source: null, left: null, files: [], ...over });
const gone = (hour: string) => ({ state: 'despachado' as const, truck: fleet[0]!, driver: drivers[0]!, temperature: 146, source: 'foto', left: `${new Date().toISOString().slice(0, 10)}T${hour}:00.000Z`, files: [fileOf('evidencia', 'foto')] });
let made = 0;
function fileOf(clase: string, tipo: string): File {
  made += 1;
  return { id: `f${made}`, nombre: clase === 'termometro' ? 'Termómetro' : `Evidencia ${made}`, tipo, clase, tomadaEl: new Date().toISOString(), url: PICTURE, miniaturaUrl: PICTURE, descargaUrl: PICTURE };
}
const units: Unit[] = [unitOf('d1', 'p1', 1, gone('12:15')), unitOf('d2', 'p1', 2, gone('13:02')), unitOf('d3', 'p1', 3), unitOf('d4', 'p1', 4), unitOf('d5', 'p2', 1, { siteless: true }), unitOf('d6', 'p2', 2)];
let plantId = 'pl1';

const live = (unit: Unit) => unit.files.filter((file) => !file.removed);
function missingOf(unit: Unit): { campo: string; texto: string }[] {
  if (unit.state === 'despachado') return [];
  return [
    ...(unit.truck ? [] : [{ campo: 'unidadId', texto: 'Falta la unidad' }]),
    ...(unit.driver?.completo ? [] : [{ campo: 'choferId', texto: 'Falta el conductor' }]),
    ...(unit.temperature === null ? [{ campo: 'temperatura', texto: 'Falta la temperatura de salida' }] : []),
    ...(live(unit).length ? [] : [{ campo: 'evidencia', texto: 'Falta al menos una foto' }]),
  ];
}
function rowOf(unit: Unit): Raw {
  const { company, programadoM3: _planned, ...order } = ORDERS[unit.order];
  const mine = units.filter((one) => one.order === unit.order);
  return {
    id: unit.id, pedidoId: unit.order, empresa: company, ...order, unidad: unit.number, estado: unit.state, planta: plants.find((plant) => plant.id === plantId), sinSede: unit.siteless === true,
    volquete: unit.truck, chofer: unit.driver && { nombre: unit.driver.nombre, licenciaFinal: unit.driver.licenciaFinal, completo: unit.driver.completo }, temperatura: unit.temperature, temperaturaOrigen: unit.source, evidencias: live(unit).length,
    instruccion: unit.truck?.m3 ? 'menos 0.42 bachadas' : '', salida: unit.left, vale: unit.left ? `QA-${unit.id}` : null, falta: missingOf(unit), alTerminar: { vale: true, ultimaUnidad: mine.filter((one) => one.state !== 'despachado').length === 1 },
  };
}
function queueOf(fecha: unknown, only?: Unit): Raw {
  const rows = only ? [only] : units;
  const companies = [A, B].filter((company) => rows.some((unit) => ORDERS[unit.order].company === company));
  return {
    fecha: typeof fecha === 'string' ? fecha : new Date().toISOString().slice(0, 10),
    empresas: companies.map((company) => ({ ...company, produccion: PRODUCTION[company.id], tanques: company === A, puedeEscribir: true })),
    pedidos: (['p1', 'p2'] as const).map((id) => ({ id, empresaId: ORDERS[id].company.id, ...ORDERS[id], company: undefined, despachadoM3: units.filter((unit) => unit.order === id && unit.state === 'despachado').length * ORDERS[id].m3 })),
    despachos: rows.map(rowOf), ...(only ? { archivos: live(only).map(({ removed: _removed, ...file }) => file) } : {}),
  };
}
const PRODUCTION: Record<string, Raw> = { [A.id]: { estado: 'en_marcha', desde: new Date().toISOString(), por: 'Operador de prueba' }, [B.id]: { estado: 'sin_iniciar' } };
const refuse = (code: string, message: string, more: Raw = {}) => ({ error: 'refused', code, message, ...more });
const written = (unit: Unit) => ({ data: { despacho: rowOf(unit) } });

function prepare(unit: Unit, args: Raw): Raw {
  if (unit.state === 'pendiente') return refuse('sin_iniciar', 'Primero comienza el despacho.');
  if (args.unidadId) unit.truck = fleet.find((one) => one.id === args.unidadId) ?? null;
  if (args.choferId) unit.driver = drivers.find((one) => one.id === args.choferId) ?? null;
  if (args.chofer) {
    const { nombre, licencia } = args.chofer as Record<string, string>;
    unit.driver = { id: `c${drivers.length + 1}`, nombre, licenciaFinal: licencia!.slice(-4), completo: true };
    drivers.push(unit.driver);
  }
  if (typeof args.temperatura === 'number') Object.assign(unit, { temperature: args.temperatura, source: args.temperaturaOrigen });
  if (args.plantaId) plantId = String(args.plantaId);
  return written(unit);
}
function emergency(unit: Unit, plate: string): Raw {
  if (plate === 'MAL-001') return refuse('dato_invalido', 'Esa placa no se puede registrar.', { campo: 'placa' });
  unit.truck = truck(`t${fleet.length + 1}`, plate, null);
  fleet.push(unit.truck as (typeof fleet)[number]);
  return written(unit);
}
function finish(unit: Unit): Raw {
  if (unit.state === 'despachado') return { ...written(unit), code: 'ya_terminado' };
  const falta = missingOf(unit);
  if (falta.length) return refuse('falta_para_salir', falta.map((one) => one.texto).join('. '), { falta });
  Object.assign(unit, { state: 'despachado', left: new Date().toISOString() });
  return written(unit);
}
function changeFile(args: Raw): Raw {
  const file = [...units.flatMap((unit) => unit.files), ...labFiles].find((one) => one.id === args.archivoId);
  if (!file) return refuse('no_existe', 'Ese archivo ya no existe.');
  if (args.accion === 'renombrar') file.nombre = String(args.nombre);
  else file.removed = args.accion === 'quitar';
  return { data: { archivoId: file.id } };
}
const ticketOf = (unit: Unit, clase: unknown) => ({ url: `${QA_PORTAL}${EVIDENCE_PATH}${unit.id}.${clase === 'termometro' ? 'termometro' : 'evidencia'}`, method: 'POST', fields: {}, fileField: 'file', expiresAt: new Date(Date.now() + TICKET_MS).toISOString(), maxBytes: 50 * MB, maxSeconds: 60, mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'] });

type Asked = { tool: string; args: Raw; request_id: string; done_at?: string; access?: { shortcut?: string; expires_at?: string } };
const done = new Map<string, { args: string; reply: Raw }>();
const late = new Set<string>();

/** One signed call of Obrix's server. */
export function dispatchReply(asked: Asked): { status: number; body: Raw } {
  if (asked.access?.shortcut !== DISPATCH_ITEM.key || !(Date.parse(asked.access.expires_at ?? '') > Date.now())) return { status: 403, body: refuse('dispatch_access_required', 'Sin acceso.') };
  const seen = done.get(asked.request_id);
  if (seen && seen.args !== JSON.stringify(asked.args)) return { status: 409, body: refuse('request_id_reused', 'x') };
  if (seen) return { status: 200, body: { data: null, repeated: true } };
  const { tool, args } = asked;
  const unit = units.find((one) => one.id === args.despachoId);
  if (args.despachoId && !unit) return { status: 422, body: refuse('no_existe', 'Ese despacho no existe.') };
  const reply = run(tool, args, unit);
  // To check that what waited without signal arrives once and with its own hour.
  if (tool !== 'cola_de_despachos' && tool !== 'opciones_de_despacho') console.log(`[e2e-dispatch] ${new Date().toISOString()} ${tool} ${asked.request_id.slice(0, 8)} done_at=${asked.done_at ?? '-'} ${reply.error ? 'refused' : 'ok'}`);
  if (reply.error) return { status: 422, body: reply };
  if (tool !== 'cola_de_despachos') done.set(asked.request_id, { args: JSON.stringify(args), reply });
  // Saved, but its answer is lost on the way: the same id must find it.
  if (args.placa === 'LEN-001' && !late.has(asked.request_id)) return late.add(asked.request_id), { status: 502, body: refuse('product_failed', 'x') };
  return { status: 200, body: reply };
}
/* The second batch: laboratory, production, tanks and the closing. Nobody is told anything. */
const labFiles: (File & { orders: string[] })[] = [];
const TANK = { id: 'tk1', nombre: 'Tanque 1', capacidadGal: 9000, nivelCm: 112, galones: 5400, utilizablesGal: 4100, contenido: 'pen' };
const DIESEL = { id: 'tk2', nombre: 'Diésel', capacidadGal: 3000, nivelCm: 60, galones: 1200, utilizablesGal: null, contenido: 'petroleum', color: '#E24B4A' };
const KG_PER_GALLON = 16.64 / 5400;
const GALLONS_PER_CM = 5400 / 112;
function labDay(fecha: unknown): Raw {
  return {
    fecha: typeof fecha === 'string' ? fecha : new Date().toISOString().slice(0, 10), empresas: [A, B].map((company) => ({ ...company, puedeEscribir: true })),
    pedidos: (['p1', 'p2'] as const).map((id) => ({ id, empresaId: ORDERS[id].company.id, ...ORDERS[id], company: undefined, despachadoM3: 0, archivos: labFiles.filter((file) => !file.removed && file.orders.includes(id)).map(({ orders: _orders, removed: _removed, clase: _clase, ...file }) => file) })),
  };
}
function produce({ empresaId, accion, fotoUrl }: Raw): Raw {
  const now = PRODUCTION[String(empresaId)];
  if (!now) return refuse('no_existe', 'Esa empresa no existe.');
  const [next, code] = accion === 'comenzar' ? ['en_marcha', 'ya_iniciado'] : ['terminada', 'ya_terminado'];
  if (accion === 'comenzar' && !String(fotoUrl).includes('/api/bots/files/')) return refuse('falta_foto', 'Falta la foto del inicio.');
  if (now.estado === next) return { data: { produccion: now }, code };
  Object.assign(now, { estado: next, desde: new Date().toISOString(), por: 'José QA' });
  return { data: { produccion: now } };
}
function additive({ tanqueId, nivelCm }: Raw): Raw {
  if (!tanqueId) return { data: { tanques: [TANK, DIESEL] } };
  if (Number(nivelCm) > 300) return refuse('dato_invalido', 'Ese nivel no cabe en el tanque.', { campo: 'nivelCm' });
  const galones = Math.round(Number(nivelCm) * GALLONS_PER_CM);
  return { data: { tanque: { id: TANK.id, nombre: TANK.nombre }, nivelCm, galones, aditivoKg: Math.round(galones * KG_PER_GALLON * 100) / 100 } };
}
const labTicket = (orders: unknown) => ({ ...ticketOf(units[0]!, 'evidencia'), url: `${QA_PORTAL}${EVIDENCE_PATH}lab-${(orders as string[]).join('-')}.laboratorio` });
const PLANT_TOOLS: Record<string, (args: Raw) => Raw> = {
  fotos_de_laboratorio: (args) => ({ data: labDay(args.fecha) }),
  subir_foto_de_laboratorio: (args) => ({ data: { upload: labTicket(args.pedidoIds) } }),
  produccion_de_planta: produce, aditivo_de_tanque: additive, avisar_aditivo_de_tanque: additive,
  cerrar_informe_de_planta: () => refuse('sin_informe', 'Ese pedido no tiene un informe de planta que cerrar.'),
};

function run(tool: string, args: Raw, unit: Unit | undefined): Raw {
  if (PLANT_TOOLS[tool]) return PLANT_TOOLS[tool](args);
  if (tool === 'cola_de_despachos') return { data: queueOf(args.fecha, unit) };
  if (tool === 'cambiar_archivo_de_despacho') return changeFile(args);
  if (!unit) return refuse('tool_unavailable', 'x');
  if (tool === 'opciones_de_despacho') return { data: { volquetes: fleet, choferes: drivers, plantas: plants } };
  if (tool === 'subir_evidencia_de_despacho') return { data: { upload: ticketOf(unit, args.clase) } };
  if (tool === 'iniciar_despacho') return Object.assign(unit, { state: 'progreso' }), written(unit);
  if (tool === 'preparar_despacho') return prepare(unit, args);
  if (tool === 'registrar_unidad_de_emergencia') return emergency(unit, String(args.placa));
  if (tool === 'terminar_despacho') return finish(unit);
  if (tool === 'cancelar_despacho') return Object.assign(unit, { state: 'pendiente', truck: null, driver: null, temperature: null, source: null }), written(unit);
  return refuse('tool_unavailable', 'x');
}

/** A file that reached the ticket's address; the same key keeps one. */
const landed = new Set<string>();
export function receiveEvidence(url: string, body: string): boolean {
  const [id, clase = 'evidencia'] = (url.split(EVIDENCE_PATH)[1] ?? '').split('.');
  const unit = units.find((one) => one.id === id);
  const key = /name="clientUploadId"(?:\r\n[^\r]+)*\r\n\r\n([^\r]+)/.exec(body)?.[1] ?? '';
  if (id?.startsWith('lab-') && key) {
    if (!landed.has(key)) labFiles.push({ ...fileOf(clase, /Content-Type: video\//i.test(body) ? 'video' : 'foto'), orders: id.split('-').slice(1) });
    landed.add(key);
    return true;
  }
  if (!unit || !key) return false;
  // The moment goes in the name, and Portal keeps it.
  const kept = /filename="([^"]+)"/.exec(body)?.[1];
  if (!landed.has(key)) unit.files.push({ ...fileOf(clase, /Content-Type: video\//i.test(body) ? 'video' : 'foto'), ...(kept && clase !== 'termometro' ? { nombre: kept } : {}) });
  landed.add(key);
  return true;
}
