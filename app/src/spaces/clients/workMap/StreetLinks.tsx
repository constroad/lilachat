import { useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Link2 } from 'lucide-react-native';
import { linkEndsProblem, linkPointOf, linkProbeOf, STREET_LINK_TEXTS, type LinkedStreet, type PlaceAsk, type RoadProbe, type StreetDraft, type WorkMapPoint } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { useBandTone } from './WorkStreetEditorParts';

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
export function LinkNote({ note }: { note: string | null }) {
  const tone = useBandTone();
  return note ? <Text testID="editor-enlaces-nota" accessibilityLiveRegion="polite" className={`mt-1 text-[13px] font-medium ${tone.text}`}>{note}</Text> : null;
}

/** One link field with «Pegar» from the clipboard: a field engineer copies it from Google Maps and comes back. */
function LinkField(props: { id: 'inicio' | 'fin'; label: string; value: string; onChange: (value: string) => void }) {
  const colors = useColores();
  const paste = async () => {
    // An empty or denied clipboard leaves the field to paste by hand.
    const text = await Clipboard.getStringAsync().catch(() => '');
    if (text) props.onChange(text);
  };
  return (
    <View className="mt-2 flex-row gap-2">
      <TextInput testID={`editor-enlace-${props.id}`} value={props.value} onChangeText={props.onChange} placeholder={props.label} accessibilityLabel={props.label} placeholderTextColor={colors['on-surface-variant']} autoCapitalize="none" autoCorrect={false} keyboardType="url" className="h-11 flex-1 rounded-xl bg-surface px-3 text-[15px] text-on-surface" />
      <Pressable testID={`editor-enlace-${props.id}-pegar`} accessibilityLabel={`Pegar ${props.label.toLowerCase()}`} onPress={() => void paste()} className="h-11 w-11 items-center justify-center rounded-xl bg-surface">
        <ClipboardPaste size={18} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/**
 * «Pegar enlaces de Google Maps» in the street editor (prototype «Nuevo tramo», José 30/12): the
 * links of the start and the end. Both read, the map frames them and reads the roads under them.
 */
export function StreetLinks(props: { draft: StreetDraft; ask?: PlaceAsk; finding: boolean; onEnds: (start: WorkMapPoint, end: WorkMapPoint) => void }) {
  const tone = useBandTone();
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  // Only while nothing is drawn yet, and not while walking with GPS.
  if (props.draft.points.length || props.draft.mode === 'gps') return null;
  if (!open) {
    return (
      <Pressable testID="editor-enlaces-abrir" accessibilityRole="button" onPress={() => setOpen(true)} className={`mt-2 h-10 flex-row items-center justify-center gap-2 rounded-xl ${tone.soft}`}>
        <Link2 size={16} color={colors[tone.icon]} /><Text className={`text-[14px] font-semibold ${tone.text}`}>{STREET_LINK_TEXTS.open}</Text>
      </Pressable>
    );
  }
  const locate = async () => {
    Keyboard.dismiss();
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
  const blocked = busy || !start.trim() || !end.trim();
  return (
    <View testID="editor-enlaces" className={`mt-2 rounded-xl ${tone.soft} p-3`}>
      <Text className={`text-[13px] font-semibold ${tone.text}`}>{STREET_LINK_TEXTS.help}</Text>
      <LinkField id="inicio" label={STREET_LINK_TEXTS.start} value={start} onChange={(value) => { setProblem(null); setStart(value); }} />
      <LinkField id="fin" label={STREET_LINK_TEXTS.end} value={end} onChange={(value) => { setProblem(null); setEnd(value); }} />
      {problem ? <Text testID="editor-enlaces-problema" accessibilityRole="alert" className={`mt-2 text-[13px] font-semibold ${tone.text}`}>{problem}</Text> : null}
      <Pressable testID="editor-enlaces-ubicar" accessibilityRole="button" disabled={blocked} onPress={() => void locate()} className={`mt-2 h-11 items-center justify-center rounded-xl ${tone.raised} ${blocked ? 'opacity-60' : ''}`}>
        <Text className="text-[14px] font-semibold text-primary">{busy ? STREET_LINK_TEXTS.finding : STREET_LINK_TEXTS.go}</Text>
      </Pressable>
    </View>
  );
}
