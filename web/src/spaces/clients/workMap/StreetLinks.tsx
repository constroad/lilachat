import { useRef, useState } from 'react';
import { ClipboardPaste, Link2 } from 'lucide-react';
import { linkEndsProblem, linkPointOf, linkProbeOf, STREET_LINK_TEXTS, type LinkedStreet, type PlaceAsk, type RoadProbe, type StreetDraft, type WorkMapPoint } from '@lilachat/shared';

const FIELD = 'h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 text-[14px] text-on-surface outline-none placeholder:text-on-surface-variant';

/** The probe the map answers and the note it leaves; `apply` takes the street (José 30/12). */
export function useStreetLinks(draft: StreetDraft, apply: (linked: LinkedStreet) => void) {
  const [probe, setProbe] = useState<RoadProbe | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const latest = useRef(draft);
  latest.current = draft;
  const onEnds = (start: WorkMapPoint, end: WorkMapPoint) => setProbe(linkProbeOf(start, end, () => latest.current, (linked) => { setProbe(null); setNote(linked?.note ?? null); if (linked) apply(linked); }));
  return { probe, note: draft.points.length ? note : null, clearNote: () => setNote(null), onEnds };
}

/** «La línea sigue la calle del mapa…» or «quedó en línea recta…», under the band's hint. */
export const LinkNote = ({ note }: { note: string | null }) => (note ? <p data-testid="editor-enlaces-nota" role="status" className="mt-1 text-[13px] font-medium">{note}</p> : null);

const canPaste = (): boolean => typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

/** One link field with «Pegar» from the clipboard when the browser allows it. */
function LinkField(props: { id: 'inicio' | 'fin'; label: string; value: string; onChange: (value: string) => void }) {
  const paste = async () => {
    // A denied clipboard leaves the field to paste by hand.
    const text = await navigator.clipboard.readText().catch(() => '');
    if (text) props.onChange(text);
  };
  return (
    <div className="mt-2 flex gap-2">
      <input data-testid={`editor-enlace-${props.id}`} value={props.value} onChange={(event) => props.onChange(event.target.value)} placeholder={props.label} aria-label={props.label} inputMode="url" className={FIELD} />
      {canPaste() ? <button type="button" data-testid={`editor-enlace-${props.id}-pegar`} onClick={() => void paste()} aria-label={`Pegar ${props.label.toLowerCase()}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-primary"><ClipboardPaste size={17} /></button> : null}
    </div>
  );
}

/**
 * «Pegar enlaces de Google Maps» in the street editor (prototype «Nuevo tramo», José 30/12): the
 * links of the start and the end. Both read, the map frames them and reads the roads under them.
 */
export function StreetLinks(props: { draft: StreetDraft; ask?: PlaceAsk; finding: boolean; onEnds: (start: WorkMapPoint, end: WorkMapPoint) => void }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  // Only while nothing is drawn yet, and not while walking with GPS.
  if (props.draft.points.length || props.draft.mode === 'gps') return null;
  if (!open) {
    return <button type="button" data-testid="editor-enlaces-abrir" onClick={() => setOpen(true)} className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-on-primary/15 text-[14px] font-semibold"><Link2 size={16} />{STREET_LINK_TEXTS.open}</button>;
  }
  const locate = async () => {
    setReading(true);
    const [first, last] = await Promise.all([linkPointOf(start, props.ask), linkPointOf(end, props.ask)]);
    setReading(false);
    if (!first.ok) return setProblem(`Inicio: ${first.message}`);
    if (!last.ok) return setProblem(`Fin: ${last.message}`);
    const apart = linkEndsProblem(first.point, last.point);
    setProblem(apart);
    if (!apart) props.onEnds(first.point, last.point);
  };
  const busy = reading || props.finding;
  return (
    <div data-testid="editor-enlaces" className="mt-2 rounded-xl bg-on-primary/15 p-3">
      <p className="text-[13px] font-semibold">{STREET_LINK_TEXTS.help}</p>
      <LinkField id="inicio" label={STREET_LINK_TEXTS.start} value={start} onChange={(value) => { setProblem(null); setStart(value); }} />
      <LinkField id="fin" label={STREET_LINK_TEXTS.end} value={end} onChange={(value) => { setProblem(null); setEnd(value); }} />
      {problem ? <p data-testid="editor-enlaces-problema" role="alert" className="mt-2 text-[12px] font-semibold">{problem}</p> : null}
      <button type="button" data-testid="editor-enlaces-ubicar" disabled={busy || !start.trim() || !end.trim()} onClick={() => void locate()} className="mt-2 h-10 w-full rounded-xl bg-on-primary text-[14px] font-semibold text-primary disabled:opacity-60">{busy ? STREET_LINK_TEXTS.finding : STREET_LINK_TEXTS.go}</button>
    </div>
  );
}
