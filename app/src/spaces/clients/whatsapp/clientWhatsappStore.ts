import { WHATSAPP_SEND_FAILED, type WhatsappChoice, type WhatsappOffer } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import { jsonCall } from '../../../api/jsonCall';

/**
 * The client's WhatsApp group on the phone (José 23/12), as on the web: what `GET …/clients/:clientId/whatsapp`
 * says — the groups, the banner for an admin, what went — and the two answers an admin gives (the banner's and a
 * message for the group). The server says the rest by the socket (`client.whatsapp`).
 */
export type WhatsappLogEntry = { id: string; kind: 'text' | 'files'; text?: string; files: { seq: number; kind: string }[]; group: string; by: string; status: 'sending' | 'sent' | 'failed'; message?: string; at: string };
export type ClientWhatsappView = { choices: WhatsappChoice[]; default_key: string | null; can_write: boolean; offer: WhatsappOffer | null; log: WhatsappLogEntry[] };
export type WhatsappTarget = { jwt: string; spaceId: string; clientId: string };

const pathOf = (target: WhatsappTarget) => `${BASE_URL}/api/workspaces/${target.spaceId}/clients/${target.clientId}/whatsapp`;

/** The chosen group, else the server's default, else the first; undefined when there is none. */
export function choiceOf(view: Pick<ClientWhatsappView, 'choices' | 'default_key'>, key: string | null): WhatsappChoice | undefined {
  return view.choices.find((one) => one.key === key) ?? view.choices.find((one) => one.key === view.default_key) ?? view.choices[0];
}

/** Where a send goes: the group and, for a service's own one, its service. */
export const groupOf = (choice: WhatsappChoice): { groupKey: string; serviceId?: string } => ({ groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}) });

/** The banner's body: «Sí» carries the group, «No» only the messages. */
export function offerAnswer(seqs: number[], answer: 'send' | 'skip', choice: WhatsappChoice): { seqs: number[]; answer: 'send' | 'skip'; groupKey?: string; serviceId?: string } {
  return { seqs, answer, ...(answer === 'send' ? groupOf(choice) : {}) };
}

/** The newest photo or video of the chat: when it changes the banner is asked again. */
export function lastMediaSeqOf(messages: readonly { seq: number; kind: string }[]): number {
  return messages.reduce((last, one) => (one.kind === 'image' || one.kind === 'video' ? Math.max(last, one.seq) : last), 0);
}

/** «1 foto · 2 videos». */
export function filesLine(entry: Pick<WhatsappLogEntry, 'files'>): string {
  const photos = entry.files.filter((one) => one.kind === 'image').length;
  const videos = entry.files.length - photos;
  return [photos ? `${photos} ${photos === 1 ? 'foto' : 'fotos'}` : null, videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : null].filter(Boolean).join(' · ');
}

export const STATUS_WORD: Record<WhatsappLogEntry['status'], string> = { sending: 'Enviando…', sent: 'Enviado', failed: 'No se pudo enviar' };

const TIME = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** «José · Recapeo · 23 dic, 10:00 a. m. · » before the entry's state. */
export const entryMeta = (entry: Pick<WhatsappLogEntry, 'by' | 'group' | 'at'>): string => `${entry.by} · ${entry.group} · ${TIME.format(new Date(entry.at))} · `;

/** The banner's main button: what it says while it sends, after a failure, or to send. */
export const sendLabel = (sending: boolean, problem: string | null | undefined): string => (sending ? 'Enviando…' : problem ? 'Reintentar' : 'Sí, enviar');

export async function loadClientWhatsapp(target: WhatsappTarget): Promise<ClientWhatsappView | null> {
  const reply = await jsonCall<ClientWhatsappView>(pathOf(target), target.jwt);
  return reply.ok ? reply.data : null;
}

/** The banner's answer; null when it went, else what to show. */
export async function answerWhatsappOffer(target: WhatsappTarget, body: ReturnType<typeof offerAnswer>): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/forward`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}

/** A message for the group, written by an admin; null when it was sent. */
export async function writeToWhatsapp(target: WhatsappTarget, body: { text: string; groupKey: string; serviceId?: string }): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/messages`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}
