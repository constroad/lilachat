import { useContext, useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Check, ChevronLeft, CloudOff, MapPinPlus } from 'lucide-react-native';
import { FIELD_MARK_NOTE_MAX, FIELD_MARK_TEXTS, FIELD_MARK_TYPES, fieldMarkProblem, fieldMarkRequest, markLabel, type MarkFix, type OfflinePackState } from '@lilachat/shared';
import { Sheet } from '../../../ui/Sheet';
import { SheetTitle } from '../../../ui/SheetMenu';
import { useColores } from '../../../ui/tema';
import { MAP_SHADOW } from './MapFloating';
import { markImageOf } from './markImages';
import { enqueueMarkWrite } from './markJobs';
import { ServiceScopeContext } from '../serviceScope';
import type { FollowFix } from './useFollowMe';

/** «Recorrido» (José 30/12): what the walk shows besides the map, and whether she can drop marks on it. */
export type WalkProps = { offline: OfflinePackState; waiting: number; /** She can drop marks (a member with the map's door). */ marks: boolean };

const fixOf = (fix: FollowFix): MarkFix => ({ lat: fix.point.lat, lng: fix.point.lng, accuracyM: fix.accuracyM });

/** The signal side of the bar: what waits to leave, or the base map kept for no signal. */
function WalkState(props: { offline: OfflinePackState; waiting: number }) {
  const colors = useColores();
  if (props.waiting) {
    return (
      <View testID="recorrido-por-enviar" className="flex-row items-center gap-1.5 rounded-full bg-surface-variant px-3 py-1.5">
        <CloudOff size={15} color={colors['on-surface-variant']} />
        <Text className="text-[13px] font-semibold text-on-surface-variant">{props.waiting === 1 ? '1 por enviar' : `${props.waiting} por enviar`}</Text>
      </View>
    );
  }
  if (props.offline.kind !== 'ready') return null;
  return (
    <View testID="recorrido-mapa-guardado" className="flex-row items-center gap-1.5 rounded-full bg-surface-variant px-3 py-1.5">
      <Check size={15} color={colors.primary} />
      <Text className="text-[13px] font-semibold text-on-surface-variant">Mapa guardado</Text>
    </View>
  );
}

/** The top of the walk: back to the progress map, its name, and the signal side. */
export function WalkBar(props: { top: number; offline: OfflinePackState; waiting: number; onBack: () => void }) {
  const colors = useColores();
  return (
    <View pointerEvents="box-none" className="absolute inset-x-3 flex-row items-center gap-2 rounded-2xl bg-surface px-2 py-1.5" style={[{ top: props.top + 8 }, MAP_SHADOW]}>
      <Pressable testID="recorrido-volver" accessibilityRole="button" accessibilityLabel="Volver al avance" onPress={props.onBack} className="min-h-[44px] flex-row items-center gap-0.5 rounded-full pl-1 pr-3">
        <ChevronLeft size={20} color={colors.primary} />
        <Text className="text-[15px] font-bold text-primary">Avance</Text>
      </Pressable>
      <Text testID="recorrido-titulo" className="flex-1 text-[16px] font-bold text-on-surface">Recorrido</Text>
      <WalkState offline={props.offline} waiting={props.waiting} />
    </View>
  );
}

/** «Marcar aquí»: on until the GPS has her, then it opens the sheet with the point she stood on. */
/** `onFix`, only while the sheet is open: each new reading goes up, so it marks where she stands now (APK E2E 30/12). */
export function MarkHereButton(props: { fix: FollowFix | null; onPress: (fix: MarkFix) => void; onFix?: (fix: MarkFix | null) => void }) {
  const colors = useColores();
  const { fix, onFix } = props;
  useEffect(() => {
    onFix?.(fix ? fixOf(fix) : null);
  }, [fix, onFix]);
  return (
    <Pressable testID="recorrido-marcar" accessibilityRole="button" accessibilityState={{ disabled: !fix }} disabled={!fix} onPress={() => fix && props.onPress(fixOf(fix))} className={`min-h-[52px] flex-row items-center gap-2 rounded-full px-5 ${fix ? 'bg-on-surface' : 'bg-surface-variant'}`} style={MAP_SHADOW}>
      <MapPinPlus size={20} color={fix ? colors.surface : colors['on-surface-variant']} />
      <Text className={`text-[16px] font-bold ${fix ? 'text-surface' : 'text-on-surface-variant'}`}>{fix ? FIELD_MARK_TEXTS.markHere : FIELD_MARK_TEXTS.noFix}</Text>
    </Pressable>
  );
}

function TypeTile(props: { id: string; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable testID={`marcar-tipo-${props.id}`} accessibilityRole="button" accessibilityState={{ selected: props.on }} onPress={props.onPress} className={`min-h-[72px] w-[23%] items-center justify-center gap-1 rounded-xl border-2 ${props.on ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-variant'}`}>
      <Image source={markImageOf(props.id)} style={{ width: 30, height: 30 }} />
      <Text className="text-[12px] font-semibold text-on-surface" numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

/**
 * «¿Qué hay aquí?» (José 30/12): she stands on it, picks what it is, and it goes on the plan at that point by the
 * field queue (with signal or without). The note is optional, except for «Otro».
 */
export function MarkHereSheet(props: { open: boolean; fix: MarkFix | null; onClose: () => void; onMarked: (text: string) => void }) {
  const scope = useContext(ServiceScopeContext);
  const [type, setType] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const { fix, open } = props;
  // The sheet lives mounted: each opening starts clean. A new GPS reading while it is open keeps what she picked.
  useEffect(() => {
    if (open) { setType(null); setNote(''); setSaving(false); }
  }, [open]);
  const problem = type ? fieldMarkProblem(type, fix, note) : null;
  const save = async () => {
    if (!scope || !fix || !type || problem) return;
    setSaving(true);
    const entryId = Crypto.randomUUID();
    await enqueueMarkWrite(scope, fieldMarkRequest(type, fix, note, entryId), entryId);
    props.onMarked(FIELD_MARK_TEXTS.queued(markLabel(type)));
    props.onClose();
  };
  // Back with a note written keeps the sheet: she would lose what she typed.
  const back = () => { if (!note.trim()) props.onClose(); };
  return (
    <Sheet visible={open} onClose={props.onClose} onBack={back} testID="marcar-hoja" className="px-4 pb-2 pt-2">
      <SheetTitle onClose={props.onClose} closeTestID="marcar-cerrar">{FIELD_MARK_TEXTS.title}</SheetTitle>
      <View className="gap-3">
        <Text testID="marcar-donde" className="text-[14px] text-on-surface-variant">{FIELD_MARK_TEXTS.where(fix?.accuracyM ?? null)}</Text>
        <View className="flex-row flex-wrap justify-between gap-y-2">
          {FIELD_MARK_TYPES.map((one) => <TypeTile key={one.id} id={one.id} label={one.label} on={type === one.id} onPress={() => setType(one.id)} />)}
        </View>
        <TextInput testID="marcar-nota" value={note} onChangeText={setNote} maxLength={FIELD_MARK_NOTE_MAX} placeholder={type === 'otro' ? FIELD_MARK_TEXTS.noteForOther : FIELD_MARK_TEXTS.notePlaceholder} returnKeyType="done" className="min-h-[48px] rounded-xl bg-surface-variant px-4 text-[16px] text-on-surface" />
        {problem ? <Text testID="marcar-problema" className="text-[14px] font-semibold text-error">{problem}</Text> : null}
        <Pressable testID="marcar-guardar" accessibilityRole="button" accessibilityState={{ disabled: !type || Boolean(problem) || saving }} disabled={!type || Boolean(problem) || saving} onPress={() => void save()} className={`min-h-[56px] items-center justify-center rounded-xl ${type && !problem ? 'bg-primary' : 'bg-surface-variant'}`}>
          <Text className={`text-[16px] font-bold ${type && !problem ? 'text-on-primary' : 'text-on-surface-variant'}`}>{FIELD_MARK_TEXTS.save}</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}
