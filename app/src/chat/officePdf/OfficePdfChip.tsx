import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { FileText } from 'lucide-react-native';
import { isOfficeDocument, officePdfClientKey, OFFICE_PDF_TEXT } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { convertToPdf, type ConvertOutcome } from './officePdfApi';

/**
 * «Convertir a PDF» under a chat's Word or Excel (José 25/12: «¿no debería sugerirlo en el mismo chat?»). The
 * server posts the PDF in the chat, as a reply to the document; it arrives by the socket like any message.
 */
/**
 * `convertNow`: the same conversion, awaited (the plan viewer says when the PDF is in the chat). `viewPdf`: opens the
 * document's PDF in the viewer; false when the chat's viewer does not have it (José 29/12).
 */
type OfficePdfValue = { convert: (seq: number) => void; convertNow: (seq: number) => Promise<ConvertOutcome>; viewPdf?: (seq: number) => boolean; busy: ReadonlySet<number>; viewOnly: boolean; chatId: string; jwt: string; notice: (reason: string) => void };
const OfficePdfContext = createContext<OfficePdfValue | null>(null);

/**
 * Around a chat; `enabled` is false in a secret one (the server does not see its files). Errors go to the chat's line.
 * `viewOnly` in a WhatsApp group's channel (José 29/12): the chip opens the viewer, since a PDF posted there would go to
 * the client's group.
 */
export function OfficePdfProvider(props: { enabled: boolean; viewOnly?: boolean; chatId: string; jwt: string; onError: (reason: string) => void; onViewPdf?: (seq: number) => boolean; children: ReactNode }) {
  const { chatId, jwt, onError, onViewPdf } = props;
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const running = useRef(new Set<number>());
  const convertNow = useCallback(async (seq: number): Promise<ConvertOutcome> => {
    if (running.current.has(seq)) return { ok: true };
    running.current.add(seq);
    setBusy(new Set(running.current));
    const outcome = await convertToPdf({ jwt, chatId, seq, clientKey: officePdfClientKey(seq, Date.now()) });
    running.current.delete(seq);
    setBusy(new Set(running.current));
    return outcome;
  }, [chatId, jwt]);
  const convert = useCallback((seq: number) => {
    void convertNow(seq).then((outcome) => !outcome.ok && onError(outcome.message));
  }, [convertNow, onError]);
  const viewOnly = props.viewOnly === true;
  // `chatId`, `jwt` and `notice`: the CAD card asks its picture and says what failed (José 29/12).
  const value = useMemo(() => ({ convert, convertNow, viewPdf: onViewPdf, busy, viewOnly, chatId, jwt, notice: onError }), [convert, convertNow, onViewPdf, busy, viewOnly, chatId, jwt, onError]);
  return <OfficePdfContext.Provider value={props.enabled ? value : null}>{props.children}</OfficePdfContext.Provider>;
}

/** What the chat offers (null in a secret chat, or outside one). */
export const useOfficePdf = (): OfficePdfValue | null => useContext(OfficePdfContext);

/** The chip itself (José 29/12: also under a document of the client's WhatsApp group, where it opens the viewer). */
export function PdfChipButton(props: { testID: string; working: boolean; mine: boolean; onPress: () => void }) {
  const colors = useColores();
  const ink = props.mine ? colors['on-burbuja-propia'] : colors.primary;
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.working ? OFFICE_PDF_TEXT.converting : OFFICE_PDF_TEXT.action}
      disabled={props.working}
      onPress={props.onPress}
      hitSlop={4}
      className={`mx-[3px] mb-1 mt-1 min-h-[36px] flex-row items-center gap-1.5 self-start rounded-full px-3 active:scale-95 ${props.mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/10'}`}>
      {props.working ? <ActivityIndicator size="small" color={ink} /> : <FileText size={16} color={ink} />}
      <Text className={`text-[13px] font-semibold ${props.mine ? 'text-on-burbuja-propia' : 'text-primary'}`}>{props.working ? OFFICE_PDF_TEXT.converting : OFFICE_PDF_TEXT.action}</Text>
    </Pressable>
  );
}

/** The chip under the file card; nothing outside a chat that offers it, or for a file that is not an office document. */
export function OfficePdfChip(props: { seq: number; media: { mime?: string; fileName?: string }; mine: boolean; onView: () => void }) {
  const context = useContext(OfficePdfContext);
  if (!context || !isOfficeDocument(props.media)) return null;
  // In a WhatsApp group's channel the chip shows the PDF; a plan's own tap opens the plan viewer (José 29/12).
  const press = context.viewOnly ? () => (context.viewPdf?.(props.seq) ? undefined : props.onView()) : () => context.convert(props.seq);
  return <PdfChipButton testID={`convertir-pdf-${props.seq}`} working={!context.viewOnly && context.busy.has(props.seq)} mine={props.mine} onPress={press} />;
}
