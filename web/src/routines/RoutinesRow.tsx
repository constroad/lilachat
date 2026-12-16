import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { ROUTINE_NOTE_MAX, quietHoursLabel, quietHoursOf, type ContactNote, type QuietHours } from '@lilachat/shared';
import { ListCard, SectionLabel } from '../ui/ListCard';
import { SettingsSwitchRow } from '../ui/SettingsRow';
import { saveRoutines } from './routinesApi';

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DEFAULT_QUIET = { days: [1, 2, 3, 4, 5], from: '18:00', to: '08:00' };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Lima';

/**
 * «Automatizaciones» of one chat in its info panel (pending 17, design
 * `automatizaciones`), only mine: quiet on a schedule and, in a 1:1, a note
 * for the next time I talk to that person.
 */
export function RoutinesRow(props: { chatId: string; jwt: string; isDirect: boolean; name: string; quietHours?: QuietHours; contactNote?: ContactNote; onNotice: (text: string) => void }) {
  const [quiet, setQuiet] = useState<QuietHours | null>(props.quietHours ?? null);
  const [note, setNote] = useState(props.contactNote?.text ?? '');
  const [savedNote, setSavedNote] = useState(props.contactNote?.text ?? '');
  useEffect(() => {
    setQuiet(props.quietHours ?? null);
  }, [props.quietHours]);
  // The detail arrives after the panel opens: the saved note follows it.
  useEffect(() => {
    setNote(props.contactNote?.text ?? '');
    setSavedNote(props.contactNote?.text ?? '');
  }, [props.contactNote?.text]);

  const saveQuiet = async (next: QuietHours | null) => {
    const before = quiet;
    setQuiet(next);
    const failed = await saveRoutines(props.jwt, props.chatId, { quietHours: next });
    if (failed) {
      setQuiet(before);
      props.onNotice(failed);
    }
  };
  const change = (patch: Partial<QuietHours>) => {
    const next = quiet && quietHoursOf({ ...quiet, ...patch });
    if (next) void saveQuiet(next);
  };
  const saveNote = async () => {
    const text = note.trim();
    const failed = await saveRoutines(props.jwt, props.chatId, { contactNote: text ? { text } : null });
    if (failed) props.onNotice(failed);
    else setSavedNote(text);
  };

  return (
    <section data-testid="rutinas-del-chat">
      <SectionLabel>Automatizaciones</SectionLabel>
      <ListCard kind="plain">
        <div>
          <SettingsSwitchRow switchId="interruptor-silencio-horario" Icon={Timer} title="Silenciar por horario" detail={quiet ? quietHoursLabel(quiet) : 'Sin avisos en tus horas de descanso. Las llamadas suenan igual.'} checked={quiet !== null} onChange={() => void saveQuiet(quiet ? null : { ...DEFAULT_QUIET, tz: zone() })} />
          {quiet ? (
            <div className="space-y-2 px-4 pb-3">
              <div className="flex justify-between gap-1">
                {DAY_LETTERS.map((letter, day) => (
                  <button key={day} type="button" data-testid={`dia-silencio-${day}`} aria-pressed={quiet.days.includes(day)} onClick={() => change({ days: quiet.days.includes(day) ? quiet.days.filter((one) => one !== day) : [...quiet.days, day] })} className={`h-11 max-w-[44px] flex-1 rounded-full text-[13px] font-bold ${quiet.days.includes(day) ? 'bg-primary/10 text-primary' : 'bg-background text-on-surface-variant'}`}>
                    {letter}
                  </button>
                ))}
              </div>
              <div className="flex gap-3 text-[13px]">
                {(['from', 'to'] as const).map((edge) => (
                  <label key={edge} className="flex flex-1 flex-col gap-1 text-on-surface-variant">
                    {edge === 'from' ? 'Desde' : 'Hasta'}
                    <input type="time" data-testid={`hora-silencio-${edge}`} value={quiet[edge]} onChange={(event) => change({ [edge]: event.target.value })} className="h-11 rounded-[14px] bg-background px-3 text-on-surface" />
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        {props.isDirect ? (
          <div className="px-4 py-3">
            <p className="text-[15px] font-semibold">Recordar la próxima vez que hables con {props.name}</p>
            <div className="mt-2 flex gap-2">
              <input data-testid="nota-contacto" value={note} maxLength={ROUTINE_NOTE_MAX} onChange={(event) => setNote(event.target.value)} placeholder="Ej.: preguntarle por la factura" className="h-11 min-w-0 flex-1 rounded-[14px] bg-background px-3 text-sm" />
              {note.trim() !== savedNote ? (
                <button type="button" data-testid="btn-guardar-nota" onClick={() => void saveNote()} className="h-11 rounded-full bg-badge px-4 text-[13px] font-bold text-on-badge">
                  {note.trim() ? 'Guardar' : 'Quitar'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </ListCard>
    </section>
  );
}
