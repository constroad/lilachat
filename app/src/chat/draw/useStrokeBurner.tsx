import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { canEditPhoto, editedFileName, isUntouchedMarkup, markupPlan, type MarkupPlan, type PhotoMarkup } from '@lilachat/shared';
import type { FotoElegida } from '../envioDeFotos';
import { BURNER_HTML, burnerMessageOf, loadCall, paintCall, savedTypeOf } from './burnerPage';

/** A photo that takes longer than this to paint is given up (ms): the editor says so and keeps the lines. */
const BURN_TIMEOUT_MS = 60_000;
/** A HEIC (or anything the WebView may not decode) goes first to a JPEG this close to the original. */
const DECODABLE_QUALITY = 0.95;

type Job = { photo: FotoElegida; markup: PhotoMarkup; resolve: (photo: FotoElegida) => void; reject: (error: Error) => void };

/** The photo as a file the WebView decodes for sure: JPEG, PNG or WebP stay as they are. */
async function decodable(photo: FotoElegida): Promise<{ uri: string; mime: string }> {
  if (canEditPhoto(photo.mimeType)) return { uri: photo.uri, mime: photo.mimeType! };
  const context = ImageManipulator.manipulate(photo.uri);
  const image = await context.renderAsync();
  try {
    const saved = await image.saveAsync({ compress: DECODABLE_QUALITY, format: SaveFormat.JPEG });
    return { uri: saved.uri, mime: 'image/jpeg' };
  } finally {
    image.release();
    context.release();
  }
}

/** The painted photo on disk, in place of the picked one; its stamp, if any, is still burned by the server. */
async function savePainted(photo: FotoElegida, plan: MarkupPlan, base64: string): Promise<FotoElegida> {
  const type = savedTypeOf(photo.mimeType);
  const png = type === 'image/png';
  const uri = `${FileSystem.cacheDirectory}dibujo-${Date.now()}.${png ? 'png' : 'jpg'}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  return { ...photo, uri, fileName: editedFileName(photo.fileName, png), mimeType: type, fileSize: null, width: plan.source.width, height: plan.source.height };
}

/**
 * Paints the lines into the real photo (José 17/12: «la imagen final sale a tamaño real»). `view` is a hidden
 * WebView mounted only while a photo is being painted; `burn` gives the painted photo, or the same one untouched.
 */
export function useStrokeBurner(): { view: ReactNode; burn: (photo: FotoElegida, markup: PhotoMarkup) => Promise<FotoElegida> } {
  const [job, setJob] = useState<Job | null>(null);
  const web = useRef<WebView>(null);
  const plan = useRef<MarkupPlan | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settle = (outcome: { photo: FotoElegida } | { error: Error }) => {
    clearTimeout(timer.current);
    setJob(null);
    if ('photo' in outcome) job?.resolve(outcome.photo);
    else job?.reject(outcome.error);
  };
  const burn = (photo: FotoElegida, markup: PhotoMarkup) => {
    if (isUntouchedMarkup(markup)) return Promise.resolve(photo);
    return new Promise<FotoElegida>((resolve, reject) => {
      plan.current = null;
      setJob({ photo, markup, resolve, reject });
      timer.current = setTimeout(() => {
        setJob(null);
        reject(new Error('painting the photo took too long'));
      }, BURN_TIMEOUT_MS);
    });
  };
  const started = useRef<Job | null>(null);
  const start = async () => {
    // Once per photo: a page that loads again does not decode it twice.
    if (!job || started.current === job) return;
    started.current = job;
    try {
      const source = await decodable(job.photo);
      const base64 = await FileSystem.readAsStringAsync(source.uri, { encoding: FileSystem.EncodingType.Base64 });
      web.current?.injectJavaScript(loadCall(source.mime, base64));
    } catch (error) {
      settle({ error: error instanceof Error ? error : new Error(String(error)) });
    }
  };
  const onMessage = (event: WebViewMessageEvent) => {
    const message = burnerMessageOf(event.nativeEvent.data);
    if (!job || !message) return;
    if (message.type === 'failed') return settle({ error: new Error(`burner: ${message.reason}`) });
    if (message.type === 'size') {
      plan.current = markupPlan(message, job.markup);
      return web.current?.injectJavaScript(paintCall(plan.current, savedTypeOf(job.photo.mimeType)));
    }
    if (plan.current) {
      savePainted(job.photo, plan.current, message.base64).then((photo) => settle({ photo }), (error: Error) => settle({ error }));
    }
  };
  const view = job ? (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <WebView ref={web} testID="pintor-de-trazos" originWhitelist={['about:blank']} source={{ html: BURNER_HTML }} javaScriptEnabled allowFileAccess={false} setSupportMultipleWindows={false} onLoadEnd={() => void start()} onMessage={onMessage} />
    </View>
  ) : null;
  return { view, burn };
}
