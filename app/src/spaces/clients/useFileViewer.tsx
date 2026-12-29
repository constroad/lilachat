import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { pdfPages } from '../../../modules/pdf-pages/src';
import { abrirConOtraApp } from '../../chat/guardarYCompartir';
import { PdfViewerScreen } from '../../chat/pdf/PdfViewerScreen';
import type { ChatPdf } from '../../chat/pdf/pdfSource';
import type { ChatPlan } from '../../chat/plan/planSource';
import { PlanViewerScreen } from '../../chat/plan/PlanViewerScreen';
import { VisorDelChat } from '../../chat/VisorDelChat';
import { galleryIndexOf, galleryOf, mimeOf, openingOf, pdfsOf, viewerWhenOf, type ViewableFile } from '@lilachat/shared';

type Session = { files: ViewableFile[]; url: string; /** Position in the gallery: several files may share an address. */ at: number; action?: ViewerAction; removal?: ViewerRemoval; footerOf?: ViewerFooter };
/** What goes under the photo on screen, by its url: «Antes / Después» in a service's Drive (José 08/11). */
export type ViewerFooter = (url: string) => ReactNode;
/** A PDF whose address is still being asked: the viewer is already open with its name. `onClose`: the person left before it came. */
export type AwaitedPdf = { name: string; onClose: () => void };
/** `url`: the file on screen when it was pressed (José 25/12: «Enviar al grupo» of that photo). */
export type ViewerAction = { label: string; onPress: (url: string) => void };
/** «Eliminar» of the viewer: it always asks about the file on screen, never the one that opened it. */
export type ViewerRemoval = { canRemove: (url: string) => boolean; remove: (url: string) => void };

const NOTICE_MS = 4000;
/** The viewer has nothing to delete here: these are Portal's files. */
const cannotDelete = async () => ({ ok: false, motivo: 'Este archivo es del Portal.' });

/**
 * Opens a Portal file inside Lilachat (José 30/10): photos and videos in the
 * chat's viewer (swiping among `siblings`), PDFs in the PDF viewer, and the
 * rest with the phone's app. `viewer` goes once in the screen.
 */
export function useFileViewer() {
  const [session, setSession] = useState<Session | null>(null);
  const [awaited, setAwaited] = useState<AwaitedPdf | null>(null);
  /** A PDF the server makes of a document (José 29/12: a plan of the client's WhatsApp group), with its session. */
  const [served, setServed] = useState<ChatPdf | null>(null);
  /** A DWG or DXF in the plan viewer (José 29/12): view only here; «Convertir a PDF» shows its PDF over it. */
  const [servedPlan, setServedPlan] = useState<ChatPlan | null>(null);
  const [notice, setNotice] = useState('');
  const say = useCallback((text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(''), NOTICE_MS);
  }, []);

  const open = useCallback((file: ViewableFile, siblings?: readonly ViewableFile[], action?: ViewerAction, removal?: ViewerRemoval, footerOf?: ViewerFooter) => {
    const opening = openingOf(mimeOf(file));
    setAwaited(null);
    setServed(null);
    const picked = { ...(removal ? { removal } : {}), ...(footerOf ? { footerOf } : {}), ...(action ? { action: { label: action.label, onPress: (url: string) => { setSession(null); action.onPress(url); } } } : {}) };
    if (opening === 'gallery' || (opening === 'pdf' && pdfPages)) {
      const files = [...(siblings ?? [file])];
      return setSession({ files, url: file.url, at: galleryIndexOf(galleryOf(files), file), ...picked });
    }
    void abrirConOtraApp({ url: file.url, cuando: new Date(), mime: mimeOf(file), seq: 0, nombre: file.name }).then((result) => {
      if (!result.ok) say(result.motivo);
    });
  }, [say]);

  const photos = useMemo(() => galleryOf(session?.files ?? []).map((file, index) => ({ url: file.url, autor: file.name, cuando: viewerWhenOf(file.when), seq: index + 1, mia: session?.removal?.canRemove(file.url) ?? false, cuandoReal: new Date(), mime: mimeOf(file), nombre: file.name, ...(file.thumbUrl ? { miniatura: file.thumbUrl } : {}) })), [session]);
  const pdfs = useMemo(() => pdfsOf(session?.files ?? []).map((file, index) => ({ seq: index + 1, url: file.url, name: file.name, at: new Date().toISOString(), mime: 'application/pdf' })), [session]);
  const awaitedPdf = useMemo(() => (awaited ? { seq: 0, url: '', name: awaited.name, at: new Date().toISOString(), mime: 'application/pdf', awaited: true as const } : null), [awaited]);
  const photoSeq = session && photos[session.at]?.url === session.url ? session.at + 1 : (photos.find((photo) => photo.url === session?.url)?.seq ?? null);
  const pdf = pdfs.find((one) => one.url === session?.url) ?? null;

  const removeShown = async (seq: number) => {
    const shown = photos.find((photo) => photo.seq === seq);
    if (!session?.removal || !shown) return cannotDelete();
    session.removal.remove(shown.url);
    return { ok: true };
  };
  const moveTo = (url: string | undefined) => setSession((current) => (current && url ? { ...current, url } : null));
  const moveToPhoto = (seq: number) => setSession((current) => {
    const url = photos[seq - 1]?.url;
    return current && url ? { ...current, url, at: seq - 1 } : null;
  });
  const viewer = (
    <>
      <PlanViewerScreen plan={servedPlan} convert={null} onViewPdf={() => setServed(servedPlan?.pdf ?? null)} onClose={() => setServedPlan(null)} />
      <VisorDelChat fotos={photos} viendoSeq={photoSeq} onCambiar={(seq) => (seq === null ? setSession(null) : moveToPhoto(seq))} onEliminar={removeShown} onError={say} {...(session?.action ? { action: session.action } : {})} footer={session?.footerOf?.(session.url)} />
      <PdfViewerScreen pdf={pdf ?? served ?? awaitedPdf} others={served ? [] : pdfs} onPick={(seq) => moveTo(pdfs.find((one) => one.seq === seq)?.url)} onClose={() => { setSession(null); setServed(null); setAwaited(null); if (!pdf && !served) awaited?.onClose(); }} />
    </>
  );
  /** Opens the PDF viewer before the file is known; `open` then puts the file in it, `null` closes it. */
  /** `openServedPdf`: shows a document as the PDF the server makes of it, in the same viewer. */
  return { open, openServedPdf: setServed, openServedPlan: setServedPlan, awaitPdf: setAwaited, viewer, notice, say };
}
