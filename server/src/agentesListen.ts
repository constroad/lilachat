import { eventSignature } from './bots/botSecrets.js';
import { lilaDoorFor } from './agentesModel.js';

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
