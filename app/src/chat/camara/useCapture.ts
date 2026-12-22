import { useRef, useState, type RefObject } from 'react';
import type { CameraCapturedPicture } from 'expo-camera';
import type { Asset } from 'expo-media-library/legacy';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { roomLeft, type GeoPoint, type TimemarkStampAsked } from '@lilachat/shared';
import type { LensHandle } from './Lens';
import type { TakenMedia } from './cameraTypes';
import type { BurstSession } from './useBurst';
import type { StampLook } from './useStampLook';
import { useVideoRecording } from './useVideoRecording';

const PHOTO_MIME = 'image/jpeg';
const VIDEO_MIME = 'video/mp4';
const MS_PER_SECOND = 1000;
const BLINK_IN_MS = 60;
const BLINK_OUT_MS = 160;
const BLINK_PEAK = 0.75;

const stampAt = (point: GeoPoint | null, logo: boolean, takenAt: string): TimemarkStampAsked => ({ timemark: true, point, logo, takenAt });
const pictureOf = (picture: CameraCapturedPicture, takenAt: string) => ({ uri: picture.uri, mime: PHOTO_MIME, fileName: `foto-${Date.now()}.jpg`, width: picture.width, height: picture.height, takenAt });

/** The shutter's white blink; with reduced motion nothing flashes. */
function useBlink() {
  const light = useSharedValue(0);
  const reduced = useReducedMotion();
  const blink = () => {
    if (!reduced) light.value = withSequence(withTiming(BLINK_PEAK, { duration: BLINK_IN_MS }), withTiming(0, { duration: BLINK_OUT_MS }));
  };
  return { blink, style: useAnimatedStyle(() => ({ opacity: light.value })) };
}

type Params = { lens: RefObject<LensHandle | null>; sound: boolean; maxSeconds?: number; look: StampLook; burst: BurstSession; first?: TakenMedia };

/**
 * The photo, the video, or a recent one picked from the strip. One shot waits for `retake`; in a burst each goes to who
 * asked and the shutter answers again as soon as the lens is free, while the last picture is still being saved.
 */
export function useCapture({ lens, sound, maxSeconds, look, burst, first }: Params) {
  const { blink, style: blinkStyle } = useBlink();
  const [shooting, setShooting] = useState(false);
  /** Two taps in the same instant take one. */
  const locked = useRef(false);
  const [saving, setSaving] = useState(0);
  const [taken, setTaken] = useState<TakenMedia | null>(first ?? null);
  const video = useVideoRecording(lens, sound, maxSeconds);
  const full = roomLeft(burst.shots, burst.max) - saving <= 0;
  const frozen = (takenAt: string) => (look.on ? { stamp: stampAt(look.live.point, Boolean(look.logoUrl), takenAt), seen: { stamp: look.live.stamp, logoUrl: look.logoUrl } } : {});
  const keep = (media: TakenMedia) => (burst.on ? burst.add(media) : setTaken(media));
  const shoot = async () => {
    if (locked.current || full || !lens.current) return;
    const lock = (on: boolean) => ((locked.current = on), setShooting(on));
    lock(true);
    setSaving((before) => before + 1);
    blink();
    const takenAt = new Date().toISOString();
    const stamped = frozen(takenAt);
    const saved = () => setSaving((before) => before - 1);
    const free = await lens.current.takePicture((picture) => {
      keep({ ...pictureOf(picture, takenAt), ...stamped });
      saved();
      if (!burst.on) lock(false);
    });
    if (!free) saved();
    if (!free || burst.on) lock(false);
  };
  const record = async () => {
    if (video.busy()) return video.stop();
    if (full) return;
    const recorded = await video.start();
    if (recorded) keep({ uri: recorded.uri, mime: VIDEO_MIME, fileName: `video-${Date.now()}.mp4`, takenAt: recorded.startedAt, seconds: Math.round((Date.now() - Date.parse(recorded.startedAt)) / MS_PER_SECOND), ...frozen(recorded.startedAt) });
  };
  const pick = (asset: Asset) => setTaken({ uri: asset.uri, mime: PHOTO_MIME, fileName: asset.filename, width: asset.width, height: asset.height, takenAt: new Date(asset.creationTime).toISOString() });
  const retake = () => ((locked.current = false), setTaken(null), setShooting(false));
  return { blinkStyle, shooting, saving, full, taken, recording: video.recording, elapsedMs: video.elapsedMs, videoProblem: video.problem, stopRecording: video.stop, shoot, record, pick, retake };
}
export type Capture = ReturnType<typeof useCapture>;
