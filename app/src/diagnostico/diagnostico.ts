import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Updates from 'expo-updates';
import { HEARTBEAT_EVERY_MS, LONG_STALL_MS, heartbeatOf, reportVersion, stallMessage, uncleanExitMessage } from './exitWatch';
import { agregar, entradaDeError, esEntrada, MAX_ENTRADAS, tocaEnviar, type EntradaDiagnostico } from './motor';
import { withoutSent } from './motor';
import { backgroundMsAt, enterBackground, enterForeground, honestDuration, ledgerAtStart } from './motor';

/**
 * Diagnóstico a LilaStore (rn-app-loop §10; patrón de Lilafotos): errores y
 * tiempos de ESTE teléfono en un buffer rotativo, que se sube solo como un
 * crash-reporter. Nada personal: ni tokens, ni teléfonos, ni mensajes.
 *
 * Existe para MEDIR la fluidez (spec §45, FL0): sin cifras, «se siente lenta»
 * solo se puede creer, no comparar antes y después.
 */
const CLAVE = 'lilachat.diagnostico';
const CLAVE_INSTALL = 'lilachat.diagnostico.install';
/** What the store has not accepted yet (12/12): the log stays whole on the phone, but each entry goes up once. */
const PENDING_KEY = 'lilachat.diagnostico.pendientes';
/** The last run's heartbeat (José 31/12): unclean at launch means it died in front of her. */
const HEARTBEAT_KEY = 'lilachat.diagnostico.heartbeat';
const TIENDA = 'https://lilastore.constroad.com';
/** El slug de la app en LilaStore = el de `app.json`. */
const SLUG = 'lilachat';
const PAUSA_DE_GUARDADO_MS = 400;
const PLAZO_DE_ENVIO_MS = 12_000;

let buffer: EntradaDiagnostico[] = [];
let pending: EntradaDiagnostico[] = [];
let cargado = false;

async function asegurarCargado(): Promise<void> {
  if (cargado) return;
  cargado = true;
  try {
    const crudo = await AsyncStorage.getItem(CLAVE);
    const leido: unknown = crudo ? JSON.parse(crudo) : null;
    if (Array.isArray(leido)) buffer = leido.filter(esEntrada).slice(-MAX_ENTRADAS);
    const stored: unknown = JSON.parse((await AsyncStorage.getItem(PENDING_KEY)) ?? '[]');
    if (Array.isArray(stored)) pending = stored.filter(esEntrada).slice(-MAX_ENTRADAS);
  } catch {
    // Un log corrupto no puede tumbar la app: arranca vacío.
  }
}

let guardando: Promise<void> | null = null;
/** Se agrupa: no se escribe en disco en cada evento. */
function persistir(): void {
  if (guardando) return;
  guardando = (async () => {
    await new Promise((resolver) => setTimeout(resolver, PAUSA_DE_GUARDADO_MS));
    const copia = buffer;
    const queued = pending;
    guardando = null;
    await AsyncStorage.multiSet([[CLAVE, JSON.stringify(copia)], [PENDING_KEY, JSON.stringify(queued)]]).catch(() => undefined);
  })();
}

export async function registrarError(valor: unknown, origen?: string): Promise<void> {
  await asegurarCargado();
  record(entradaDeError(valor, origen));
}

export async function registrarPerf(op: string, ms: number, extra?: Record<string, number>): Promise<void> {
  await asegurarCargado();
  record({ tipo: 'perf', cuando: Date.now(), op, ms: Math.round(ms), ...(extra ? { extra } : {}) });
}

function record(entry: EntradaDiagnostico): void {
  buffer = agregar(buffer, entry);
  pending = agregar(pending, entry);
  persistir();
}

/** Cronómetro de una operación async: anota cuánto tardó, pase lo que pase. */
export async function medir<T>(op: string, tarea: () => Promise<T>, extra?: Record<string, number>): Promise<T> {
  const inicio = Date.now();
  try {
    return await tarea();
  } finally {
    void registrarPerf(op, Date.now() - inicio, extra);
  }
}

type ManejadorGlobal = (error: unknown, fatal?: boolean) => void;
type UtilidadesDeError = { getGlobalHandler?: () => ManejadorGlobal; setGlobalHandler?: (h: ManejadorGlobal) => void };

/**
 * Every uncaught error goes to the log and on to the previous handler.
 * `toServer` (31/10) also sends it to /api/crash: a fatal one used to stay
 * only in this local log, so «the app closes» left no trace on the server.
 */
export function instalarCapturaGlobal(toServer?: (screen: string, error: unknown) => void): void {
  const utilidades = (globalThis as { ErrorUtils?: UtilidadesDeError }).ErrorUtils;
  if (!utilidades?.setGlobalHandler) return;
  const anterior = utilidades.getGlobalHandler?.();
  utilidades.setGlobalHandler((error, fatal) => {
    const screen = fatal ? 'fatal' : 'global';
    void registrarError(error, screen);
    toServer?.(screen, error);
    anterior?.(error, fatal);
  });
}

export async function leerDiagnostico(): Promise<EntradaDiagnostico[]> {
  await asegurarCargado();
  return [...buffer];
}

export async function limpiarDiagnostico(): Promise<void> {
  buffer = [];
  pending = [];
  await AsyncStorage.multiRemove([CLAVE, PENDING_KEY]).catch(() => undefined);
}

/** Id de instalación ANÓNIMO: agrupa los reportes de este teléfono, no identifica a nadie. */
async function idDeInstalacion(): Promise<string> {
  try {
    const guardado = await AsyncStorage.getItem(CLAVE_INSTALL);
    if (guardado) return guardado;
  } catch {
    // Sigue y genera uno.
  }
  const nuevo = Crypto.randomUUID();
  await AsyncStorage.setItem(CLAVE_INSTALL, nuevo).catch(() => undefined);
  return nuevo;
}

export type EnvioDiagnostico = { ok: true } | { ok: false; motivo: 'vacio' | 'sin_red' | 'rechazado' };

/** Sends to LilaStore what it has not accepted yet; the local log stays whole, and a failed send is retried. */
export async function enviarDiagnostico(): Promise<EnvioDiagnostico> {
  await asegurarCargado();
  const batch = pending;
  if (batch.length === 0) return { ok: false, motivo: 'vacio' };
  const cuerpo = {
    slug: SLUG,
    installId: await idDeInstalacion(),
    // Which OTA ran (José 31/12): the versionCode alone does not tell one from the next.
    version: reportVersion(Constants.expoConfig?.version ?? '', Updates.updateId),
    versionCode: Constants.expoConfig?.android?.versionCode ?? 0,
    plataforma: 'android',
    entradas: batch,
  };
  try {
    const respuesta = await fetch(`${TIENDA}/api/v1/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(PLAZO_DE_ENVIO_MS),
    });
    if (!respuesta.ok) return { ok: false, motivo: 'rechazado' };
    pending = withoutSent(pending, batch);
    persistir();
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'sin_red' };
  }
}

/**
 * Trabas del hilo de JS: un tic cada 500 ms que llega tarde es el hilo ocupado
 * ese tiempo — es lo que se siente como «la app se traba». Una entrada
 * `hilo-js` por minuto con la peor traba y cuántas hubo. Solo con la app al
 * frente: atrás no gasta.
 */
const TIC_MS = 500;
const TRABA_MS = 250;
const VENTANA_TRABAS_MS = 60_000;

function beat(clean: boolean, at: number): void {
  void AsyncStorage.setItem(HEARTBEAT_KEY, JSON.stringify({ at, clean })).catch(() => undefined);
}

/** At launch, before the first heartbeat: the last run died in front of her (a freeze the system killed, a native crash). */
export async function reportUncleanExit(): Promise<void> {
  const last = heartbeatOf(await AsyncStorage.getItem(HEARTBEAT_KEY).catch(() => null));
  const message = uncleanExitMessage(last, Date.now());
  if (message) await registrarError(new Error(message), 'cierre');
}

export function instalarDetectorDeTrabas(): void {
  let reloj: ReturnType<typeof setInterval> | null = null;
  let esperado = 0;
  let desde = 0;
  let trabas = 0;
  let peor = 0;
  let lastBeatAt = 0;
  let lastFreezeAt = 0;

  const tic = () => {
    const ahora = Date.now();
    const atraso = ahora - esperado;
    esperado = ahora + TIC_MS;
    // A tick hours late is a sleep the AppState did not report, not a stall (03/12).
    if (atraso > TRABA_MS && honestDuration({ ms: atraso, backgroundMs: 0 }) !== null) {
      trabas += 1;
      peor = Math.max(peor, atraso);
      // A freeze she felt goes up as an error at once, not in the minute's timing (José 31/12).
      // At most one a minute: a freeze that keeps coming back does not flood the store.
      if (atraso >= LONG_STALL_MS && ahora - lastFreezeAt >= VENTANA_TRABAS_MS) {
        lastFreezeAt = ahora;
        void registrarError(new Error(stallMessage(atraso)), 'hilo-js').then(enviarDiagnostico);
      }
    }
    if (ahora - lastBeatAt >= HEARTBEAT_EVERY_MS) {
      lastBeatAt = ahora;
      beat(false, ahora);
    }
    if (ahora - desde < VENTANA_TRABAS_MS) return;
    if (trabas > 0) void registrarPerf('hilo-js', peor, { trabas });
    trabas = 0;
    peor = 0;
    desde = ahora;
  };
  const encender = () => {
    if (reloj) return;
    esperado = Date.now() + TIC_MS;
    desde = Date.now();
    reloj = setInterval(tic, TIC_MS);
  };
  const apagar = () => {
    if (reloj) clearInterval(reloj);
    reloj = null;
    beat(true, Date.now());
  };
  AppState.addEventListener('change', (estado) => (estado === 'active' ? encender() : apagar()));
  if (AppState.currentState === 'active') encender();
}

let ultimoEnvio = 0;

async function enviarSiCorresponde(): Promise<void> {
  await asegurarCargado();
  const ahora = Date.now();
  if (!tocaEnviar({ ahora, ultimoEnvio, cantidad: pending.length })) return;
  ultimoEnvio = ahora;
  await enviarDiagnostico().catch(() => undefined);
}

/**
 * Envío AUTOMÁTICO (decisión de José, 15/10/2026, para toda app RN): al pasar
 * a segundo plano y una vez al arrancar. Nada de polling con temporizador.
 */
export function instalarEnvioAutomatico(): void {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'background' || estado === 'inactive') void enviarSiCorresponde();
  });
  void enviarSiCorresponde();
}

/** Cuándo arrancó el proceso: la base de «arranque hasta la lista». */
export const inicioDelProceso = Date.now();

/** Background time since the process started: a stopwatch that spans it is not reported (03/12). */
let background = ledgerAtStart(AppState.currentState ?? '', inicioDelProceso);
AppState.addEventListener('change', (estado) => {
  background = estado === 'active' ? enterForeground(background, Date.now()) : enterBackground(background, Date.now());
});

/** Reports `ms` only if it was spent in front and is plausible; says whether it did. */
function recordIfHonest(op: string, ms: number, backgroundMs: number, extra?: Record<string, number>): boolean {
  const honest = honestDuration({ ms, backgroundMs });
  if (honest === null) return false;
  void registrarPerf(op, honest, extra);
  return true;
}

/** Time since the process started, if it was spent in front: `false` when it was not reported. */
export function recordSinceBoot(op: string, extra?: Record<string, number>): boolean {
  const now = Date.now();
  return recordIfHonest(op, now - inicioDelProceso, backgroundMsAt(background, now), extra);
}

const cronometros = new Map<string, { startedAt: number; backgroundAtStart: number }>();
const medidasUnicas = new Set<string>();

/** Arranca un cronómetro que termina en otra pantalla (tocar un chat → verlo). */
export function iniciarCronometro(nombre: string): void {
  const now = Date.now();
  cronometros.set(nombre, { startedAt: now, backgroundAtStart: backgroundMsAt(background, now) });
}

/** Stops it and records the time; with no pending start, or a trip to the background in between, records nothing. */
export function terminarCronometro(nombre: string, extra?: Record<string, number>): void {
  const inicio = cronometros.get(nombre);
  if (inicio === undefined) return;
  cronometros.delete(nombre);
  const now = Date.now();
  recordIfHonest(nombre, now - inicio.startedAt, backgroundMsAt(background, now) - inicio.backgroundAtStart, extra);
}

/** A measurement since boot that counts once per process. */
export function measureOnceSinceBoot(nombre: string, extra?: Record<string, number>): void {
  if (medidasUnicas.has(nombre)) return;
  medidasUnicas.add(nombre);
  recordSinceBoot(nombre, extra);
}
