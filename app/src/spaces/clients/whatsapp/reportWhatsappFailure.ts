import { enviarDiagnostico, registrarError } from '../../../diagnostico/diagnostico';

/** The origin a refused or failed WhatsApp send has in LilaStore's phone errors. */
export const WHATSAPP_ERROR_ORIGIN = 'whatsapp';

/**
 * A WhatsApp send that the server refused or that did not leave (José 25/12: LilaStore showed nothing of a send that
 * died). `line` holds only status and code (`whatsappRefusalLine`). It goes to LilaStore now, not at the next background.
 */
export function reportWhatsappFailure(line: string): void {
  void registrarError(new Error(line), WHATSAPP_ERROR_ORIGIN).then(() => enviarDiagnostico());
}
