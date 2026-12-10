import { ToastAndroid } from 'react-native';
import { encolarArchivo } from '../colaDeArchivos';
import { reportarError } from '../../ui/reportarError';
import type { ProofFile } from './debtForm';

const FILE_PROBLEM = 'El movimiento se guardó, pero un archivo no se pudo preparar.';

/**
 * The files of a movement go by the chat's own queue, answering its card: they
 * wait for signal like any photo, and the server counts them as its proofs.
 */
export async function queueProofs(chatId: string, files: readonly ProofFile[], cardSeq: number | undefined): Promise<void> {
  const target = cardSeq ? { target: { replyToSeq: cardSeq } } : {};
  const sent = await Promise.allSettled(files.map((file) => encolarArchivo({ chatId, ...file, ...target })));
  const refused = sent.find((one) => one.status === 'rejected');
  if (!refused) return;
  reportarError('debts.proof', refused.reason);
  ToastAndroid.show(FILE_PROBLEM, ToastAndroid.LONG);
}
