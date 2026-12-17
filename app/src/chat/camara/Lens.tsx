import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Linking, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions, type CameraCapturedPicture } from 'expo-camera';
import { VIDEO_BITRATE } from '@lilachat/shared';
import { reportarError } from '../../ui/reportarError';
import type { FlashMode } from './flash';

/** Native and whole: what uploads it makes it lighter once (Portal's standard, 28/10). */
const PHOTO_QUALITY = 1;

export type LensHandle = {
  /** True as soon as the lens is free for another one; the picture comes later by `onSaved`. False: it could not. */
  takePicture: (onSaved: (picture: CameraCapturedPicture) => void) => Promise<boolean>;
  /** One photo, waited for; null when the camera is not on. */
  capture: () => Promise<{ uri: string; mime: string } | null>;
  record: (maxSeconds: number) => Promise<string | null>;
  stopRecording: () => void;
};
type Props = { front: boolean; /** The full camera blinks by itself. */ quiet?: boolean; mode?: 'picture' | 'video'; flash?: FlashMode; mute?: boolean; active?: boolean; /** As the patched CameraView takes it (`nativeZoomOf`). */ zoom?: number; onReady?: (event?: { minZoom?: unknown; maxZoom?: unknown }) => void };

/**
 * The APK's only lens (José 17/12: «solo usamos una, no diferentes versiones»): the full camera and the round one of a
 * signing are drawn on this, and nothing else touches expo-camera's view but the code scanner.
 */
export const Lens = forwardRef<LensHandle, Props>(function Lens(props, ref) {
  const camera = useRef<CameraView>(null);
  useImperativeHandle(ref, () => ({
    /** A saved picture frees the lens too: the emulator's made-up photo never answers the quick way (E2E 17/12). */
    takePicture: (onSaved) =>
      new Promise<boolean>((free) => {
        const view = camera.current;
        if (!view) return free(false);
        const onPictureSaved = (picture: CameraCapturedPicture) => (onSaved(picture), free(true));
        const failed = (error: unknown) => (reportarError('Lens.takePicture', error), free(false));
        view.takePictureAsync({ quality: PHOTO_QUALITY, shutterSound: false, onPictureSaved }).then(() => free(true), failed);
      }),
    capture: async () => {
      const shot = await camera.current?.takePictureAsync({ quality: PHOTO_QUALITY, shutterSound: false }).catch((error: unknown) => (reportarError('Lens.capture', error), undefined));
      return shot?.uri ? { uri: shot.uri, mime: 'image/jpeg' } : null;
    },
    record: async (maxDuration) => (await camera.current?.recordAsync({ maxDuration }))?.uri ?? null,
    stopRecording: () => camera.current?.stopRecording(),
  }), []);
  return <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={props.front ? 'front' : 'back'} mode={props.mode ?? 'picture'} flash={props.flash ?? 'off'} mute={props.mute ?? false} animateShutter={!props.quiet} videoQuality="720p" videoBitrate={VIDEO_BITRATE} active={props.active ?? true} {...(props.zoom === undefined ? {} : { zoom: props.zoom })} onCameraReady={props.onReady} />;
});

/** The camera's permission, asked once by itself; later by its button, or in the phone's settings when Android no longer asks. */
export function useLensPermission() {
  const [permission, request] = useCameraPermissions();
  const asked = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void request();
  }, [permission, request]);
  const blocked = permission?.canAskAgain === false;
  return { granted: permission?.granted === true, denied: permission?.granted === false, blocked, ask: () => void (blocked ? Linking.openSettings() : request()) };
}
