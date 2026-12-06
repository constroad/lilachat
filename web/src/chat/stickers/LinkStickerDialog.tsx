import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Link2 } from 'lucide-react';
import { formatVideoLength, linkCardLine, preparingSteps, stickerLinkRefusalText, stickerLinkSourceOf, type PreparingStep, type StickerLinkJobView } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { CreateStickerFromVideo } from './CreateStickerFromVideo';
import { Heading, LinkTrimPanel } from './LinkTrimPanel';
import { cancelStickerLink, readStickerLink, startStickerLink } from './stickersApi';
import { useStickers } from './useStickers';

/** The web has no socket in this dialog: it asks how the job goes, only while it runs. */
const POLL_MS = 1_500;
/** A bit over the server's 90 s budget. */
const GIVE_UP_MS = 100_000;

type Props = { jwt: string; me: string; chatId: string; chatName: string; url: string; onClose: () => void };

const ended = (job: StickerLinkJobView | null) => job?.stage === 'ready' || job?.stage === 'failed';

/** Starts the job and follows it until it is ready or failed; leaving before that cancels it. */
function useLinkJob(jwt: string, url: string) {
  const [job, setJob] = useState<StickerLinkJobView | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const latest = useRef<StickerLinkJobView | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    const show = (next: StickerLinkJobView) => {
      latest.current = next;
      setJob(next);
    };
    const poll = async (jobId: string) => {
      const read = await readStickerLink(jwt, jobId);
      if (!alive) return;
      if (read.ok) show(read.data.job);
      if (ended(latest.current)) return;
      if (Date.now() - startedAt > GIVE_UP_MS) return setRefusal(stickerLinkRefusalText('failed'));
      timer = setTimeout(() => void poll(jobId), POLL_MS);
    };
    void startStickerLink(jwt, url).then((started) => {
      if (!alive) return;
      if (!started.ok) return setRefusal(started.message);
      show(started.data.job);
      if (!ended(started.data.job)) timer = setTimeout(() => void poll(started.data.job.id), POLL_MS);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      const left = latest.current;
      if (left && !ended(left)) void cancelStickerLink(jwt, left.id);
    };
  }, [jwt, url]);
  const error = refusal ?? (job?.stage === 'failed' ? (job.error?.message ?? stickerLinkRefusalText('failed')) : null);
  return { job, error };
}

/**
 * A sticker from a link on the web (José 06/12): the mobile designs sl-04 and
 * sl-07 in the dialogs of always (there is no desktop design). «Preparando»,
 * then «Recortar», then the clip editor that already exists with the clip.
 */
export default function LinkStickerDialog(props: Props) {
  const { job, error } = useLinkJob(props.jwt, props.url);
  const [clip, setClip] = useState<File | null>(null);
  const stickers = useStickers(props.jwt, props.me);
  if (clip) return <CreateStickerFromVideo chatName={props.chatName} initialClip={clip} onClose={props.onClose} onSave={stickers.saveVideo} voiceDoor={stickers.voiceDoor} onSend={(sticker) => stickers.send(props.chatId, sticker)} />;
  if (job?.stage === 'ready' && job.preview) return <LinkTrimPanel jwt={props.jwt} job={job} preview={job.preview} startHintMs={stickerLinkSourceOf(props.url)?.startHintMs ?? null} onClose={props.onClose} onClip={setClip} />;
  return <PreparingDialog job={job} label={stickerLinkSourceOf(props.url)?.label ?? ''} error={error} onClose={props.onClose} />;
}

/** «Preparando» (design sl-04): the link's card and three steps; an error is one line here. */
function PreparingDialog(props: { job: StickerLinkJobView | null; label: string; error: string | null; onClose: () => void }) {
  const footer = (
    <button type="button" data-testid="cancelar-sticker-enlace" onClick={props.onClose} className="h-12 w-full rounded-2xl border border-outline/25 bg-surface text-[15px] font-semibold text-on-surface hover:bg-background">
      {props.error ? 'Cerrar' : 'Cancelar'}
    </button>
  );
  return (
    <Overlay title="Desde un enlace" onClose={props.onClose} header={<Heading />} footer={footer}>
      <div data-testid="hoja-sticker-enlace" className="flex flex-col gap-5">
        <LinkCard job={props.job} label={props.label} />
        <div>
          {preparingSteps(props.job).map((step, index) => (
            <StepRow key={step.key} step={step} last={index === 2} dimmed={props.error !== null} />
          ))}
        </div>
        {props.error ? (
          <p role="alert" data-testid="error-sticker-enlace" className="flex items-start gap-2 rounded-xl bg-error/10 px-3 py-3 text-[14px] text-error">
            <AlertCircle size={18} className="mt-0.5 shrink-0" /> {props.error}
          </p>
        ) : (
          <p className="text-[14px] text-on-surface-variant">Tarda unos segundos. Si cierras esta ventana, se cancela.</p>
        )}
      </div>
    </Overlay>
  );
}

function LinkCard({ job, label }: { job: StickerLinkJobView | null; label: string }) {
  return (
    <div data-testid="tarjeta-sticker-enlace" className="flex items-center gap-3 rounded-2xl border border-outline/20 bg-surface p-3">
      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-primary/10">
        {job?.thumbnail ? <img src={job.thumbnail} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Link2 size={22} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-primary" />}
        {job?.totalMs ? <span className="absolute bottom-1 right-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">{formatVideoLength(job.totalMs)}</span> : null}
      </div>
      <div className="min-w-0 flex-1">
        {job?.title ? <p className="line-clamp-2 text-[15px] font-bold text-on-surface">{job.title}</p> : <span className="block h-4 w-4/5 animate-pulse rounded bg-background" />}
        <p className="truncate text-[13px] text-on-surface-variant">{linkCardLine(job, label)}</p>
      </div>
    </div>
  );
}

function StepRow({ step, last, dimmed }: { step: PreparingStep; last: boolean; dimmed: boolean }) {
  const active = step.status === 'active' && !dimmed;
  return (
    <div data-testid={`paso-sticker-enlace-${step.key}`} className={`flex flex-col gap-2 py-3 ${last ? '' : 'border-b border-outline/15'}`}>
      <div className="flex items-center justify-between gap-3">
        <span className={`text-[15px] ${active ? 'font-semibold text-on-surface' : step.status === 'done' ? 'text-on-surface' : 'text-on-surface-variant'}`}>{step.label}</span>
        {step.status === 'done' ? <Check size={18} className="text-primary" /> : null}
        {active && step.percent !== null ? <span className="text-[15px] font-bold tabular-nums text-primary">{step.percent} %</span> : null}
        {step.status === 'pending' ? <span className="text-[13px] text-on-surface-variant">Pendiente</span> : null}
      </div>
      {active && step.percent !== null ? (
        <span className="h-1.5 overflow-hidden rounded-full bg-background">
          <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${step.percent}%` }} />
        </span>
      ) : null}
    </div>
  );
}
