import { whatsappGroupPeople, type WhatsappGroupMessage, type WhatsappGroupView } from './clientWhatsapp.js';

/**
 * The echo of what Obrix sent, in the client's «WhatsApp» tab (José 26/12, CORPORACION COPSAC · OBRA AUCALLAMA: each
 * photo sent from Obrix showed twice, the green line «J zamora ✓» and a grey «Línea de WhatsApp» with the same photo and
 * text). Obrix sends through Portal and lila-app; agentes, which mirrors the group, sees that message come from the line
 * itself (`fromMe`) and, since it did not send it, posts it in the mirror as `as_contact {name: 'Línea de WhatsApp'}` with
 * no phone. Here such an echo merges into the line it repeats: same group, same text (or one of its captions, or none for
 * the bare photos of an album), a file of the same kind, within the window; each echo once, each line only as many echoes
 * as it sent, closest in time first, captioned echoes before bare ones. What the line sent from its phone still shows.
 * A line whose every file (or text) came back reached the group: it shows as sent, even if Portal answered late.
 * PURE: server (`GET …/whatsapp`), app, web.
 */
export const WHATSAPP_OWN_LINE_NAME = 'Línea de WhatsApp';
/** The longest batch (20 files, 15 s each, plus the mirror's download): a line keeps the time its last file went. */
export const WHATSAPP_ECHO_WINDOW_MS = 10 * 60_000;

/** What of a tab line the matching reads. */
export type WhatsappEchoEntry = { kind: 'text' | 'files'; text?: string; files: readonly { kind: string }[]; group: string; groupKey?: string; status: 'sending' | 'sent' | 'failed'; message?: string; at: string };

/** Who agentes says wrote a mirror message is the company's line itself: its own name, and no phone. */
export const isWhatsappOwnLine = (sender: { name?: string; phone?: string } | null | undefined): boolean => sender?.name === WHATSAPP_OWN_LINE_NAME && !sender.phone;

const normalized = (text: string | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();

/** How many echoes of each kind a line takes: its text, or its files by kind. */
function slotsOf(entry: WhatsappEchoEntry): Map<string, number> {
  const slots = new Map<string, number>();
  for (const kind of entry.kind === 'text' ? ['text'] : entry.files.map((one) => one.kind)) slots.set(kind, (slots.get(kind) ?? 0) + 1);
  return slots;
}

const sameGroup = (entry: WhatsappEchoEntry, echo: WhatsappGroupMessage): boolean => (entry.groupKey && echo.groupKey ? entry.groupKey === echo.groupKey : entry.group === echo.group);

/** A text says the same; a file's caption is the line's text or one of its captions; a bare file fits any line of files. */
function saysTheSame(entry: WhatsappEchoEntry, echo: WhatsappGroupMessage): boolean {
  const said = normalized(echo.text);
  const sent = normalized(entry.text);
  if (entry.kind === 'text') return said !== '' && said === sent;
  return said === '' || (sent !== '' && sent.includes(said));
}

type Pair = { echo: WhatsappGroupMessage; entry: number; gap: number };

function pairsOf(log: readonly WhatsappEchoEntry[], echoes: readonly WhatsappGroupMessage[]): Pair[] {
  const pairs: Pair[] = [];
  for (const echo of echoes) {
    log.forEach((entry, index) => {
      const gap = Math.abs(Date.parse(echo.at) - Date.parse(entry.at));
      if (gap <= WHATSAPP_ECHO_WINDOW_MS && sameGroup(entry, echo) && slotsOf(entry).has(echo.kind) && saysTheSame(entry, echo)) pairs.push({ echo, entry: index, gap });
    });
  }
  return pairs.sort((a, b) => a.gap - b.gap);
}

/** Which echoes merge, and how many each line took. */
function assignEchoes(log: readonly WhatsappEchoEntry[], messages: readonly WhatsappGroupMessage[]): { merged: Set<string>; filled: number[] } {
  const slots = log.map(slotsOf);
  const filled = log.map(() => 0);
  const merged = new Set<string>();
  const own = messages.filter((one) => one.own);
  for (const captioned of [true, false]) {
    for (const pair of pairsOf(log, own.filter((one) => (normalized(one.text) !== '') === captioned))) {
      const left = slots[pair.entry]!.get(pair.echo.kind) ?? 0;
      if (merged.has(pair.echo.id) || left < 1) continue;
      slots[pair.entry]!.set(pair.echo.kind, left - 1);
      filled[pair.entry]! += 1;
      merged.add(pair.echo.id);
    }
  }
  return { merged, filled };
}

/** A line whose every file came back went: no error and no resend button. */
function delivered<E extends WhatsappEchoEntry>(entry: E): E {
  const { message: _failure, ...rest } = entry;
  return { ...rest, status: 'sent' } as E;
}

/** The tab's lines and the group without the echoes of those lines; what it got when nothing repeats. */
export function mergeWhatsappEchoes<E extends WhatsappEchoEntry>(log: readonly E[], group: WhatsappGroupView | null): { log: E[]; group: WhatsappGroupView | null } {
  if (!group) return { log: [...log], group };
  const { merged, filled } = assignEchoes(log, group.messages);
  if (!merged.size) return { log: [...log], group };
  const lines = log.map((entry, index) => {
    const total = entry.kind === 'text' ? 1 : entry.files.length;
    return entry.status !== 'sent' && total > 0 && filled[index] === total ? delivered(entry) : entry;
  });
  const messages = group.messages.filter((one) => !merged.has(one.id));
  return { log: lines, group: { messages, people: whatsappGroupPeople(messages) } };
}
