import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Image } from 'expo-image';
import { addStroke, blankMarkup, fitContain, PEN_COLORS, PEN_SIZES, undoLastStroke, type PhotoMarkup, type Point, type Rect } from '@lilachat/shared';
import { reportarError } from '../../ui/reportarError';
import type { FotoElegida } from '../envioDeFotos';
import { CropFooter, type FooterTexts } from '../crop/CropControls';
import { useCropPreview } from '../crop/useCropPreview';
import { DrawHeader, PenBar, type Pen } from './DrawControls';
import { PenOverlay, StrokeLines } from './PenLayers';
import { useStrokeBurner } from './useStrokeBurner';

/** Room around the photo; at the sides wider than Android's back gesture, as the crop's (01/11). */
const PADDING_X = 40;
const PADDING_Y = 20;
const DRAW_TEXTS: FooterTexts = { idle: 'Dibuja con el dedo sobre la foto', busy: 'Guardando el dibujo…', failed: 'No se pudo guardar el dibujo. Inténtalo de nuevo.' };

type Size = { width: number; height: number };

function shownRect(preview: Size | null, box: Size | null): Rect | null {
  if (!preview || !box || box.width <= PADDING_X * 2 || box.height <= PADDING_Y * 2) return null;
  const fitted = fitContain(preview.width, preview.height, box.width - PADDING_X * 2, box.height - PADDING_Y * 2);
  return { ...fitted, x: fitted.x + PADDING_X, y: fitted.y + PADDING_Y };
}

/**
 * Draw on a photo before sending it (José 17/12: «dibujar trazos tanto en el apk como en el pwa»), with the
 * web's five colors, three widths and «Deshacer». The lines live as fractions of the photo (`photoMarkup`)
 * and are painted into the real photo, not the screen's copy (`useStrokeBurner`). Over «Enviar fotos», like
 * the crop: two Android modals do not stack well.
 */
export function DrawEditor(props: { photo: FotoElegida; onCancel: () => void; onDone: (photo: FotoElegida) => void }) {
  const { preview, failed: previewFailed } = useCropPreview(props.photo);
  const [box, setBox] = useState<Size | null>(null);
  const shown = useMemo(() => shownRect(preview, box), [preview, box]);
  const [markup, setMarkup] = useState<PhotoMarkup>(blankMarkup);
  const [pen, setPen] = useState<Pen>({ color: PEN_COLORS[0], width: PEN_SIZES[1].width });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const burner = useStrokeBurner();
  const onStroke = (points: Point[]) => setMarkup((before) => addStroke(before, { ...pen, points }));
  const finish = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      props.onDone(await burner.burn(props.photo, markup));
    } catch (error) {
      reportarError('DrawEditor.finish', error);
      setFailed(true);
      setBusy(false);
    }
  };
  const size = shown ? { width: shown.width, height: shown.height } : null;
  return (
    <View className="absolute inset-0 bg-black" testID="pantalla-dibujar">
      <DrawHeader canUndo={markup.strokes.length > 0 && !busy} onCancel={props.onCancel} onUndo={() => setMarkup(undoLastStroke)} />
      <View testID="area-de-dibujo" className="flex-1" onLayout={(event) => setBox({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
        {preview && shown && size ? (
          <View style={{ position: 'absolute', left: shown.x, top: shown.y, width: size.width, height: size.height }}>
            <Image source={preview.image} pointerEvents="none" style={{ width: size.width, height: size.height }} contentFit="fill" />
            <StrokeLines lines={markup.strokes} size={size} />
            {busy ? null : <PenOverlay size={size} color={pen.color} width={pen.width} onStroke={onStroke} />}
          </View>
        ) : (
          <ActivityIndicator color="white" style={{ flex: 1 }} />
        )}
      </View>
      <PenBar pen={pen} onPen={setPen} />
      <CropFooter texts={DRAW_TEXTS} doneTestID="btn-listo-dibujo" failed={failed || previewFailed} busy={busy} ready={shown !== null} onDone={() => void finish()} />
      {burner.view}
    </View>
  );
}
