import { cadPlanPath, isCadDocument, planHeaderMeta, whatsappFilePlanPath, type WhatsappGroupMessage } from '@lilachat/shared';
import { chatOfficeDocs, whatsappGroupPdf, type ChatPdf } from '../pdf/pdfSource';

/**
 * Which files open in the plan viewer (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»): a chat's DWG or
 * DXF (not in a secret chat, whose files the server never sees), and one the client's WhatsApp group sent, read in
 * the channel's tab. Each keeps its PDF entry: «Convertir a PDF» shows it where nothing may be posted. PURE.
 */
export type ChatPlan = {
  seq: number;
  name: string;
  meta: string;
  /** The plan model's address and the session to ask for it. */
  url: string;
  headers: Record<string, string>;
  at: string;
  /** The DWG or DXF itself: download and «Abrir con otra app» hand this one. */
  original: { url: string; mime?: string; name: string };
  /** The same file as the server's PDF, for the PDF viewer. */
  pdf: ChatPdf;
};

type MediaLike = { url?: string; mime?: string; fileName?: string; sizeBytes?: number };
type MessageLike = { seq: number; at: string; deletedAt?: string | null; media?: MediaLike | null };

function planOf(pdf: ChatPdf, url: string, sizeBytes: number | undefined): ChatPlan | null {
  if (!pdf.plan || !pdf.original || !pdf.headers) return null;
  return { seq: pdf.seq, name: pdf.name, meta: planHeaderMeta(sizeBytes, pdf.at), url, headers: pdf.headers, at: pdf.at, original: pdf.original, pdf };
}

/** The chat's plans, by seq. */
export function chatPlans(messages: readonly MessageLike[], chat: { chatId: string; jwt: string; baseUrl: string }): ChatPlan[] {
  const sizes = new Map(messages.map((message) => [message.seq, message.media?.sizeBytes]));
  return chatOfficeDocs(messages, chat)
    .map((pdf) => planOf(pdf, `${chat.baseUrl}${cadPlanPath(chat.chatId, pdf.seq)}`, sizes.get(pdf.seq)))
    .filter((plan): plan is ChatPlan => plan !== null);
}

type GroupMessageLike = Pick<WhatsappGroupMessage, 'id' | 'at' | 'kind' | 'media'>;

/** A DWG or DXF of the client's WhatsApp group, for the tab's plan viewer; null for anything else. */
export function whatsappGroupPlan(message: GroupMessageLike, target: { jwt: string; spaceId: string; clientId: string }, baseUrl: string): ChatPlan | null {
  if (!message.media || !isCadDocument(message.media)) return null;
  const pdf = whatsappGroupPdf(message, target, baseUrl);
  return pdf ? planOf(pdf, `${baseUrl}${whatsappFilePlanPath(target.spaceId, target.clientId, message.id)}`, undefined) : null;
}
