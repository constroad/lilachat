/**
 * Photos of a client's channel that Obrix marked «sent» to the client's WhatsApp group although WhatsApp never got
 * them (23/12/2026: Portal 82a54c20a answered OK and lila's log said «0 sent, 1 failed»). It marks them «failed», so
 * an admin can send them again from the photo's menu. It sends nothing.
 *
 *   npx tsx --env-file=.env scripts/release-whatsapp-forwards.ts --from=<ISO> --to=<ISO>            # dry-run
 *   … --apply
 */
import mongoose from 'mongoose';
import { connectDb } from '../server/src/db.js';
import { ClientWhatsappEntryModel } from '../server/src/bots/clientWhatsapp.js';
import { ClientChannelModel } from '../server/src/bots/botClients.js';
import { MessageModel } from '../server/src/chatModels.js';

const REASON = 'No llegó al grupo de WhatsApp. Envíala de nuevo.';
const MAX_WINDOW_MS = 2 * 3_600_000;

function windowOf(argv: string[]): { from: Date; to: Date } {
  const dateOf = (key: string) => new Date(argv.find((arg) => arg.startsWith(`--${key}=`))?.slice(key.length + 3) ?? '');
  const window = { from: dateOf('from'), to: dateOf('to') };
  const span = window.to.getTime() - window.from.getTime();
  if (!(span > 0 && span <= MAX_WINDOW_MS)) throw new Error('Faltan --from y --to (ISO), con 2 horas como máximo.');
  return window;
}

async function main(): Promise<void> {
  const { from, to } = windowOf(process.argv.slice(2));
  const apply = process.argv.includes('--apply');
  await connectDb();
  const entries = await ClientWhatsappEntryModel.find({ kind: 'files', status: 'sent', at: { $gte: from, $lte: to } }).sort({ at: 1 }).lean();
  for (const entry of entries) {
    const client = await ClientChannelModel.findOne({ workspaceId: entry.workspaceId, clientId: entry.clientId }).select('chatId name').lean();
    const seqs = entry.files.map((file) => file.seq);
    console.log(`${entry.at.toISOString()} · ${client?.name ?? entry.clientId} → ${entry.groupName} · ${entry.text ?? '(sin mensaje)'} · mensajes ${seqs.join(', ')}`);
    if (!apply || !client) continue;
    await MessageModel.updateMany({ chatId: client.chatId, seq: { $in: seqs }, 'whatsappForward.status': 'sent' }, { $set: { 'whatsappForward.status': 'failed', 'whatsappForward.message': REASON } });
    await ClientWhatsappEntryModel.updateOne({ _id: entry._id, status: 'sent' }, { $set: { status: 'failed', message: REASON } });
  }
  console.log(`${entries.length} envíos ${apply ? 'liberados' : 'por liberar (dry-run)'}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
