import { Suspense, useEffect, useState, type ComponentProps } from 'react';
import { Check, ChevronLeft, MapPinPlus, X } from 'lucide-react';
import { FIELD_MARK_NOTE_MAX, FIELD_MARK_TEXTS, FIELD_MARK_TYPES, fieldMarkProblem, fieldMarkRequest, markGlyphSvg, markLabel, sendFieldMark, type MapEditSend, type MarkFix, type OfflinePackState } from '@lilachat/shared';
import { useBackCloses } from '../../../pwa/useBackCloses';
import { lazyChunk } from '../../../ui/lazyChunk';
import type { FollowFixWeb } from './fieldFollowWeb';

const WorkMapCanvas = lazyChunk(() => import('./WorkMapCanvas'));
type CanvasProps = ComponentProps<typeof WorkMapCanvas>;
const SAID_MS = 4000;
const GLYPH_PX = 30;

const fixOf = (fix: FollowFixWeb): MarkFix => ({ lat: fix.point.lat, lng: fix.point.lng, accuracyM: fix.accuracyM });
const glyphOf = (type: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markGlyphSvg(type, GLYPH_PX))}`;

/** The top of the walk: back to the progress map, its name, and the base map kept for no signal. */
function WalkBar(props: { offline: OfflinePackState; onBack: () => void }) {
  return (
    <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-2 rounded-2xl bg-surface px-2 py-1.5 shadow-md">
      <button type="button" data-testid="recorrido-volver" aria-label="Volver al avance" onClick={props.onBack} className="flex min-h-11 items-center gap-0.5 rounded-full pl-1 pr-3 text-[15px] font-bold text-primary">
        <ChevronLeft size={20} />Avance
      </button>
      <p data-testid="recorrido-titulo" className="flex-1 text-[16px] font-bold text-on-surface">Recorrido</p>
      {props.offline.kind === 'ready' ? (
        <span data-testid="recorrido-mapa-guardado" className="flex items-center gap-1.5 rounded-full bg-surface-variant px-3 py-1.5 text-[13px] font-semibold text-on-surface-variant"><Check size={15} className="text-primary" />Mapa guardado</span>
      ) : null}
    </div>
  );
}

/** «Marcar aquí»: on once the GPS has her; it opens the sheet with the point she stood on. */
/** `onFix`, only while the sheet is open: each new reading goes up, so it marks where she stands now (APK E2E 30/12). */
function MarkHereButton(props: { fix: FollowFixWeb | null; onPress: (fix: MarkFix) => void; onFix?: (fix: MarkFix | null) => void }) {
  const { fix, onFix } = props;
  useEffect(() => {
    onFix?.(fix ? fixOf(fix) : null);
  }, [fix, onFix]);
  return (
    <button type="button" data-testid="recorrido-marcar" disabled={!fix} onClick={() => fix && props.onPress(fixOf(fix))} className={`flex min-h-[52px] items-center gap-2 rounded-full px-5 text-[16px] font-bold shadow-md ${fix ? 'bg-on-surface text-surface' : 'bg-surface-variant text-on-surface-variant'}`}>
      <MapPinPlus size={20} />{fix ? FIELD_MARK_TEXTS.markHere : FIELD_MARK_TEXTS.noFix}
    </button>
  );
}

/** «¿Qué hay aquí?» (José 30/12): what it is and an optional note; it goes on the plan at the point she stood on. */
function MarkHereSheet(props: { fix: MarkFix | null; send: MapEditSend; onClose: () => void; onSaid: (text: string) => void }) {
  const [type, setType] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const problem = type ? fieldMarkProblem(type, props.fix, note) : null;
  const save = async () => {
    if (!type || problem || !props.fix) return;
    setSaving(true);
    const result = await props.send(fieldMarkRequest(type, props.fix, note, crypto.randomUUID()), sendFieldMark);
    setSaving(false);
    if (!result?.ok) return setFailed(result?.message || FIELD_MARK_TEXTS.sendFailed);
    props.onSaid(FIELD_MARK_TEXTS.saved(markLabel(type)));
    props.onClose();
  };
  const ready = Boolean(type) && !problem && !saving;
  // A tap outside or Back with a note written keeps the sheet: she would lose what she typed.
  const leave = () => { if (!note.trim()) props.onClose(); };
  useBackCloses(true, leave);
  // Its own sheet over the walk: the app's dialogs sit under a full-screen map.
  return (
    <div className="absolute inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center" onClick={leave}>
      <section data-testid="marcar-hoja" role="dialog" aria-modal="true" aria-label={FIELD_MARK_TEXTS.title} onClick={(event) => event.stopPropagation()} className="max-h-[88%] w-full space-y-3 overflow-y-auto rounded-t-[28px] bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:max-w-md sm:rounded-[28px]">
        <header className="flex items-center gap-2">
          <h2 className="flex-1 text-lg font-extrabold text-on-surface">{FIELD_MARK_TEXTS.title}</h2>
          <button type="button" data-testid="marcar-cerrar" aria-label="Cerrar" onClick={props.onClose} className="grid size-10 place-items-center rounded-full text-on-surface-variant hover:bg-surface-variant"><X size={18} /></button>
        </header>
        <p data-testid="marcar-donde" className="text-[14px] text-on-surface-variant">{FIELD_MARK_TEXTS.where(props.fix?.accuracyM ?? null)}</p>
        <div className="grid grid-cols-4 gap-2">
          {FIELD_MARK_TYPES.map((one) => (
            <button key={one.id} type="button" data-testid={`marcar-tipo-${one.id}`} aria-pressed={type === one.id} onClick={() => setType(one.id)} className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-xl border-2 ${type === one.id ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-variant'}`}>
              <img src={glyphOf(one.id)} alt="" width={GLYPH_PX} height={GLYPH_PX} />
              <span className="max-w-full truncate px-1 text-[12px] font-semibold text-on-surface">{one.label}</span>
            </button>
          ))}
        </div>
        <input data-testid="marcar-nota" value={note} onChange={(event) => setNote(event.target.value)} maxLength={FIELD_MARK_NOTE_MAX} placeholder={type === 'otro' ? FIELD_MARK_TEXTS.noteForOther : FIELD_MARK_TEXTS.notePlaceholder} className="min-h-12 w-full rounded-xl bg-surface-variant px-4 text-[16px] text-on-surface outline-none" />
        {problem || failed ? <p data-testid="marcar-problema" role="alert" className="text-[14px] font-semibold text-error">{problem ?? failed}</p> : null}
        <button type="button" data-testid="marcar-guardar" disabled={!ready} onClick={() => void save()} className={`flex min-h-14 w-full items-center justify-center rounded-xl text-[16px] font-bold ${ready ? 'bg-primary text-on-primary' : 'bg-surface-variant text-on-surface-variant'}`}>
          {saving ? 'Guardando…' : FIELD_MARK_TEXTS.save}
        </button>
      </section>
    </div>
  );
}

/**
 * «Recorrer obra» (José 30/12, as the APK): the whole window is the map, already following her, with the
 * «dónde estoy» chip and «Marcar aquí» for what she finds on the road. «Avance» goes back to the progress map.
 */
export function WalkMapWeb(props: { canvas: Omit<CanvasProps, 'expanded' | 'followFirst' | 'foot' | 'controlsInset'>; offline: OfflinePackState; send?: MapEditSend; onClose: () => void }) {
  // The sheet takes her live reading while it is open: the first one may be the phone's last known, ±100 m.
  const [marking, setMarking] = useState(false);
  const [liveFix, setLiveFix] = useState<MarkFix | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useBackCloses(true, props.onClose);
  useEffect(() => {
    if (!said) return undefined;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);
  const { send } = props;
  return (
    <div data-testid="recorrido" className="fixed inset-0 z-50 bg-surface-variant">
      <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-surface-variant" />}>
        <WorkMapCanvas {...props.canvas} expanded followFirst foot={send ? (fix) => <MarkHereButton fix={fix} onPress={(at) => { setLiveFix(at); setMarking(true); }} onFix={marking ? setLiveFix : undefined} /> : undefined} />
      </Suspense>
      <WalkBar offline={props.offline} onBack={props.onClose} />
      {said ? <p data-testid="recorrido-aviso" role="status" className="pointer-events-none absolute inset-x-3 top-20 z-10 mx-auto w-fit rounded-xl bg-on-surface px-4 py-2.5 text-[14px] font-semibold text-surface">{said}</p> : null}
      {send && marking ? <MarkHereSheet fix={liveFix} send={send} onClose={() => setMarking(false)} onSaid={setSaid} /> : null}
    </div>
  );
}
