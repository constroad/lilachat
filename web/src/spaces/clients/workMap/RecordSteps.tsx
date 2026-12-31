import { useState, type ReactNode } from 'react';
import { Camera, Check, Crosshair, Flag, StickyNote } from 'lucide-react';
import { MANUAL_NOTE_MAX, RECORD_ADD_NOTE, RECORD_NOTE_PLACEHOLDER, RECORD_STEP_TEXTS, recordCta, recordReach, recordWhere, type GpsStreet, type ManualProgressDraft, type RecordBusy, type RecordWorkRow } from '@lilachat/shared';

const ROW = 'flex min-h-[60px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left';
const QUICK = 'flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-outline/25 bg-surface text-[14px] font-semibold text-on-surface disabled:opacity-60';

/** «1 · ¿Qué trabajo avanzó?»: the number in a dot, greyed while an earlier step is missing. */
function Step(props: { n: number; title: string; hint?: string; waiting?: boolean; children?: ReactNode }) {
  return (
    <section data-testid={`avance-paso-${props.n}`} className="space-y-2">
      <h3 className={`flex items-center gap-2 px-1 text-[15px] font-bold ${props.waiting ? 'text-on-surface-variant' : 'text-on-surface'}`}>
        <span aria-hidden className={`grid size-6 place-items-center rounded-full text-[12px] ${props.waiting ? 'bg-surface-variant text-on-surface-variant' : 'bg-on-surface text-surface'}`}>{props.n}</span>
        {props.title}
        {props.hint ? <span className="text-[13px] font-normal text-on-surface-variant">· {props.hint}</span> : null}
      </h3>
      {props.children}
    </section>
  );
}

function WorkRows(props: { rows: RecordWorkRow[]; workId: string | null; onWork: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={RECORD_STEP_TEXTS.work} className="space-y-1.5">
      {props.rows.map((row) => {
        const on = row.id === props.workId;
        return (
          <button key={row.id} type="button" role="radio" aria-checked={on} data-testid={`avance-manual-trabajo-${row.id}`} onClick={() => props.onWork(row.id)} className={`${ROW} border-[1.5px] ${on ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-variant'}`}>
            {/* Ringed: a near-black work (#111827) still shows its square on the dark theme. */}
            <span aria-hidden className="size-4 shrink-0 rounded-[4px] border border-outline/60" style={{ backgroundColor: row.color }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-bold text-on-surface">{row.name}</span>
              <span className="block truncate text-[13px] text-on-surface-variant">{row.doneText}</span>
            </span>
            {on ? <Check size={20} className="shrink-0 text-primary" /> : null}
          </button>
        );
      })}
    </div>
  );
}

function WhereRow(props: { streetName: string; lengthM: number; located: GpsStreet | null; onChange: () => void }) {
  return (
    <button type="button" data-testid="avance-cambiar-calle" aria-label={`${RECORD_STEP_TEXTS.change}: ${props.streetName}`} onClick={props.onChange} className={`${ROW} bg-surface-variant hover:bg-surface-variant/70`}>
      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-en-linea" />
      <span className="min-w-0 flex-1">
        <span data-testid="avance-calle-nombre" className="block truncate text-[16px] font-bold text-on-surface">{props.streetName}</span>
        <span data-testid="avance-donde" className="block truncate text-[13px] text-on-surface-variant">{recordWhere(props.located, props.lengthM)}</span>
      </span>
      <span className="text-[15px] font-semibold text-primary">{RECORD_STEP_TEXTS.change}</span>
    </button>
  );
}

export type ReachProps = { draft: ManualProgressDraft; lengthM: number; widthM?: number; streetName: string; busy: RecordBusy; percent: ReactNode; onNudge: (sign: 1 | -1) => void; onToMe: () => void; onToEnd: () => void; onChange: () => void };

function Reach(props: ReachProps) {
  const reach = recordReach(props.draft, props.lengthM, props.widthM, props.streetName);
  if (reach.done) {
    return (
      <div data-testid="avance-calle-terminada" className="space-y-2 rounded-xl bg-surface-variant p-3">
        <p className="text-[15px] font-bold text-on-surface">{`${props.streetName} ya está terminada en este trabajo`}</p>
        <button type="button" onClick={props.onChange} className="h-12 w-full rounded-xl bg-primary text-[15px] font-bold text-on-primary">Elegir otra calle</button>
      </div>
    );
  }
  const moved = props.draft.toM > props.draft.fromM;
  const atEnd = props.draft.toM >= props.lengthM;
  return (
    <div className="space-y-2 rounded-xl bg-surface-variant p-3">
      <div className="flex items-center gap-2">
        <button type="button" data-testid="avance-menos" aria-label="Menos 10 metros" disabled={!moved} onClick={() => props.onNudge(-1)} className="h-12 w-[72px] rounded-xl bg-surface text-[15px] font-bold text-on-surface disabled:opacity-40">{RECORD_STEP_TEXTS.less}</button>
        <p className="flex-1 text-center">
          <b data-testid="avance-hasta" className="block font-mono text-[24px] text-on-surface">{reach.reach}</b>
          <span className="text-[12px] text-on-surface-variant">{reach.from}</span>
        </p>
        <button type="button" data-testid="avance-mas" aria-label="Más 10 metros" disabled={atEnd} onClick={() => props.onNudge(1)} className="h-12 w-[72px] rounded-xl bg-surface text-[15px] font-bold text-on-surface disabled:opacity-40">{RECORD_STEP_TEXTS.more}</button>
      </div>
      <div className="flex gap-2">
        <button type="button" data-testid="avance-manual-gps" disabled={props.busy !== null} onClick={props.onToMe} className={QUICK}><Crosshair size={18} className="text-primary" />{props.busy === 'gps' ? 'Ubicando…' : RECORD_STEP_TEXTS.toMe}</button>
        <button type="button" data-testid="avance-toda-la-calle" disabled={props.busy !== null} onClick={props.onToEnd} className={QUICK}><Flag size={18} />{RECORD_STEP_TEXTS.toEnd}</button>
      </div>
      {props.percent}
      <p className="text-center">
        <b data-testid="avance-manual-metrado" className="block text-[17px] text-on-surface">{reach.gain}</b>
        <span data-testid="avance-manual-cambio" className="text-[13px] text-on-surface-variant">{reach.change}</span>
      </p>
    </div>
  );
}

function Extras(props: { photo: string | null; canPhoto: boolean; note: string; onPhoto: () => void; onNote: (note: string) => void }) {
  const [noting, setNoting] = useState(props.note.length > 0);
  return (
    <div className="space-y-1.5">
      {props.canPhoto ? (
        <button type="button" data-testid="avance-foto" onClick={props.onPhoto} className={`${ROW} bg-surface-variant`}>
          <Camera size={20} className={props.photo ? 'text-primary' : 'text-on-surface'} />
          <span className="flex-1">
            <span className="block text-[15px] font-bold text-on-surface">{props.photo ? RECORD_STEP_TEXTS.photoTaken : RECORD_STEP_TEXTS.takePhoto}</span>
            <span className="block truncate text-[13px] text-on-surface-variant">{props.photo ? `${props.photo} · ${RECORD_STEP_TEXTS.photoRemove}` : RECORD_STEP_TEXTS.photoHint}</span>
          </span>
          {props.photo ? <Check size={20} className="text-primary" /> : null}
        </button>
      ) : null}
      {noting ? (
        <textarea data-testid="avance-manual-nota" autoFocus value={props.note} maxLength={MANUAL_NOTE_MAX} rows={2} placeholder={RECORD_NOTE_PLACEHOLDER} onChange={(event) => props.onNote(event.target.value)} className="w-full rounded-xl border border-outline/25 bg-background p-3 text-[15px] text-on-surface outline-none focus:border-primary" />
      ) : (
        <button type="button" data-testid="avance-nota-abrir" onClick={() => setNoting(true)} className={`${ROW} bg-surface-variant`}><StickyNote size={20} /><span className="text-[15px] font-bold text-on-surface">{RECORD_ADD_NOTE}</span></button>
      )}
    </div>
  );
}

export type RecordStepsProps = { rows: RecordWorkRow[]; workName: string | null; located: GpsStreet | null; reach: ReachProps; /** The photo's file name once taken. */ photo: string | null; canPhoto: boolean; error: string | null; onWork: (id: string) => void; onPhoto: () => void; onNote: (note: string) => void; onSend: () => void };

/** The four steps and the one button that says what will be saved (José 30/12, as the APK). */
export function RecordSteps(props: RecordStepsProps) {
  const { reach } = props;
  const cta = recordCta(props.workName, reach.draft);
  return (
    <div className="space-y-4">
      <Step n={1} title={RECORD_STEP_TEXTS.work}><WorkRows rows={props.rows} workId={reach.draft.workId} onWork={props.onWork} /></Step>
      {props.workName ? (
        <>
          <Step n={2} title={RECORD_STEP_TEXTS.where}><WhereRow streetName={reach.streetName} lengthM={reach.lengthM} located={props.located} onChange={reach.onChange} /></Step>
          <Step n={3} title={RECORD_STEP_TEXTS.reach}><Reach {...reach} /></Step>
          <Step n={4} title={RECORD_STEP_TEXTS.extras} hint={RECORD_STEP_TEXTS.extrasHint}><Extras photo={props.photo} canPhoto={props.canPhoto} note={reach.draft.note} onPhoto={props.onPhoto} onNote={props.onNote} /></Step>
        </>
      ) : (
        <Step n={2} title="Dónde y hasta dónde" waiting><p data-testid="avance-espera-trabajo" className="px-1 text-[14px] text-on-surface-variant">{RECORD_STEP_TEXTS.waitWork}</p></Step>
      )}
      {props.error ? <p role="alert" data-testid="avance-manual-error" className="text-[14px] font-semibold text-error">{props.error}</p> : null}
      <button type="button" data-testid="avance-manual-enviar" disabled={!cta.ready || reach.busy !== null} onClick={props.onSend} className={`flex h-14 w-full items-center justify-center rounded-xl px-4 text-center text-[16px] font-bold ${cta.ready ? 'bg-primary text-on-primary' : 'bg-surface-variant text-on-surface-variant'} disabled:opacity-80`}>
        {reach.busy === 'main' ? 'Enviando…' : cta.label}
      </button>
    </div>
  );
}
