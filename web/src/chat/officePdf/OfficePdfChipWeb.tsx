import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { officePdfClientKey, officePdfPath, OFFICE_PDF_TEXT } from '@lilachat/shared';
import { api } from '../../api';

/**
 * «Convertir a PDF» under a chat's Word or Excel (José 25/12: «¿no debería sugerirlo en el mismo chat?»). The server
 * posts the PDF in the chat as a reply to the document; it arrives by the socket like any message.
 */
export type OfficePdfOutcome = { ok: true } | { ok: false; message: string };
/** `convertNow` is the same conversion, awaited (the plan viewer says when the PDF is in the chat, José 29/12). */
type OfficePdfWebValue = { convert: (seq: number) => void; convertNow: (seq: number) => Promise<OfficePdfOutcome>; busy: ReadonlySet<number>; viewOnly: boolean };
const OfficePdfWebContext = createContext<OfficePdfWebValue | null>(null);

/**
 * Around a conversation; `enabled` is false in a secret chat (the server does not see its files). `viewOnly` in a
 * WhatsApp group's channel (José 29/12): the chip opens the viewer, since a PDF posted there would go to the group.
 */
export function OfficePdfProviderWeb(props: { enabled: boolean; viewOnly?: boolean; chatId: string; jwt: string; onNotice: (text: string) => void; children: ReactNode }) {
  const { chatId, jwt, onNotice } = props;
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const running = useRef(new Set<number>());
  const convertNow = useCallback(async (seq: number): Promise<OfficePdfOutcome> => {
    if (running.current.has(seq)) return { ok: true };
    running.current.add(seq);
    setBusy(new Set(running.current));
    const outcome = await api<{ message?: unknown }>(officePdfPath(chatId, seq).replace(/^\/api/, ''), { method: 'POST', jwt, body: { clientKey: officePdfClientKey(seq, Date.now()) } });
    running.current.delete(seq);
    setBusy(new Set(running.current));
    return outcome.ok ? { ok: true } : { ok: false, message: outcome.message };
  }, [chatId, jwt]);
  const convert = useCallback((seq: number) => {
    void convertNow(seq).then((outcome) => !outcome.ok && onNotice(outcome.message));
  }, [convertNow, onNotice]);
  const viewOnly = props.viewOnly === true;
  const value = useMemo(() => ({ convert, convertNow, busy, viewOnly }), [convert, convertNow, busy, viewOnly]);
  return <OfficePdfWebContext.Provider value={props.enabled ? value : null}>{props.children}</OfficePdfWebContext.Provider>;
}

/** What the conversation offers (null in a secret chat, or outside one). */
export const useOfficePdfWeb = (): OfficePdfWebValue | null => useContext(OfficePdfWebContext);

/** The chip itself (José 29/12: also under a document of the client's WhatsApp group, where it opens the viewer). */
export function PdfChipButtonWeb({ testId, working, mine = false, onPress }: { testId: string; working: boolean; mine?: boolean; onPress: () => void }) {
  return (
    <button type="button" data-testid={testId} disabled={working} onClick={(event) => { event.stopPropagation(); onPress(); }} className={`mt-1.5 flex min-h-[34px] w-fit items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors disabled:opacity-70 ${mine ? 'bg-white/15 hover:bg-white/20' : 'bg-black/5 hover:bg-black/10'}`}>
      {working ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <FileText size={15} aria-hidden />}
      <span>{working ? OFFICE_PDF_TEXT.converting : OFFICE_PDF_TEXT.action}</span>
    </button>
  );
}

/** The chip under an office document's card; nothing where the conversation does not offer it. */
export function OfficePdfChipWeb({ seq, mine = false, onView }: { seq: number; mine?: boolean; onView: () => void }) {
  const context = useContext(OfficePdfWebContext);
  if (!context) return null;
  const press = context.viewOnly ? onView : () => context.convert(seq);
  return <PdfChipButtonWeb testId={`convertir-pdf-${seq}`} working={!context.viewOnly && context.busy.has(seq)} mine={mine} onPress={press} />;
}
