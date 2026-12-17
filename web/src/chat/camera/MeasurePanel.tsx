import { useEffect, useState } from 'react';
import { Check, LoaderCircle, Minus, Plus } from 'lucide-react';
import { figureIsLong, temperatureDraft, temperatureRead, temperatureStepped, temperatureTyped, temperatureWords, watchReading, type TemperatureDraft, type ThermometerShot } from '@lilachat/shared';
import { WIDE } from './CameraControls';
import { GLASS } from './glass';

/** A number the photo shows, read and corrected over it (a thermometer). `save`: why not, or null once saved. */
export type WebMeasure = { saved: number | null; /** Its photo, already kept: it opens over it. */ picture?: string; read: (file: File) => ThermometerShot; save: (draft: TemperatureDraft, shot: ThermometerShot | null) => Promise<string | null> };

const ROUND = 'grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15';

/**
 * The number over its own photo, without leaving the camera (José 17/12), as in the APK. What was read is a proposal: only the person's button saves it.
 */
export function MeasurePanel(props: { measure: WebMeasure; /** Being read; null by hand or over the one Portal already has. */ shot: ThermometerShot | null; backLabel: string; onBack: () => void; onSaved: () => void }) {
  const { measure, shot } = props;
  const [draft, setDraft] = useState(() => temperatureDraft(measure.saved, shot ? 'photo' : 'nothing'));
  const [hint, setHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (!shot) return;
    return watchReading(shot, { hint: setHint, busy: setReading, read: (value) => setDraft((before) => temperatureRead(before, value)) });
  }, [shot]);
  const { title, button, save } = temperatureWords(draft);
  const keep = async () => {
    setSaving(true);
    const problem = await measure.save(draft, shot).catch(() => 'No se guardó. Inténtalo de nuevo.');
    if (problem === null) return props.onSaved();
    setHint(problem);
    setSaving(false);
  };
  return (
    <form data-testid="medida-en-camara" className="w-full space-y-2.5" onSubmit={(event) => (event.preventDefault(), save && !saving ? void keep() : undefined)}>
      {reading ? <span aria-hidden data-testid="leyendo-foto" className="camera-scan pointer-events-none fixed inset-x-0 top-[12%] h-24" /> : null}
      <div className={`space-y-2 rounded-[32px] p-3 ${GLASS}`}>
        <p role="status" data-testid="aviso-lectura" className="flex items-center justify-center gap-2 text-center text-[15px] font-semibold">{reading ? <><LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" />Leyendo el número…</> : hint || title}</p>
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Bajar un grado" onClick={() => setDraft(temperatureStepped(draft, -1))} className={ROUND}><Minus size={28} /></button>
          <label className="flex items-baseline gap-1"><input data-testid="temperatura" inputMode="decimal" enterKeyHint="done" aria-label="Temperatura en grados" placeholder={reading ? '···' : '—'} value={draft.typed} onFocus={(event) => event.target.select()} onChange={(event) => setDraft(temperatureTyped(draft, event.target.value))} className={`w-32 rounded-2xl bg-transparent text-center font-extrabold tabular-nums tracking-tight text-white outline-none placeholder:text-white/60 ${reading && !draft.typed ? 'motion-safe:animate-pulse' : ''} focus:bg-white/10 ${figureIsLong(draft.typed) ? 'text-[38px]' : 'text-[54px]'} leading-tight`} /><small className="text-xl font-bold">°C</small></label>
          <button type="button" aria-label="Subir un grado" onClick={() => setDraft(temperatureStepped(draft, 1))} className={ROUND}><Plus size={28} /></button>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1.5fr] gap-2.5">
        <button type="button" data-testid="volver-a-tomar" onClick={props.onBack} className={`${WIDE} ${GLASS}`}>{props.backLabel}</button>
        <button type="submit" data-testid="guardar-temperatura" disabled={!save || saving} className={`${WIDE} whitespace-nowrap bg-white landscape:gap-1.5 landscape:px-2 landscape:text-[15px] text-black disabled:opacity-50`}>{save ? <Check size={22} strokeWidth={3} /> : null}{saving ? 'Guardando…' : save ? button : reading ? 'Espera o escribe' : 'De 80 a 200 °C'}</button>
      </div>
    </form>
  );
}
