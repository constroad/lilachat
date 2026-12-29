import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Loader2, Paperclip, RotateCw, Send, TriangleAlert, X } from 'lucide-react';
import { newAlbumId, whatsappEntryMedia, whatsappTabGallery, whatsappViewableOf, WHATSAPP_ADMIN_ONLY, WHATSAPP_CAPTION_MAX, whatsappCounts, whatsappOutgoing, whatsappUploadsFor, whatsappCountsLine, whatsappHeaderLine, whatsappPeopleLine, whatsappRetryOf, whatsappGroupFiles, whatsappTimeline, isCadDocument, isWhatsappConvertible, planHeaderMeta, readableFileName, whatsappFilePdfPath, whatsappFilePlanPath, whatsappFileThumbPath, type WhatsappGroupMessage } from '@lilachat/shared';
import { CHAT_TEXT, GroupMessageWeb, type TabPictureOpeners } from './WhatsappGroupWeb';
import { WhatsappTabPicturesWeb } from './WhatsappTabPicturesWeb';
import { usePortalFileViewer } from '../PortalFileViewer';
import { PdfViewer } from '../../../chat/PdfViewer';
import { PlanViewerWeb } from '../../../plan/PlanViewerWeb';
import type { MensajeEnPantalla } from '../../../chat/types';
import { comoMensaje, usePendientesDeArchivos } from '../../../chat/colaDeArchivos';
import { colaDeArchivosWeb } from '../../../chat/colaDeArchivosWeb';
import { stageFiles } from '../../../chat/stagedFiles';
import { StagedFilesWeb } from '../../../chat/StagedFilesWeb';
import { ComposerCameraButton } from '../../../chat/camera/ComposerCameraButton';
import { GlassButton, WritingBar, WritingField, WritingPill } from '../../../chat/writingBar/WritingBar';
import { useWritingField } from '../../../chat/writingBar/useWritingField';
import { TAB_BODY, TAB_SCROLL } from '../ClientTabPartsWeb';
import { answerWhatsappOffer, whatsappTimeOf, writeToWhatsapp, type ClientWhatsappView, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';
import { choiceOf } from './useWhatsappAsk';
import { GroupChooser, WA_FILLED, WhatsappThumb } from './WhatsappPartsWeb';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * The «WhatsApp» tab of a client's channel, only for a space's admin (José 23/12, approved prototype): the group,
 * what «Ahora no» left (its «Enviar» goes back to the chat with the banner), what went, and a box to write to the
 * group as the company.
 */
export { WhatsappOfferBanner, WhatsappPendingPill } from './WhatsappBannerWeb';

type Lookup = ReadonlyMap<number, MensajeEnPantalla>;


const filesLine = (entry: WhatsappLogEntry): string => whatsappCountsLine(whatsappCounts(entry.files.map((one) => one.kind)));

function GroupHead({ name, reads, people }: { name: string; reads: boolean; people: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[20px] bg-surface px-3 py-2.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-en-linea/15 text-en-linea"><WhatsappIcon size={20} /></span>
      <div className="min-w-0">
        <b className="block truncate text-[14.5px] leading-tight text-on-surface">{name}</b>
        <small className="block text-[12.5px] text-on-surface-variant">{whatsappHeaderLine(reads)}</small>
        {people ? <small data-testid="whatsapp-personas" className="block truncate text-[12.5px] text-on-surface-variant">{people}</small> : null}
      </div>
    </div>
  );
}

function PendingCard({ seqs, bySeq, onSend }: { seqs: readonly number[]; bySeq: Lookup; onSend: () => void }) {
  return (
    <div data-testid="whatsapp-pendientes" className="oneui-chat-rise flex flex-col gap-2.5 rounded-[20px] border border-dashed border-en-linea/45 bg-surface px-3 py-3">
      <div className="flex items-center gap-2">
        <Clock size={20} aria-hidden className="shrink-0 text-on-surface-variant" />
        <b className="min-w-0 flex-1 text-[14px] text-on-surface">{`${seqs.length} del chat sin enviar`}</b>
        <button type="button" data-testid="whatsapp-pendientes-enviar" onClick={onSend} className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] ${WA_FILLED}`}>
          <Send size={16} aria-hidden /> Enviar
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {seqs.map((seq) => <WhatsappThumb key={seq} message={bySeq.get(seq)} className="h-[50px] w-[50px] rounded-xl" />)}
      </div>
      <small className="text-[12.5px] text-on-surface-variant">Se quedan aquí 7 días. También: mantén presionada la foto en el chat o usa el menú de la foto en el chat.</small>
    </div>
  );
}

function StatusMark({ status }: { status: WhatsappLogEntry['status'] }) {
  if (status === 'sending') return <Clock size={15} aria-label="Enviando…" className="shrink-0 animate-spin text-on-surface-variant motion-reduce:animate-none" />;
  if (status === 'failed') return <TriangleAlert size={15} aria-label="No se pudo enviar" className="shrink-0 text-error" />;
  return <Check size={15} aria-label="Enviado" className="shrink-0 text-en-linea" />;
}

type EntryRetry = { onRetry?: () => void; busy: boolean; error?: string };

/**
 * One's own bubble tinted WhatsApp green (José 29/12: as a channel's photo bubble): its photos and videos whole, one
 * with its shape or several as the chat's album, a document as its small tile, and the caption at the chat's size.
 */
function LogEntry({ entry, bySeq, retry, pictures }: { entry: WhatsappLogEntry; bySeq: Lookup; retry: EntryRetry; pictures: TabPictureOpeners }) {
  const problem = retry.error || entry.message;
  const media = entry.kind === 'files' ? whatsappEntryMedia(entry, pictures.lookup) : { pictures: [], others: [] };
  const pictured = media.pictures.length > 0;
  const inset = pictured ? 'px-2' : '';
  return (
    <li data-testid={`whatsapp-entrada-${entry.id}`} className={`wa-entry-in ml-auto flex max-w-[84%] flex-col gap-1.5 rounded-[20px] rounded-br-md bg-en-linea/15 pb-1.5 ${pictured ? 'px-1 pt-1' : 'px-3 pt-2'}`}>
      {entry.kind === 'files' ? (
        <div role="group" aria-label={filesLine(entry)} className="flex flex-col gap-1.5">
          {pictured ? <WhatsappTabPicturesWeb pictures={media.pictures} seqOf={pictures.seqOf} onOpen={pictures.onOpen} /> : null}
          {media.others.length ? (
            <div className={`grid grid-cols-[repeat(4,46px)] gap-[3px] ${inset}`}>
              {media.others.map((file) => <WhatsappThumb key={`${file.seq}-${file.file ?? ''}`} message={file.thumbUrl ? { kind: file.kind, media: { thumbUrl: file.thumbUrl } } : bySeq.get(file.seq)} kind={file.kind} className="h-[46px] w-[46px] rounded-lg" />)}
            </div>
          ) : null}
        </div>
      ) : null}
      {entry.text ? <p data-testid={`whatsapp-texto-${entry.id}`} className={`whitespace-pre-wrap break-words text-on-surface ${CHAT_TEXT} ${inset}`}>{entry.text}</p> : null}
      <p className={`flex items-center justify-end gap-1.5 text-[11.5px] text-on-surface-variant ${inset}`}>
        {`${entry.by} · ${whatsappTimeOf(entry.at)}`}
        <StatusMark status={entry.status} />
      </p>
      {problem ? <p data-testid={`whatsapp-reintento-error-${entry.id}`} className={`text-[12px] text-error ${inset}`}>{problem}</p> : null}
      {retry.onRetry ? (
        <button type="button" data-testid={`whatsapp-reintentar-${entry.id}`} onClick={retry.onRetry} disabled={retry.busy} aria-busy={retry.busy} className={`flex h-9 items-center gap-1.5 self-end rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] disabled:opacity-60 ${pictured ? 'mr-1' : ''} ${WA_FILLED}`}>
          {retry.busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Enviar de nuevo
        </button>
      ) : null}
    </li>
  );
}

/** The chat's own file queue: what the box sends goes up there, as any photo of the channel. */
type FileQueue = typeof colaDeArchivosWeb;
type Waiting = ReturnType<typeof usePendientesDeArchivos>[number];
const MEDIA = /^(image|video)\//;

/**
 * A send from the box still going up (José 24/12): its own bubble with the browser's copies, «Subiendo…» while the
 * queue takes it and, if a file was refused, why, with «Reintentar» and «Quitar». Once all of it is up the server
 * lists it in the log, and this one leaves.
 */
function OutgoingEntry({ items, queue }: { items: readonly Waiting[]; queue: FileQueue }) {
  const failed = items.filter((one) => one.fallo);
  const caption = items.map((one) => one.caption).find(Boolean);
  return (
    <li data-testid="whatsapp-subiendo" className="wa-entry-in ml-auto flex max-w-[84%] flex-col gap-1.5 rounded-[20px] rounded-br-md bg-en-linea/15 px-3 pb-1.5 pt-2">
      <div className="grid grid-cols-[repeat(4,46px)] gap-[3px]">
        {items.map((one) => <WhatsappThumb key={one.clientKey} message={comoMensaje(one, '')} className="h-[46px] w-[46px] rounded-lg" />)}
      </div>
      {caption ? <p className="whitespace-pre-wrap break-words text-[15px] text-on-surface">{caption}</p> : null}
      <p className={`flex items-center justify-end gap-1.5 text-[11.5px] ${failed.length ? 'text-error' : 'text-on-surface-variant'}`}>
        {failed[0]?.fallo ?? 'Subiendo…'}
        {failed.length ? <TriangleAlert size={15} aria-hidden className="shrink-0" /> : <Clock size={15} aria-hidden className="shrink-0 animate-spin motion-reduce:animate-none" />}
      </p>
      {failed.length ? (
        <div className="flex justify-end gap-2">
          <button type="button" data-testid="whatsapp-subida-quitar" onClick={() => failed.forEach((one) => queue.descartar(one.clientKey))} className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-[13.5px] font-bold text-on-surface transition-transform active:scale-[0.96]">
            <X size={16} aria-hidden /> Quitar
          </button>
          <button type="button" data-testid="whatsapp-subida-reintentar" onClick={() => failed.forEach((one) => void queue.reintentar(one.clientKey))} className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] ${WA_FILLED}`}>
            <RotateCw size={16} aria-hidden /> Reintentar
          </button>
        </div>
      ) : null}
    </li>
  );
}

/**
 * The box (José 24/12: the tab could not attach nor take photos): the chat's own writing bar, aimed at the group — the
 * clip for photos, videos and files, the camera in the pill on a phone, what waits over the text, and the green send.
 * A text goes to the group at once; files go through the chat's queue, the typed text as the first one's caption, and
 * the server sends them to the group once all of them are up.
 */
function WriteBox(props: { view: ClientWhatsappView; target: WhatsappTarget; chatId: string; queue: FileQueue; onSent: () => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staged, setStaged] = useState<File[]>([]);
  const picker = useRef<HTMLInputElement | null>(null);
  const field = useWritingField();
  const choice = choiceOf(props.view, key);
  if (!choice) return null;
  const stage = (files: File[]) => files.length && setStaged((current) => stageFiles(current, files));
  const sendFiles = (caption: string) => {
    const uploads = whatsappUploadsFor(choice, staged.length, newAlbumId);
    // Two or more photos or videos are one album in the channel too, as from the chat's box.
    const albumId = staged.filter((file) => MEDIA.test(file.type)).length >= 2 ? newAlbumId() : undefined;
    staged.forEach((file, index) => void props.queue.encolar(props.chatId, file, { ...(index === 0 && caption ? { caption } : {}), ...(albumId && MEDIA.test(file.type) ? { albumId } : {}), whatsapp: uploads[index] }));
    setStaged([]);
  };
  const send = async () => {
    const clean = field.text.trim();
    if (busy) return;
    if (staged.length) {
      field.write('');
      setError(null);
      return sendFiles(clean.slice(0, WHATSAPP_CAPTION_MAX));
    }
    if (!clean) return;
    setBusy(true);
    setError(null);
    const failed = await writeToWhatsapp(props.target, { text: clean, groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}) });
    setBusy(false);
    if (failed) return setError(failed);
    field.write('');
    props.onSent();
  };
  const idle = (!field.text.trim() && !staged.length) || busy;
  return (
    <div className="shrink-0 border-t border-outline/15 bg-background px-3 pb-3 pt-2">
      <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap px-1.5 text-[12.5px] text-on-surface-variant">
          <span>Escribes como la empresa en</span>
          <GroupChooser choices={props.view.choices} choice={choice} onChange={setKey} testId="whatsapp-grupo" compact />
        </div>
        <input
          ref={picker}
          type="file"
          multiple
          data-testid="whatsapp-archivo"
          className="hidden"
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])];
            // Emptied: picking the same file twice in a row fires no `change`.
            event.target.value = '';
            stage(picked);
          }}
        />
        <WritingBar>
          <GlassButton data-testid="whatsapp-adjuntar" aria-label="Adjuntar fotos, videos o archivos para el grupo" onClick={() => picker.current?.click()}>
            <Paperclip size={21} aria-hidden />
          </GlassButton>
          <WritingPill
            strip={staged.length ? <StagedFilesWeb files={staged} onRemove={(index) => setStaged((current) => current.filter((_, at) => at !== index))} onPreview={() => field.focus()} /> : null}
            trail={<ComposerCameraButton onShot={(file) => stage([file])} />}
          >
            <WritingField field={field} testId="whatsapp-texto" placeholder="Mensaje para el grupo" onEnter={() => void send()} onFiles={(files) => stage(files)} mentions={false} />
          </WritingPill>
          <button type="button" data-testid="whatsapp-enviar" aria-label="Enviar al grupo" disabled={idle} onMouseDown={(event) => event.preventDefault()} onClick={() => void send()} className={`grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full shadow-md transition-transform active:scale-[0.94] disabled:opacity-40 ${WA_FILLED}`}>
            {busy ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Send size={20} aria-hidden />}
          </button>
        </WritingBar>
        {error ? <p data-testid="whatsapp-error" className="px-1.5 text-[13px] text-error">{error}</p> : null}
      </div>
    </div>
  );
}

/** The chat tab with the banner on those photos and, from a retry, the message of the line that failed. */
type SendPending = (seqs: number[], message?: string) => void;

/**
 * «Enviar de nuevo» of a failed line: a person's photos go to the chat with the banner on what did not go and the
 * line's message (José 24/12, 26/12);
 * a bot's photo or video posts its own send again, with its message and group (José 25/12: it took the person's path
 * and did nothing). The new line comes back by the socket; a refusal stays under the line.
 */
function useLogRetry(view: ClientWhatsappView, target: WhatsappTarget | null, onSendPending: SendPending, onChanged: () => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  return (entry: WhatsappLogEntry): EntryRetry => {
    const retry = whatsappRetryOf(entry, view);
    const run = async () => {
      if (!retry || busy) return;
      if (retry.kind === 'sheet') return retry.message ? onSendPending(retry.seqs, retry.message) : onSendPending(retry.seqs);
      if (!target) return;
      setBusy(entry.id);
      const failed = await answerWhatsappOffer(target, retry.body);
      setBusy(null);
      // An empty one clears the last refusal of that line.
      setErrors((before) => ({ ...before, [entry.id]: failed ?? '' }));
      if (!failed) onChanged();
    };
    return { ...(retry ? { onRetry: () => void run() } : {}), busy: busy === entry.id, ...(errors[entry.id] ? { error: errors[entry.id] } : {}) };
  };
}

/**
 * Every photo and video of the tab as one gallery (José 29/12): what Obrix sent and what the group wrote, in order.
 * `seqOf` gives a picture's place (1, 2…; 0 when it is none), `onOpen` opens the chat's viewer there.
 */
function tabPictures(timeline: ReturnType<typeof whatsappTimeline<WhatsappLogEntry>>, lookup: Lookup, open: ReturnType<typeof usePortalFileViewer>['open']): TabPictureOpeners {
  const gallery = whatsappTabGallery(timeline, lookup);
  const places = new Map(gallery.map((picture, index) => [picture.key, index + 1]));
  const files = gallery.map(whatsappViewableOf);
  const onOpen = (seq: number) => {
    const file = files[seq - 1];
    if (file) open(file, files);
  };
  return { lookup, seqOf: (key) => places.get(key) ?? 0, onOpen };
}

type TabProps = { view: ClientWhatsappView | null; target: WhatsappTarget | null; chatId: string; /** The chat's file queue; tests bring their own. */ queue?: FileQueue; bySeq: Lookup; onChanged: () => void; /** The pending card's «Enviar»: the chat tab, with the banner on those (and a retry's message). */ onSendPending: SendPending };

function TabBody({ view, target, bySeq, onSendPending, onChanged, outgoing, queue }: Pick<TabProps, 'target' | 'bySeq' | 'onSendPending' | 'onChanged'> & { view: ClientWhatsappView; outgoing: ReturnType<typeof whatsappOutgoing<Waiting>>; queue: FileQueue }) {
  const head = choiceOf(view, null);
  const pending = view.pending;
  // What Obrix sent and what the group wrote, in one timeline (José 24/12).
  const timeline = whatsappTimeline(view.log, view.group);
  const manyGroups = new Set(view.choices.map((one) => one.group.id)).size > 1;
  // A group photo or video opens in the chat's viewer, swiping among the group's (José 25/12), not in a new tab.
  const viewer = usePortalFileViewer();
  const groupFiles = whatsappGroupFiles(view.group?.messages ?? []);
  // José 29/12: a Word, Excel or plan of the group shows as the PDF the server makes of it, for this admin only.
  const [pdfOf, setPdfOf] = useState<WhatsappGroupMessage | null>(null);
  // A plan opens in the plan viewer (José 29/12); its chip, and the viewer's «Convertir a PDF», show the PDF. Nothing is posted.
  const [planOf, setPlanOf] = useState<WhatsappGroupMessage | null>(null);
  const groupMessage = (id: string) => view.group?.messages.find((one) => one.id === id);
  const pictures = tabPictures(timeline, bySeq, viewer.open);
  const cadCard = target ? { jwt: target.jwt, thumbPathOf: (id: string) => whatsappFileThumbPath(target.spaceId, target.clientId, id) } : undefined;
  const openGroupPdf = (id: string) => {
    const message = groupMessage(id);
    if (message && target && isWhatsappConvertible(message)) setPdfOf(message);
  };
  const openGroupFile = (id: string) => {
    const message = groupMessage(id);
    if (message && target && isCadDocument(message.media ?? {})) return setPlanOf(message);
    if (message && target && isWhatsappConvertible(message)) return setPdfOf(message);
    // A photo or video swipes across every picture of the tab (José 29/12); a document among the group's files.
    const seq = pictures.seqOf(id);
    if (seq > 0) return pictures.onOpen(seq);
    const tapped = groupFiles.find((one) => one.id === id);
    if (tapped) viewer.open(tapped.file, groupFiles.map((one) => one.file));
  };
  const retryOf = useLogRetry(view, target, onSendPending, onChanged);
  return (
    <>
      {head ? <GroupHead name={head.group.name} reads={Boolean(view.group)} people={whatsappPeopleLine(view.group?.people ?? [])} /> : null}
      {pending?.seqs.length ? <PendingCard seqs={pending.seqs} bySeq={bySeq} onSend={() => onSendPending(pending.seqs)} /> : null}
      {!timeline.length && !pending?.seqs.length && !outgoing.length ? (
        <p data-testid="whatsapp-vacio" className="pt-8 text-center text-[14px] text-on-surface-variant">
          Aquí queda lo que se envía al grupo de WhatsApp del cliente.
        </p>
      ) : null}
      {timeline.length || outgoing.length ? (
        <ul className="flex flex-col gap-2 pt-1">
          {timeline.map((item) => (item.side === 'mine' ? <LogEntry key={item.entry.id} entry={item.entry} bySeq={bySeq} retry={retryOf(item.entry)} pictures={pictures} /> : <GroupMessageWeb key={item.message.id} message={item.message} showGroup={manyGroups} onOpen={openGroupFile} onOpenPdf={openGroupPdf} cad={cadCard} pictures={pictures} />))}
          {outgoing.map((one) => <OutgoingEntry key={one.batch} items={one.items} queue={queue} />)}
        </ul>
      ) : null}
      {viewer.viewer}
      {planOf?.media?.url && target ? <PlanViewerWeb jwt={target.jwt} planPath={whatsappFilePlanPath(target.spaceId, target.clientId, planOf.id)} header={{ name: readableFileName(planOf.media.fileName), meta: planHeaderMeta(undefined, planOf.at), viewOnly: true }} downloadUrl={planOf.media.url} fileName={readableFileName(planOf.media.fileName)} convert={null} viewPdf={() => setPdfOf(planOf)} covered={pdfOf !== null} onClose={() => setPlanOf(null)} /> : null}
      {pdfOf?.media?.url && target ? <PdfViewer jwt={target.jwt} chatId="" seq={0} office plan={isCadDocument(pdfOf.media)} path={whatsappFilePdfPath(target.spaceId, target.clientId, pdfOf.id)} fileName={pdfOf.media.fileName ?? 'Documento'} downloadUrl={pdfOf.media.url} onClose={() => setPdfOf(null)} /> : null}
    </>
  );
}

export function ClientWhatsappTab(props: TabProps) {
  const { view, target } = props;
  const queue = props.queue ?? colaDeArchivosWeb;
  const end = useRef<HTMLDivElement | null>(null);
  // What the box sent and is still going up, one bubble per send (José 24/12).
  const outgoing = whatsappOutgoing(usePendientesDeArchivos(queue, props.chatId));
  const count = (view?.log.length ?? 0) + (view?.group?.messages.length ?? 0) + outgoing.length;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [count]);
  return (
    <div data-testid="pestana-whatsapp" className="flex min-h-0 flex-1 flex-col">
      <div className={TAB_SCROLL}>
        <div className={TAB_BODY}>
          {view === null ? <p className="pt-10 text-center text-sm text-on-surface-variant">Cargando…</p> : <TabBody view={view} target={target} bySeq={props.bySeq} onSendPending={props.onSendPending} onChanged={props.onChanged} outgoing={outgoing} queue={queue} />}
          <div ref={end} />
        </div>
      </div>
      {view && target && view.can_write ? <WriteBox view={view} target={target} chatId={props.chatId} queue={queue} onSent={props.onChanged} /> : null}
      {view && !view.can_write ? <p data-testid="whatsapp-solo-admins" className="shrink-0 border-t border-outline/15 bg-surface px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</p> : null}
    </div>
  );
}
