/**
 * Agentes' voice in the local E2E (José 17/12): `E2E_VOICE=1 npx tsx scripts/e2e-dali.ts` installs Lila (the developer
 * app) in the QA space and answers her doors as agentes does: `/v1/voice/spoken` and `/v1/voice/transcribe` (401
 * unsigned), the words of each phrase, her voice for an answer (macOS `say`), and `/lila` with a proposal when asked
 * for links. `GET /voice?said=a|b` sets what the next phrases «said»; `GET /voice?off=1` turns her voice off.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const VOICE_ON = process.env.E2E_VOICE === '1';
/** The one id the server takes as agentes' developer app (`botApps.ts`). */
export const LILA_CLIENT_ID = 'lca_lnkjg6KXzr_GBiF-YG3V';
export const LILA_EVENTS_PATH = '/lila/events';
/** How late Lila answers /lila; `E2E_LILA_DELAY_MS=25000` to watch the wait count its seconds (José 17/12). */
const LILA_DELAY_MS = Number(process.env.E2E_LILA_DELAY_MS) || 900;

let said: string[] = ['¿Cuántos cubos salieron hoy?', 'Crea los enlaces del pedido de mañana', 'Sí, envíalos'];
let voiceOff = false;
const asked: { kind: string; text?: string; spoken?: boolean }[] = [];

function voiceFile(outDir: string): string | null {
  const file = path.join(outDir, 'lila-voz.m4a');
  if (existsSync(file)) return file;
  try {
    execFileSync('say', ['-v', 'Paulina', '-o', file, '--data-format=aac', 'Hoy salieron ochenta y cuatro metros cúbicos.']);
    return file;
  } catch {
    return null;
  }
}

function lilaAnswer(data: { text?: string; spoken?: boolean; channel?: { kind?: string } }): Record<string, unknown> {
  const text = data.text ?? '';
  asked.push({ kind: 'lila', text, spoken: data.spoken === true });
  // `/lila tarjeta` in a channel: her answer is a card for everyone, as Portal's client link (José 18/12: who asked for it?).
  if (/tarjeta/i.test(text) && data.channel?.kind !== 'direct') return { response_type: 'in_channel', card: { title: '🔗 Enlace del cliente · CONSORCIO SUR', fields: [{ label: 'Muestra', value: 'resumen, producción' }] } };
  const links = /enlace/i.test(text);
  const proposal = links && data.spoken && data.channel?.kind !== 'direct' ? { proposal: { line: '¿Lo envío al canal?' } } : {};
  return { response_type: 'ephemeral', text: links ? 'Armé los enlaces del pedido de mañana: planta 7:00, obra 8:30.' : 'Hoy salieron 84 m³ en 12 viajes.', ...proposal };
}

type Door = (req: IncomingMessage, raw: string, res: ServerResponse, outDir: string) => void;
const isSigned = (req: IncomingMessage) => Boolean(req.headers['x-lilachat-signature']);

/** `GET /voice`: what the next phrases «said», her voice on or off, and what agentes was asked. */
const switches: Door = (req, _raw, res) => {
  const url = new URL(req.url ?? '/', 'http://stub');
  if (url.searchParams.has('said')) said = url.searchParams.get('said')!.split('|');
  if (url.searchParams.has('off')) voiceOff = url.searchParams.get('off') === '1';
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).end(JSON.stringify({ said, voiceOff, asked }));
};

const transcribe: Door = (req, _raw, res) => {
  if (!isSigned(req)) return void res.writeHead(401).end('{}');
  asked.push({ kind: 'transcribe' });
  const text = said.length > 1 ? said.shift()! : (said[0] ?? '');
  setTimeout(() => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ text })), 1400);
};

const say: Door = (req, _raw, res, outDir) => {
  const file = isSigned(req) && !voiceOff ? voiceFile(outDir) : null;
  asked.push({ kind: 'say' });
  if (!file) return void res.writeHead(503).end('{}');
  res.writeHead(200, { 'Content-Type': 'audio/mp4' }).end(readFileSync(file));
};

const lilaEvents: Door = (_req, raw, res) => {
  const event = JSON.parse(raw || '{}') as { type?: string; data?: Parameters<typeof lilaAnswer>[0] & { command?: string } };
  const answer = event.type === 'command.invoked' && event.data?.command === 'lila' ? lilaAnswer(event.data) : {};
  setTimeout(() => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer)), event.type === 'command.invoked' ? LILA_DELAY_MS : 0);
};

const DOORS: Record<string, Door> = {
  '/voice': switches,
  '/v1/voice/spoken': (_req, _raw, res) => void res.writeHead(401).end('{}'),
  '/v1/voice/transcribe': transcribe,
  '/v1/voice/say': say,
  [LILA_EVENTS_PATH]: lilaEvents,
};

/** True when it answered: the voice doors, Lila's events, and the QA switches. */
export function voiceDoor(req: IncomingMessage, raw: string, res: ServerResponse, outDir: string): boolean {
  const door = DOORS[new URL(req.url ?? '/', 'http://stub').pathname];
  if (!door) return false;
  door(req, raw, res, outDir);
  return true;
}
