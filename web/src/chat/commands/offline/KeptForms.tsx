import { useEffect, useRef, useState } from 'react';
import { Check, CloudUpload, TriangleAlert } from 'lucide-react';
import { bandMark, cssMotion, FORM_JOB_TITLE, formJobRows, formJobsLine, formSendOf, isStepForm, restoreSession, type BandMark, type CommandScope, type EphemeralAnswer, type FieldJob, type FormJobRow, type FormValues } from '@lilachat/shared';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import { Overlay } from '../../../ui/Overlay';
import { AppForm } from '../AppForm';
import { useAppFormCalls } from '../useAppFormCalls';
import { KeptPhotosContext } from './keptPhotos';
import { discardForm, forgetSent, formDesk, keptPhotoUrl, resendForm, retryForm, useFormJobs, useSentForms } from './formQueueStore';

const SENT_SHOWN_MS = 6000;
const NO_COPY = 'Para corregirlo, abre antes ese formulario una vez con señal.';
type Fix = { answer: EphemeralAnswer; values: FormValues; scope: CommandScope; photos: Record<string, string> };

/**
 * What was registered without signal and is still on the phone (José 17/12), over every screen until it goes: how many
 * wait, and what the app refused, with its reason. The APK's twin is `KeptFormsBand`.
 */
export function KeptFormsBand({ jwt }: { jwt: string }) {
  const jobs = useFormJobs();
  const sent = useSentForms();
  const [open, setOpen] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [notice, setNotice] = useState('');
  const rows = formJobRows(jobs);
  useEffect(() => {
    if (!sent.length) return undefined;
    const timer = setTimeout(forgetSent, SENT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [sent]);
  const correct = async (job: FieldJob) => {
    const opened = await reopened(job);
    if (!opened) return setNotice(NO_COPY);
    setFix(opened);
    setOpen(false);
  };
  const stuckCount = rows.filter((row) => row.state !== 'waiting').length;
  const mark = bandMark({ waiting: rows.length - stuckCount, stuck: stuckCount, sent: sent.length > 0 });
  const stuck = mark === 'alert';
  const line = formJobsLine(rows) || (sent.length ? `Enviado: ${sent.at(-1)!.label}` : '');
  const live = useSeenBefore();
  return (
    <>
      {line ? (
        <button type="button" data-testid="franja-registros" aria-live="polite" onClick={() => setOpen(rows.length > 0)} className={`flex min-h-11 shrink-0 items-center justify-center gap-2 px-4 py-1.5 text-[14px] font-semibold ${stuck ? 'bg-error text-background' : 'bg-primary text-on-primary'}`}>
          <BandIcon key={mark} mark={mark} live={live} />
          <span key={line} className="truncate tabular-nums" style={live ? { animation: `motion-word-rise ${cssMotion('liveMark')} both` } : undefined}>{line}</span>
        </button>
      ) : null}
      {open && rows.length ? <KeptFormsSheet rows={rows} notice={notice} onFix={(key) => void correct(jobs.find((job) => job.key === key)!)} onClose={() => setOpen(false)} /> : null}
      {fix ? <FixForm key={fix.answer.commandId} jwt={jwt} fix={fix} onClose={() => setFix(null)} /> : null}
    </>
  );
}

/**
 * The band's mark (José 17/12): a cloud while some wait, a check that grows in once all went, never a check with one
 * refused (`bandMark`). The count rises into place as it goes down. Only what changes live moves.
 */
function BandIcon({ mark, live }: { mark: BandMark; live: boolean }) {
  const Icon = mark === 'done' ? Check : mark === 'alert' ? TriangleAlert : CloudUpload;
  return <Icon size={17} data-testid={`franja-marca-${mark}`} className="shrink-0" aria-hidden style={live && mark === 'done' ? { animation: `motion-mark-grow ${cssMotion('liveMark')} both` } : undefined} />;
}

/** False on the first render: the band as it was when the screen opened does not move. */
function useSeenBefore(): boolean {
  const seen = useRef(false);
  useEffect(() => {
    seen.current = true;
  }, []);
  return seen.current;
}

async function reopened(job: FieldJob): Promise<Fix | null> {
  const back = await formDesk.reopen(job);
  if (!back) return null;
  const shots = Object.fromEntries(await Promise.all(Object.entries(back.files).map(async ([id, file]) => [id, { uri: await keptPhotoUrl(file), mime: file.mime, name: file.name }] as const)));
  if (isStepForm(back.answer.response?.form)) restoreSession(back.answer, back.values, shots);
  return { answer: back.answer, values: back.values, scope: formSendOf(job).scope, photos: Object.fromEntries(Object.entries(shots).map(([id, shot]) => [id, shot.uri])) };
}

const ACTION = 'min-h-11 rounded-full px-4 text-[14px] font-bold';
function KeptFormsSheet(props: { rows: readonly FormJobRow[]; notice: string; onFix: (key: string) => void; onClose: () => void }) {
  const [discarding, setDiscarding] = useState<FormJobRow | null>(null);
  const [resending, setResending] = useState<FormJobRow | null>(null);
  return (
    <Overlay look="sheet" title="Registros en el teléfono" onClose={props.onClose}>
      {props.notice ? <p role="alert" className="mb-3 rounded-[22px] bg-error/10 px-4 py-3 text-[14px] text-error">{props.notice}</p> : null}
      <ul data-testid="lista-registros" className="space-y-3">
        {props.rows.map((row) => (
          <li key={row.key} data-testid={`registro-${row.state}`} className="rounded-[22px] bg-surface p-4">
            <p className="flex items-baseline justify-between gap-3"><span className="font-bold">{row.title}</span><span className="shrink-0 text-[13px] text-on-surface-variant">{row.when}</span></p>
            <p className={`mt-1 text-[14px] ${row.state === 'waiting' ? 'text-on-surface-variant' : 'text-error'}`}>{FORM_JOB_TITLE[row.state]}. {row.text}</p>
            <div className="mt-2 flex flex-wrap justify-end gap-1">
              <button type="button" data-testid="btn-descartar-registro" onClick={() => setDiscarding(row)} className={`${ACTION} text-on-surface-variant`}>{row.state === 'doubt' ? 'Ya está registrado' : 'Descartar'}</button>
              {row.state === 'stuck' ? <button type="button" data-testid="btn-reintentar-registro" onClick={() => void retryForm(row.key)} className={`${ACTION} bg-primary/10 text-primary`}>Reintentar</button> : null}
              {row.state === 'refused' ? <button type="button" data-testid="btn-corregir-registro" onClick={() => props.onFix(row.key)} className={`${ACTION} bg-primary/10 text-primary`}>Corregir</button> : null}
              {row.state === 'doubt' ? <button type="button" data-testid="btn-reenviar-registro" onClick={() => setResending(row)} className={`${ACTION} bg-primary/10 text-primary`}>Enviar de nuevo</button> : null}
            </div>
          </li>
        ))}
      </ul>
      {discarding ? <ConfirmDialog title={discarding.state === 'doubt' ? '¿Ya está registrado?' : '¿Descartar el registro?'} text="Se borra del teléfono con sus fotos." confirmLabel="Borrar" onConfirm={() => { void discardForm(discarding.key); setDiscarding(null); }} onCancel={() => setDiscarding(null)} /> : null}
      {resending ? <ConfirmDialog title="¿Enviar de nuevo?" text="Revisa antes que no esté registrado: si ya está, quedará dos veces." confirmLabel="Enviar de nuevo" onConfirm={() => { void resendForm(resending.key); setResending(null); }} onCancel={() => setResending(null)} /> : null}
    </Overlay>
  );
}

/** The refused form again, with what it had; leaving it without sending keeps it where it was. */
function FixForm({ jwt, fix, onClose }: { jwt: string; fix: Fix; onClose: () => void }) {
  const [answers, setAnswers] = useState<EphemeralAnswer[]>([fix.answer]);
  const scope = useRef<CommandScope | null>(fix.scope);
  const calls = useAppFormCalls({ jwt, scope, setAnswers, setOpenFormId: () => undefined });
  const answer = answers.find((one) => one.state === 'form');
  const close = () => {
    void formDesk.close(fix.answer.commandId);
    onClose();
  };
  useEffect(() => {
    if (!answer) close();
  }, [answer]);
  if (!answer) return null;
  return <KeptPhotosContext.Provider value={fix.photos}><AppForm answer={answer} initial={fix.values} onSubmit={(values) => calls.submitForm(answer, values)} onUpload={(file, stamp) => calls.uploadPhoto(answer.commandId, file, stamp)} onRefresh={(draft) => calls.refreshForm(answer, draft)} onClose={close} /></KeptPhotosContext.Provider>;
}
