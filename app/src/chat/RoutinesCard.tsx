import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { AlarmClock, MoonStar } from 'lucide-react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { ROUTINE_NOTE_MAX, quietHoursLabel, quietHoursOf, type ContactNote, type QuietHours } from '@lilachat/shared';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { Interruptor } from '../ui/Interruptor';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';
import { saveRoutines } from './routinesApi';

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DEFAULT_QUIET = { days: [1, 2, 3, 4, 5], from: '18:00', to: '08:00' };
type Edge = 'from' | 'to';

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Lima';
const clockOf = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const dateOf = (clock: string) => {
  const date = new Date();
  date.setHours(Number(clock.slice(0, 2)), Number(clock.slice(3, 5)), 0, 0);
  return date;
};

/**
 * «Automatizaciones» of one chat (pending 17, design `automatizaciones`), only
 * mine: «Silenciar por horario» (no push while it runs, calls still ring) and,
 * in a 1:1, «Recordar la próxima vez que hables». Saved on the server.
 */
export function RoutinesCard(props: { chatId: string; jwt: string; isDirect: boolean; name: string; quietHours?: QuietHours; contactNote?: ContactNote }) {
  const [quiet, setQuiet] = useState<QuietHours | null>(props.quietHours ?? null);
  const [note, setNote] = useState(props.contactNote?.text ?? '');
  const [savedNote, setSavedNote] = useState(props.contactNote?.text ?? '');
  const [picking, setPicking] = useState<Edge | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setQuiet(props.quietHours ?? null);
  }, [props.quietHours]);

  const saveQuiet = async (next: QuietHours | null) => {
    const before = quiet;
    setQuiet(next);
    const failed = await saveRoutines(props.jwt, props.chatId, { quietHours: next });
    setError(failed ?? '');
    if (failed) setQuiet(before);
  };
  const change = (patch: Partial<QuietHours>) => {
    const next = quiet && quietHoursOf({ ...quiet, ...patch });
    if (next) void saveQuiet(next);
  };
  const toggleDay = (day: number) => quiet && change({ days: quiet.days.includes(day) ? quiet.days.filter((one) => one !== day) : [...quiet.days, day] });
  const onPick = (event: DateTimePickerEvent, picked?: Date) => {
    const edge = picking;
    setPicking(null);
    if (event.type === 'set' && picked && edge) change({ [edge]: clockOf(picked) });
  };
  const saveNote = async (text: string) => {
    const failed = await saveRoutines(props.jwt, props.chatId, { contactNote: text.trim() ? { text: text.trim() } : null });
    setError(failed ?? '');
    if (!failed) setSavedNote(text.trim());
  };

  return (
    <View testID="tarjeta-rutinas">
      <SectionLabel title="Automatizaciones" />
      <View className="mx-3">
        <GrupoDeAjustes>
          <FilaDeAjuste
            icono={MoonStar}
            titulo="Silenciar por horario"
            detalle={quiet ? quietHoursLabel(quiet) : 'Sin avisos en tus horas de descanso. Las llamadas suenan igual.'}
            derecha={<Interruptor testID="switch-silencio-horario" value={quiet !== null} onValueChange={(on) => void saveQuiet(on ? { ...DEFAULT_QUIET, tz: zone() } : null)} />}
          >
            {quiet ? <QuietHoursFields quiet={quiet} onDay={toggleDay} onEdge={setPicking} /> : null}
            {quiet && picking ? <DateTimePicker value={dateOf(quiet[picking])} mode="time" is24Hour onChange={onPick} /> : null}
          </FilaDeAjuste>
          {props.isDirect ? <ContactNoteRow name={props.name} note={note} saved={savedNote} onNote={setNote} onSave={() => void saveNote(note)} /> : null}
        </GrupoDeAjustes>
      </View>
      {error ? <Text className="mx-6 mt-2 text-[13px] text-error">{error}</Text> : null}
    </View>
  );
}

function QuietHoursFields({ quiet, onDay, onEdge }: { quiet: QuietHours; onDay: (day: number) => void; onEdge: (edge: Edge) => void }) {
  return (
    <View className="mb-2 mt-2 gap-3">
      <View className="flex-row gap-1">
        {DAY_LETTERS.map((letter, day) => {
          const on = quiet.days.includes(day);
          return (
            <Pressable key={day} testID={`dia-silencio-${day}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onDay(day)} className={`h-11 max-w-[44px] flex-1 items-center justify-center rounded-full ${on ? 'bg-primary/[0.14]' : 'bg-background'}`}>
              <Text className={`text-[13px] font-bold ${on ? 'text-primary' : 'text-on-surface-variant'}`}>{letter}</Text>
            </Pressable>
          );
        })}
      </View>
      <View className="flex-row gap-3">
        {(['from', 'to'] as const).map((edge) => (
          <Pressable key={edge} testID={`hora-silencio-${edge}`} onPress={() => onEdge(edge)} className="min-h-[52px] flex-1 justify-center rounded-2xl bg-background px-4">
            <Text className="text-[12px] text-on-surface-variant">{edge === 'from' ? 'Desde' : 'Hasta'}</Text>
            <Text className="text-[16px] font-bold text-on-surface">{quiet[edge]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ContactNoteRow(props: { name: string; note: string; saved: string; onNote: (text: string) => void; onSave: () => void }) {
  const colors = useColores();
  const text = props.note.trim();
  return (
    <FilaDeAjuste icono={AlarmClock} titulo={`Recordar la próxima vez que hables con ${props.name}`}>
      <TextInput testID="nota-contacto" value={props.note} onChangeText={props.onNote} maxLength={ROUTINE_NOTE_MAX} placeholder="Ej.: preguntarle por la factura" placeholderTextColor={colors['on-surface-variant']} className="my-2 min-h-[48px] rounded-2xl bg-background px-4 text-[15px] text-on-surface" />
      {text !== props.saved ? (
        <Pressable testID="btn-guardar-nota" onPress={props.onSave} className="mb-2 min-h-[44px] items-center justify-center rounded-full bg-primary">
          <Text className="text-[14px] font-bold text-on-primary">{text ? 'Guardar recordatorio' : 'Quitar recordatorio'}</Text>
        </Pressable>
      ) : null}
    </FilaDeAjuste>
  );
}
