import mongoose from 'mongoose';
import { connectWithRetry, type RetryHooks } from './dbRetry.js';

/**
 * MongoDB de **bóveda** (el mongod de la mini), base `lilachat_db`, desde el
 * 16/10/2026. Antes era Atlas: el server corría en la mini y cada consulta
 * cruzaba internet (el envío encadenaba 5 viajes antes del ack). La copia de
 * Atlas quedó CONGELADA: leerla no falla, da datos viejos.
 *
 * La URI (usuario `lilachat_app`, solo desde la mini) la carga bóveda directo
 * en `MONGO_URL` de la app `chat` en Torre; en la laptop, `lilachat_dev` por el
 * túnel (`boveda tunel`). Sin default: config ausente FALLA diciéndolo
 * (`deploy-mini` §6).
 */
function mongoUrl(): string {
  const url = process.env.MONGO_URL || '';
  if (!url) throw new Error('MONGO_URL es obligatorio (bóveda, base lilachat_db)');
  return url;
}

/** One attempt: what the CLIs use, so a script with no base fails instead of waiting forever. */
export async function connectDb(): Promise<void> {
  const url = mongoUrl();
  // No index or collection is created on its own (memory `boveda-no-autoindex`): they go by hand, with a plan.
  // On 21/10 a dry-run that imported the models created the E1 indexes because this was missing.
  await mongoose.connect(url, { autoIndex: false, autoCreate: false });
  // Sin `new URL(url)`: las URIs de Mongo multi-host (host1,host2,…) no son
  // URLs válidas para WHATWG y el throw acá mató al seed DESPUÉS de conectar.
  console.log('[lilachat] mongo conectado');
}

/**
 * The server's connection: it waits for the base instead of giving up on the first refusal
 * (power cut of 24/12/2026, see `dbRetry.ts`). A missing `MONGO_URL` still fails at once.
 */
export async function connectDbWithRetry(hooks: RetryHooks = {}): Promise<void> {
  const url = mongoUrl();
  await connectWithRetry(() => mongoose.connect(url, { autoIndex: false, autoCreate: false }), hooks);
  console.log('[lilachat] mongo conectado');
}

export const isDbConnected = (): boolean => mongoose.connection.readyState === 1;
