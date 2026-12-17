import { eventSignature } from './bots/botSecrets.js';
import { Types } from 'mongoose';
import { lilaDoorFor } from './agentesModel.js';
import { BotAppModel, BotInstallationModel } from './bots/botModels.js';

/**
 * What a person said, written by agentes (José 17/12), `POST /v1/voice/transcribe`: signed like its events with an
 * installation of a space of that person. Obrix holds no model and no key. Neither the audio nor the words are logged.
 */
const LISTEN_PATH = '/v1/voice/transcribe';
const LISTEN_TIMEOUT_MS = 90_000;

export type VoiceToHear = { audio: Buffer; fileName: string; ms: number; userId: string; requestId: string };
export type HeardOutcome = { ok: true; text: string } | { ok: false; reason: 'unavailable' | 'busy' | 'refused' };
export type VoiceListener = (voice: VoiceToHear) => Promise<HeardOutcome>;

const reasonOf = (status: number): Extract<HeardOutcome, { ok: false }>['reason'] => (status === 429 ? 'busy' : status === 400 || status === 413 ? 'refused' : 'unavailable');

export const listenWithAgentes: VoiceListener = async ({ audio, fileName, ms, userId, requestId }) => {
  const door = await lilaDoorFor([userId]);
  if (!door) return { ok: false, reason: 'unavailable' };
  const body = JSON.stringify({ audio: audio.toString('base64'), fileName, ms, spaceId: String(door.workspaceId), userId, requestId });
  const timestamp = Date.now();
  try {
    const response = await fetch(new URL(LISTEN_PATH, door.webhookUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-lilachat-installation': String(door._id), 'x-lilachat-timestamp': String(timestamp), 'x-lilachat-signature': eventSignature(door.signingSecret, timestamp, body) },
      body,
      signal: AbortSignal.timeout(LISTEN_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`[voice] agentes did not write a note: HTTP ${response.status}`);
      return { ok: false, reason: reasonOf(response.status) };
    }
    const { text } = (await response.json()) as { text?: unknown };
    return typeof text === 'string' ? { ok: true, text } : { ok: false, reason: 'unavailable' };
  } catch (error) {
    console.error(`[voice] agentes did not write a note: ${error instanceof Error ? error.name : 'error'}`);
    return { ok: false, reason: 'unavailable' };
  }
};

const PROBE_TIMEOUT_MS = 3_000;
const GOOD_FOR_MS = 10 * 60_000;
const BAD_FOR_MS = 60_000;
const probed = new Map<string, { until: number; there: boolean }>();

/** What agentes offers, each by its own door: writing notes, and taking what is said aloud without posting (its marker). */
const VOICE_DOORS = { text: LISTEN_PATH, talk: '/v1/voice/spoken' } as const;
export type VoiceDoorName = keyof typeof VOICE_DOORS;

/** Whether agentes has that door for this person: a space of theirs signs, and the door is there (unsigned, it answers 401). */
export const canListenWithAgentes = (userId: string): Promise<boolean> => agentesOffers(userId, 'text');

export async function agentesOffers(userId: string, name: VoiceDoorName): Promise<boolean> {
  const door = await lilaDoorFor([userId]);
  if (!door) return false;
  const url = new URL(VOICE_DOORS[name], door.webhookUrl).href;
  const known = probed.get(url);
  if (known && known.until > Date.now()) return known.there;
  const status = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) }).then((response) => response.status, () => 0);
  const there = status === 401;
  probed.set(url, { there, until: Date.now() + (there ? GOOD_FOR_MS : BAD_FOR_MS) });
  return there;
}

const SAY_PATH = '/v1/voice/say';
/** Voice Studio reads a long answer in up to 40 s; agentes waits for it. */
const SAY_TIMEOUT_MS = 60_000;
export type LineToSay = { text: string; userId: string; installationId: Types.ObjectId };
export type VoiceSpeaker = (line: LineToSay) => Promise<Buffer | null>;

/** Lila's voice for one of her answers, signed by the installation that answered; null when her voice is off. */
export const sayWithAgentes: VoiceSpeaker = async ({ text, userId, installationId }) => {
  const installation = await BotInstallationModel.findOne({ _id: installationId, revokedAt: { $exists: false } }).select('appId workspaceId signingSecret').lean();
  const app = installation ? await BotAppModel.findById(installation.appId).select('webhookUrl').lean() : null;
  if (!installation?.workspaceId || !app?.webhookUrl) return null;
  const body = JSON.stringify({ text, spaceId: String(installation.workspaceId), userId });
  const timestamp = Date.now();
  try {
    const response = await fetch(new URL(SAY_PATH, app.webhookUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-lilachat-installation': String(installation._id), 'x-lilachat-timestamp': String(timestamp), 'x-lilachat-signature': eventSignature(installation.signingSecret, timestamp, body) },
      body,
      signal: AbortSignal.timeout(SAY_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const audio = Buffer.from(await response.arrayBuffer());
    return audio.length ? audio : null;
  } catch {
    return null;
  }
};
