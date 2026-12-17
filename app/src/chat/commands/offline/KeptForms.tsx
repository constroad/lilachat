import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloudUpload, TriangleAlert } from 'lucide-react-native';
import { FORM_JOB_TITLE, formJobRows, formJobsLine, formSendOf, isStepForm, restoreSession, type CommandScope, type EphemeralAnswer, type FieldJob, type FormJobRow, type FormValues } from '@lilachat/shared';
import { discardFieldWork, retryFieldWork } from '../../../spaces/clients/fieldQueueStore';
import { Alert } from '../../../ui/ask/alert';
import { Sheet } from '../../../ui/Sheet';
import { useColores } from '../../../ui/tema';
import { AppForm } from '../AppForm';
import { useAppFormCalls } from '../useAppFormCalls';
import { KeptPhotosContext } from './keptPhotos';
import { forgetSent, formDesk, resendForm, useFormJobs, useSentForms } from './formDeskStore';

const SENT_SHOWN_MS = 6000;
const SHEET_MAX = '80%';
type Fix = { answer: EphemeralAnswer; values: FormValues; scope: CommandScope; photos: Record<string, string> };

/**
 * What was registered without signal and is still on the phone (José 17/12), over every screen until it goes: how many
 * wait, and what the app refused, with its reason. The band takes the top of the screen and the rest starts under it.
 * The web's twin is `KeptFormsBand`.
 */
export function KeptFormsFrame({ jwt, children }: { jwt: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const jobs = useFormJobs();
  const sent = useSentForms();
  const [open, setOpen] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const rows = formJobRows(jobs);
  useEffect(() => {
    if (!sent.length) return undefined;
    const timer = setTimeout(forgetSent, SENT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [sent]);
  const correct = async (job: FieldJob) => {
    const opened = await reopened(job);
    if (!opened) return Alert.alert('Falta el formulario', 'Para corregirlo, abre antes ese formulario una vez con señal.');
    setOpen(false);
    setFix(opened);
  };
  const line = formJobsLine(rows) || (sent.length ? `Enviado: ${sent.at(-1)!.label}` : '');
  const stuck = rows.some((row) => row.state !== 'waiting');
  return (
    <View className="flex-1 bg-background">
      {line ? <Band line={line} stuck={stuck} top={insets.top} onPress={() => setOpen(rows.length > 0)} /> : null}
      <SafeAreaInsetsContext.Provider value={line ? { ...insets, top: 0 } : insets}>
        <View className="flex-1">{children}</View>
      </SafeAreaInsetsContext.Provider>
      <Sheet visible={open && rows.length > 0} onClose={() => setOpen(false)} testID="hoja-registros" maxHeight={SHEET_MAX} dragArea="handle" tone="background">
        <Text className="px-5 pb-3 text-[18px] font-bold text-on-surface">Registros en el teléfono</Text>
        <ScrollView contentContainerStyle={LIST}>
          {rows.map((row) => <KeptRow key={row.key} row={row} job={jobs.find((job) => job.key === row.key)!} onFix={(job) => void correct(job)} />)}
        </ScrollView>
      </Sheet>
      {fix ? <FixForm key={fix.answer.commandId} jwt={jwt} fix={fix} onClose={() => setFix(null)} /> : null}
    </View>
  );
}
const LIST = { paddingHorizontal: 12, paddingBottom: 8, gap: 10 };

function Band({ line, stuck, top, onPress }: { line: string; stuck: boolean; top: number; onPress: () => void }) {
  const colors = useColores();
  const ink = stuck ? colors.background : colors['on-primary'];
  const Icon = stuck ? TriangleAlert : CloudUpload;
  return (
    <View style={{ paddingTop: top }}>
      <Pressable testID="franja-registros" accessibilityRole="button" accessibilityLiveRegion="polite" onPress={onPress} className={`min-h-[44px] flex-row items-center justify-center gap-2 px-4 ${stuck ? 'bg-error' : 'bg-primary'}`}>
        <Icon size={17} color={ink} />
        <Text numberOfLines={1} style={{ color: ink }} className="shrink text-[14px] font-semibold">{line}</Text>
      </Pressable>
    </View>
  );
}

async function reopened(job: FieldJob): Promise<Fix | null> {
  const back = await formDesk.reopen(job);
  if (!back) return null;
  if (isStepForm(back.answer.response?.form)) restoreSession(back.answer, back.values, Object.fromEntries(Object.entries(back.files).map(([id, file]) => [id, { uri: file.ref, mime: file.mime, name: file.name }])));
  return { answer: back.answer, values: back.values, scope: formSendOf(job).scope, photos: Object.fromEntries(Object.entries(back.files).map(([id, file]) => [id, file.ref])) };
}

/** Throwing away what was done at the site cannot be undone, and sending a doubt again may write it twice: both ask first. */
function askDiscard(row: FormJobRow): void {
  Alert.alert(row.state === 'doubt' ? '¿Ya está registrado?' : '¿Descartar el registro?', 'Se borra del teléfono con sus fotos.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => void discardFieldWork(row.key) }]);
}
function askResend(job: FieldJob): void {
  Alert.alert('¿Enviar de nuevo?', 'Revisa antes que no esté registrado: si ya está, quedará dos veces.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Enviar de nuevo', onPress: () => void resendForm(job) }]);
}

function KeptRow({ row, job, onFix }: { row: FormJobRow; job: FieldJob; onFix: (job: FieldJob) => void }) {
  return (
    <View testID={`registro-${row.state}`} className="rounded-[22px] bg-surface p-4">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text className="shrink text-[15px] font-bold text-on-surface">{row.title}</Text>
        <Text className="text-[13px] text-on-surface-variant">{row.when}</Text>
      </View>
      <Text className={`mt-1 text-[14px] ${row.state === 'waiting' ? 'text-on-surface-variant' : 'text-error'}`}>{FORM_JOB_TITLE[row.state]}. {row.text}</Text>
      <View className="mt-2 flex-row flex-wrap justify-end gap-1">
        <RowButton testID="btn-descartar-registro" label={row.state === 'doubt' ? 'Ya está registrado' : 'Descartar'} quiet onPress={() => askDiscard(row)} />
        {row.state === 'stuck' ? <RowButton testID="btn-reintentar-registro" label="Reintentar" onPress={() => void retryFieldWork(row.key)} /> : null}
        {row.state === 'refused' ? <RowButton testID="btn-corregir-registro" label="Corregir" onPress={() => onFix(job)} /> : null}
        {row.state === 'doubt' ? <RowButton testID="btn-reenviar-registro" label="Enviar de nuevo" onPress={() => askResend(job)} /> : null}
      </View>
    </View>
  );
}

function RowButton({ testID, label, quiet, onPress }: { testID: string; label: string; quiet?: boolean; onPress: () => void }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} className={`min-h-[44px] justify-center rounded-full px-4 ${quiet ? '' : 'bg-primary/10'}`}>
      <Text className={`text-[14px] font-bold ${quiet ? 'text-on-surface-variant' : 'text-primary'}`}>{label}</Text>
    </Pressable>
  );
}

/** The refused form again, with what it had; leaving it without sending keeps it where it was. */
function FixForm({ jwt, fix, onClose }: { jwt: string; fix: Fix; onClose: () => void }) {
  const [shown, setShown] = useState<EphemeralAnswer[]>([fix.answer]);
  const place = useRef<CommandScope | null>(fix.scope);
  const { submitForm, uploadPhoto, refreshForm } = useAppFormCalls({ jwt, scope: place, setAnswers: setShown, setOpenFormId: () => undefined });
  const open = shown.find(({ state }) => state === 'form');
  const leave = () => void formDesk.close(fix.answer.commandId).then(onClose);
  useEffect(() => {
    if (!open) leave();
  }, [open]);
  return open ? <KeptPhotosContext.Provider value={fix.photos}><AppForm answer={open} initial={fix.values} onSubmit={(values) => submitForm(open, values)} onUpload={(photo, stamp) => uploadPhoto(open.commandId, photo, stamp)} onRefresh={(draft) => refreshForm(open, draft)} onClose={leave} /></KeptPhotosContext.Provider> : null;
}
