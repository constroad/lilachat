import { CALL_TIMEOUT_MS, GROUP_CALL_NATIVE_CAPABILITY, groupCallNoticeId, groupCallNoticeName } from '@lilachat/shared';
import { DeviceModel } from './models.js';
import { isOnline } from './presence.js';
import { pushSender } from './pushService.js';
import { splitPushTargets } from './pushTargets.js';
import { repartirPorToken } from './repartoDePush.js';
import { sendWebPush } from './webPushSender.js';

/**
 * A group call rings on the phone with the app closed or the screen locked (José 17/12: the
 * computer rang and the phone did not). Until then it only travelled by socket, and a sleeping phone has none.
 */
export type GroupRingPush = { chatId: string; chatName: string | null; fromName: string | null; video: boolean; members: readonly string[] };

/** How long «stop ringing» lives: later than that there is nothing left to stop. */
const STOP_TTL_S = 60;

const failed = (what: string) => (error: unknown) => console.error(`[push] ${what}:`, error instanceof Error ? error.message : error);

/** Full screen on the phones that know it, whatever the presence; the common notice on the rest, only when offline. Never throws. */
export async function pushGroupRing(ring: GroupRingPush): Promise<void> {
  try {
    const devices = await DeviceModel.find({ userId: { $in: ring.members }, pushToken: { $exists: true, $ne: '' } }).select('pushToken platform userId capacidades').lean();
    const { nativos: native, comunes } = repartirPorToken(devices, (device) => device.platform !== 'web' && Boolean(device.capacidades?.includes(GROUP_CALL_NATIVE_CAPABILITY)));
    const common = splitPushTargets(comunes.filter((device) => !isOnline(String(device.userId))));
    console.info(`[group call] push chat=${ring.chatId} native=${native.length} common=${common.fcm.length + common.web.length}`);
    const notice = {
      title: `${ring.video ? 'Videollamada' : 'Llamada'} en ${ring.chatName?.trim() || 'un grupo'}`,
      body: `${ring.fromName?.trim() || 'Alguien'} te llama · Toca para unirte`,
      data: { chatId: ring.chatId, seq: 0, tipo: 'llamada' as const },
    };
    const tokens = native.map((device) => device.pushToken).filter((token): token is string => Boolean(token));
    await Promise.all([
      tokens.length ? pushSender().sendDatos?.({ tokens, ttlSegundos: CALL_TIMEOUT_MS / 1000, data: ringData(ring) }) : undefined,
      common.fcm.length ? pushSender().send({ tokens: common.fcm, ...notice }) : undefined,
      sendWebPush(common.web, notice),
    ]);
  } catch (error) {
    failed('no se pudo avisar la llamada grupal')(error);
  }
}

/** Without `rechazo`: declining a group call is only of that phone, nobody else has to know. */
const ringData = (ring: GroupRingPush) => ({
  tipo: 'llamada',
  chatId: groupCallNoticeId(ring.chatId),
  nombre: groupCallNoticeName(ring.chatName, ring.fromName),
  video: ring.video ? '1' : '0',
  queda: String(CALL_TIMEOUT_MS),
});

/** They joined, or the room emptied: the phones of these people stop ringing. Never throws. */
export async function stopGroupRing(chatId: string, userIds: readonly string[]): Promise<void> {
  try {
    const devices = await DeviceModel.find({ userId: { $in: userIds }, platform: { $ne: 'web' }, capacidades: GROUP_CALL_NATIVE_CAPABILITY, pushToken: { $exists: true, $ne: '' } })
      .select('pushToken')
      .lean();
    const tokens = [...new Set(devices.map((device) => device.pushToken).filter((token): token is string => Boolean(token)))];
    if (tokens.length) await pushSender().sendDatos?.({ tokens, ttlSegundos: STOP_TTL_S, data: { tipo: 'llamada-fin', chatId: groupCallNoticeId(chatId) } });
  } catch (error) {
    failed('no se pudo apagar la llamada grupal')(error);
  }
}
