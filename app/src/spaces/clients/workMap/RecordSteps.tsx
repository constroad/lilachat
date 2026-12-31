import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Camera, Check, Crosshair, Flag, StickyNote } from 'lucide-react-native';
import { MANUAL_NOTE_MAX, RECORD_ADD_NOTE, RECORD_NOTE_PLACEHOLDER, RECORD_STEP_TEXTS, recordCta, recordReach, recordWhere, streetPercentOf, type GpsStreet, type ManualProgressDraft, type RecordBusy, type RecordWorkRow } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { RecordPercent } from './RecordPercent';

const ROW = 'min-h-[60px] flex-row items-center gap-3 rounded-xl px-3 py-2';
const QUICK = 'h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-outline/25 bg-surface';

/** «1 · ¿Qué trabajo avanzó?»: the number in a dot, greyed while an earlier step is missing. */
function Step(props: { n: number; title: string; hint?: string; waiting?: boolean; children?: ReactNode }) {
  return (
    <View testID={`avance-paso-${props.n}`} className="gap-2">
      <View className="flex-row items-center gap-2 px-1">
        <View className={`h-6 w-6 items-center justify-center rounded-full ${props.waiting ? 'bg-surface-variant' : 'bg-on-surface'}`}>
          <Text className={`text-[12px] font-bold ${props.waiting ? 'text-on-surface-variant' : 'text-surface'}`}>{props.n}</Text>
        </View>
        <Text className={`text-[15px] font-bold ${props.waiting ? 'text-on-surface-variant' : 'text-on-surface'}`}>{props.title}</Text>
        {props.hint ? <Text className="text-[13px] text-on-surface-variant">· {props.hint}</Text> : null}
      </View>
      {props.children}
    </View>
  );
}

/** Step 1: one row per work of the street, with how much of it is done. */
function WorkRows(props: { rows: RecordWorkRow[]; workId: string | null; onWork: (id: string) => void }) {
  const colors = useColores();
  return (
    <View className="gap-1.5">
      {props.rows.map((row) => {
        const on = row.id === props.workId;
        return (
          <Pressable key={row.id} testID={`avance-manual-trabajo-${row.id}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => props.onWork(row.id)} className={`${ROW} border-[1.5px] ${on ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-variant'}`}>
            {/* Ringed: a near-black work (#111827) still shows its square on the dark theme. */}
            <View className="h-4 w-4 rounded-[4px] border border-outline/60" style={{ backgroundColor: row.color }} />
            <View className="min-w-0 flex-1">
              <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{row.name}</Text>
              <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{row.doneText}</Text>
            </View>
            {on ? <Check size={20} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Step 2: the street, as the GPS found it or as it runs; the whole row changes it. */
function WhereRow(props: { streetName: string; lengthM: number; located: GpsStreet | null; onChange: () => void }) {
  return (
    <Pressable testID="avance-cambiar-calle" accessibilityRole="button" accessibilityLabel={`${RECORD_STEP_TEXTS.change}: ${props.streetName}`} onPress={props.onChange} className={`${ROW} bg-surface-variant active:opacity-70`}>
      <View className="h-2.5 w-2.5 rounded-full bg-en-linea" />
      <View className="min-w-0 flex-1">
        <Text testID="avance-calle-nombre" numberOfLines={1} className="text-[16px] font-bold text-on-surface">{props.streetName}</Text>
        <Text testID="avance-donde" numberOfLines={1} className="text-[13px] text-on-surface-variant">{recordWhere(props.located, props.lengthM)}</Text>
      </View>
      <Text className="text-[15px] font-semibold text-primary">{RECORD_STEP_TEXTS.change}</Text>
    </Pressable>
  );
}

export type ReachProps = { draft: ManualProgressDraft; lengthM: number; widthM?: number; streetName: string; busy: RecordBusy; onNudge: (sign: 1 | -1) => void; onToMe: () => void; onToEnd: () => void; onPercent: (percent: number) => void; onChange: () => void };

/** Step 3: −10 m, where it reached, +10 m; «Hasta donde estoy» and «Hasta el final»; what it adds. */
function Reach(props: ReachProps) {
  const colors = useColores();
  const reach = recordReach(props.draft, props.lengthM, props.widthM, props.streetName);
  if (reach.done) {
    return (
      <View testID="avance-calle-terminada" className="gap-2 rounded-xl bg-surface-variant p-3">
        <Text className="text-[15px] font-bold text-on-surface">{`${props.streetName} ya está terminada en este trabajo`}</Text>
        <Pressable onPress={props.onChange} className="h-12 items-center justify-center rounded-xl bg-primary"><Text className="text-[15px] font-bold text-on-primary">Elegir otra calle</Text></Pressable>
      </View>
    );
  }
  const moved = props.draft.toM > props.draft.fromM;
  const atEnd = props.draft.toM >= props.lengthM;
  return (
    <View className="gap-2 rounded-xl bg-surface-variant p-3">
      <View className="flex-row items-center gap-2">
        <Pressable testID="avance-menos" accessibilityLabel="Menos 10 metros" disabled={!moved} onPress={() => props.onNudge(-1)} className={`h-12 w-[72px] items-center justify-center rounded-xl bg-surface ${moved ? '' : 'opacity-40'}`}><Text className="text-[15px] font-bold text-on-surface">{RECORD_STEP_TEXTS.less}</Text></Pressable>
        <View className="flex-1 items-center">
          <Text testID="avance-hasta" className="font-mono text-[24px] font-bold text-on-surface">{reach.reach}</Text>
          <Text className="text-[12px] text-on-surface-variant">{reach.from}</Text>
        </View>
        <Pressable testID="avance-mas" accessibilityLabel="Más 10 metros" disabled={atEnd} onPress={() => props.onNudge(1)} className={`h-12 w-[72px] items-center justify-center rounded-xl bg-surface ${atEnd ? 'opacity-40' : ''}`}><Text className="text-[15px] font-bold text-on-surface">{RECORD_STEP_TEXTS.more}</Text></Pressable>
      </View>
      <View className="flex-row gap-2">
        <Pressable testID="avance-manual-gps" disabled={props.busy !== null} onPress={props.onToMe} className={`${QUICK} ${props.busy === 'gps' ? 'opacity-60' : ''}`}>
          <Crosshair size={18} color={colors.primary} /><Text className="text-[14px] font-semibold text-on-surface">{props.busy === 'gps' ? 'Ubicando…' : RECORD_STEP_TEXTS.toMe}</Text>
        </Pressable>
        <Pressable testID="avance-toda-la-calle" disabled={props.busy !== null} onPress={props.onToEnd} className={QUICK}>
          <Flag size={18} color={colors['on-surface']} /><Text className="text-[14px] font-semibold text-on-surface">{RECORD_STEP_TEXTS.toEnd}</Text>
        </Pressable>
      </View>
      <RecordPercent percent={streetPercentOf(props.draft.toM, props.lengthM)} onPercent={props.onPercent} />
      <View className="items-center">
        <Text testID="avance-manual-metrado" className="text-[17px] font-bold text-on-surface">{reach.gain}</Text>
        <Text testID="avance-manual-cambio" className="text-center text-[13px] text-on-surface-variant">{reach.change}</Text>
      </View>
    </View>
  );
}

/** Step 4: the photo, taken now and shown until she sends; the note, folded. */
function Extras(props: { photo: boolean; canPhoto: boolean; note: string; onPhoto: () => void; onNote: (note: string) => void }) {
  const colors = useColores();
  const [noting, setNoting] = useState(props.note.length > 0);
  return (
    <View className="gap-1.5">
      {props.canPhoto ? (
        <Pressable testID="avance-foto" accessibilityRole="button" onPress={props.onPhoto} className={`${ROW} bg-surface-variant`}>
          <Camera size={20} color={props.photo ? colors.primary : colors['on-surface']} />
          <View className="flex-1">
            <Text className="text-[15px] font-bold text-on-surface">{props.photo ? RECORD_STEP_TEXTS.photoTaken : RECORD_STEP_TEXTS.takePhoto}</Text>
            <Text className="text-[13px] text-on-surface-variant">{props.photo ? RECORD_STEP_TEXTS.photoRemove : RECORD_STEP_TEXTS.photoHint}</Text>
          </View>
          {props.photo ? <Check size={20} color={colors.primary} /> : null}
        </Pressable>
      ) : null}
      {noting ? (
        <TextInput testID="avance-manual-nota" autoFocus value={props.note} maxLength={MANUAL_NOTE_MAX} multiline placeholder={RECORD_NOTE_PLACEHOLDER} onChangeText={props.onNote} className="min-h-[48px] rounded-xl border border-outline/25 bg-background px-3 py-2 text-[15px] text-on-surface" />
      ) : (
        <Pressable testID="avance-nota-abrir" onPress={() => setNoting(true)} className={`${ROW} bg-surface-variant`}>
          <StickyNote size={20} color={colors['on-surface']} /><Text className="text-[15px] font-bold text-on-surface">{RECORD_ADD_NOTE}</Text>
        </Pressable>
      )}
    </View>
  );
}

export type RecordStepsProps = { rows: RecordWorkRow[]; workName: string | null; located: GpsStreet | null; reach: ReachProps; photo: boolean; canPhoto: boolean; error: string | null; onWork: (id: string) => void; onPhoto: () => void; onNote: (note: string) => void; onSend: () => void };

/** The four steps and the one button that says what will be saved (José 30/12). */
export function RecordSteps(props: RecordStepsProps) {
  const { reach } = props;
  const picked = Boolean(props.workName);
  const cta = recordCta(props.workName, reach.draft);
  const sending = reach.busy === 'main';
  return (
    <View className="gap-4">
      <Step n={1} title={RECORD_STEP_TEXTS.work}><WorkRows rows={props.rows} workId={reach.draft.workId} onWork={props.onWork} /></Step>
      {picked ? (
        <>
          <Step n={2} title={RECORD_STEP_TEXTS.where}><WhereRow streetName={reach.streetName} lengthM={reach.lengthM} located={props.located} onChange={reach.onChange} /></Step>
          <Step n={3} title={RECORD_STEP_TEXTS.reach}><Reach {...reach} /></Step>
          <Step n={4} title={RECORD_STEP_TEXTS.extras} hint={RECORD_STEP_TEXTS.extrasHint}><Extras photo={props.photo} canPhoto={props.canPhoto} note={reach.draft.note} onPhoto={props.onPhoto} onNote={props.onNote} /></Step>
        </>
      ) : (
        <Step n={2} title="Dónde y hasta dónde" waiting><Text testID="avance-espera-trabajo" className="px-1 text-[14px] text-on-surface-variant">{RECORD_STEP_TEXTS.waitWork}</Text></Step>
      )}
      {props.error ? <Text testID="avance-manual-error" accessibilityRole="alert" className="text-[14px] font-semibold text-error">{props.error}</Text> : null}
      <Pressable testID="avance-manual-enviar" accessibilityState={{ disabled: !cta.ready || reach.busy !== null }} disabled={!cta.ready || reach.busy !== null} onPress={props.onSend} className={`h-14 items-center justify-center rounded-xl px-4 ${cta.ready ? 'bg-primary' : 'bg-surface-variant'} ${sending ? 'opacity-60' : ''}`}>
        <Text numberOfLines={2} className={`text-center text-[16px] font-bold ${cta.ready ? 'text-on-primary' : 'text-on-surface-variant'}`}>{sending ? 'Enviando…' : cta.label}</Text>
      </Pressable>
    </View>
  );
}
