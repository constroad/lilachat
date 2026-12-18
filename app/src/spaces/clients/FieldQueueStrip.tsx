import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { bandMark, fieldJobsOfService, fieldQueueLine } from '@lilachat/shared';
import { BandLine } from '../../chat/commands/offline/BandLine';
import { useColores } from '../../ui/tema';
import { discardFieldWork, fieldQueueNow, retryFieldWork, subscribeFieldQueue } from './fieldQueueStore';
import { Alert } from '../../ui/ask/alert';

/** Throwing away a photo taken at the site cannot be undone: it asks first. */
function askDiscard(key: string, label: string): void {
  Alert.alert('¿Descartar?', `${label}: se borra del teléfono y no se envía.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Descartar', style: 'destructive', onPress: () => void discardFieldWork(key) },
  ]);
}

/** How long «Todo enviado» stays once the last one went: the check is seen, then the strip goes. */
const DONE_SHOWN_MS = 3000;

/** The count reached 0 live, with nothing refused: a check for a moment (José 17/12). Never when it opens empty. */
function useAllWent(waiting: number, refused: number): boolean {
  const before = useRef(waiting);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const went = before.current > 0 && waiting === 0 && refused === 0;
    before.current = waiting;
    if (!went) return setDone(false);
    setDone(true);
    const timer = setTimeout(() => setDone(false), DONE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [waiting, refused]);
  return done;
}

/**
 * What of this service waits on the phone (José 26/11): «3 por subir · se suben solos con señal»,
 * and each refused one with Portal's words, «Reintentar» and «Descartar». Nothing when it is empty.
 */
export function FieldQueueStrip({ serviceId, alsoIds = [] }: { serviceId: string; /** Other «services» of the same thing (a visit's local id). */ alsoIds?: readonly string[] }) {
  const colors = useColores();
  const jobs = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  const summaries = [...new Set([serviceId, ...alsoIds])].map((id) => fieldJobsOfService(jobs, id));
  const waiting = summaries.reduce((total, one) => total + one.waiting, 0);
  const refused = summaries.flatMap((one) => one.refused);
  const done = useAllWent(waiting, refused.length);
  if (!waiting && !refused.length && !done) return null;
  const mark = bandMark({ waiting, stuck: refused.length, sent: done });
  return (
    <View testID="cola-de-campo" className="gap-2 rounded-xl border border-outline/15 bg-surface-variant px-3 py-2">
      {waiting || (done && !refused.length) ? (
        <View testID={waiting ? 'cola-de-campo-esperando' : 'cola-de-campo-enviado'} accessibilityLiveRegion="polite" className="flex-row items-center">
          <BandLine line={waiting ? fieldQueueLine(waiting) : 'Todo enviado'} mark={mark === 'alert' ? 'upload' : mark} ink={colors['on-surface-variant']} />
        </View>
      ) : null}
      {refused.map((job) => (
        <View key={job.key} testID="cola-de-campo-rechazado" className="gap-1">
          <Text className="text-[13px] font-semibold text-on-surface">{job.label}</Text>
          <Text className="text-[13px] text-error">{job.refusal}</Text>
          <View className="flex-row gap-2">
            <Pressable testID="cola-de-campo-reintentar" onPress={() => void retryFieldWork(job.key)} className="min-h-[44px] flex-1 items-center justify-center rounded-xl border border-primary/30">
              <Text className="text-[14px] font-semibold text-primary">Reintentar</Text>
            </Pressable>
            <Pressable testID="cola-de-campo-descartar" onPress={() => askDiscard(job.key, job.label)} className="min-h-[44px] flex-1 items-center justify-center rounded-xl border border-outline/20">
              <Text className="text-[14px] font-semibold text-on-surface">Descartar</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}
