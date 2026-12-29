import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { officePdfClientKey, officePdfPath, OFFICE_PDF_TEXT } from '@lilachat/shared';
import { api } from '../../api';

/**
 * «Convertir a PDF» under a chat's Word or Excel (José 25/12: «¿no debería sugerirlo en el mismo chat?»). The server
 * posts the PDF in the chat as a reply to the document; it arrives by the socket like any message.
 */
type OfficePdfWebValue = { convert: (seq: number) => void; busy: ReadonlySet<number> };
const OfficePdfWebContext = createContext<OfficePdfWebValue | null>(null);

/** Around a conversation; `enabled` is false in a secret chat (the server does not see its files). */
export function OfficePdfProviderWeb(props: { enabled: boolean; chatId: string; jwt: string; onNotice: (text: string) => void; children: ReactNode }) {
  const { chatId, jwt, onNotice } = props;
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const running = useRef(new Set<number>());
  const convert = useCallback((seq: number) => {
    if (running.current.has(seq)) return;
    running.current.add(seq);
    setBusy(new Set(running.current));
    void api<{ message?: unknown }>(officePdfPath(chatId, seq).replace(/^\/api/, ''), { method: 'POST', jwt, body: { clientKey: officePdfClientKey(seq, Date.now()) } }).then((outcome) => {
      running.current.delete(seq);
      setBusy(new Set(running.current));
      if (!outcome.ok) onNotice(outcome.message);
    });
  }, [chatId, jwt, onNotice]);
  const value = useMemo(() => ({ convert, busy }), [convert, busy]);
  return <OfficePdfWebContext.Provider value={props.enabled ? value : null}>{props.children}</OfficePdfWebContext.Provider>;
}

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
export function OfficePdfChipWeb({ seq, mine = false }: { seq: number; mine?: boolean }) {
  const context = useContext(OfficePdfWebContext);
  if (!context) return null;
  return <PdfChipButtonWeb testId={`convertir-pdf-${seq}`} working={context.busy.has(seq)} mine={mine} onPress={() => context.convert(seq)} />;
}
