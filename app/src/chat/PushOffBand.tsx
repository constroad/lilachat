import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BellOff } from 'lucide-react-native';
import { useColores } from '../ui/tema';
import { enablePushNotices, usePushStatus } from './pushRegistration';
import { PUSH_OFF_SNOOZE_MS, PUSH_OFF_TEXT, pushOffNoticeFor } from './pushOffNotice';

const SNOOZE_KEY = 'lilachat.push.offBandSnoozedUntil';

/**
 * «Los avisos están apagados» over the chat list (Nikole, 22/12): a phone that said «no» once, or that could not
 * get a token, used to stay mute for good without a word. Same shape as the update band above it.
 */
export function PushOffBand({ jwt }: { jwt: string }) {
  const colores = useColores();
  const status = usePushStatus();
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void AsyncStorage.getItem(SNOOZE_KEY)
      .then((value) => setSnoozedUntil(value ? Number(value) : null))
      .catch(() => undefined);
  }, []);

  const notice = pushOffNoticeFor(status, snoozedUntil, Date.now());
  if (!notice) return null;

  const snooze = () => {
    const until = Date.now() + PUSH_OFF_SNOOZE_MS;
    setSnoozedUntil(until);
    void AsyncStorage.setItem(SNOOZE_KEY, String(until)).catch(() => undefined);
  };
  const enable = () => {
    setBusy(true);
    void enablePushNotices(jwt).finally(() => setBusy(false));
  };
  const denied = notice.kind === 'denied';
  const label = notice.action === 'ask' ? PUSH_OFF_TEXT.ask : notice.action === 'settings' ? PUSH_OFF_TEXT.settings : PUSH_OFF_TEXT.retry;

  return (
    <View testID="banda-avisos-apagados" className="mx-4 mb-2 mt-1 rounded-xl bg-error/10 p-3">
      <View className="flex-row items-center gap-3">
        <BellOff size={18} color={colores.error} />
        <View className="min-w-0 flex-1">
          <Text className="text-[13px] font-semibold text-on-surface">{denied ? PUSH_OFF_TEXT.deniedTitle : PUSH_OFF_TEXT.failedTitle}</Text>
          <Text className="text-[11px] leading-4 text-on-surface-variant">{denied ? PUSH_OFF_TEXT.deniedBody : PUSH_OFF_TEXT.failedBody}</Text>
          <Pressable testID="btn-avisos-ahora-no" onPress={snooze} hitSlop={8}>
            <Text className="mt-0.5 text-[12px] font-semibold text-on-surface-variant">{PUSH_OFF_TEXT.later}</Text>
          </Pressable>
        </View>
        <Pressable
          testID="btn-activar-avisos"
          disabled={busy}
          onPress={enable}
          className="min-h-[44px] items-center justify-center rounded-full bg-primary px-4"
        >
          <Text className="text-[13px] font-bold text-on-primary">{label}</Text>
        </Pressable>
      </View>
    </View>
  );
}
