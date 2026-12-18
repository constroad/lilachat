import { editedFileName, isUntouchedMarkup, markupPlan, type PenStroke, type PhotoMarkup } from '@lilachat/shared';

/** The cut is saved almost untouched: the send queue makes it lighter afterwards, unless «HD» (as the APK). */
const SAVE_QUALITY = 0.92;

/** Lines already in the canvas's pixels (`markupPlan`): round ends and joins, like the app's pencil. */
export function paintStrokes(context: CanvasRenderingContext2D, strokes: readonly PenStroke[]): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of strokes) {
    const [first, ...rest] = stroke.points;
    if (!first) continue;
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.beginPath();
    context.moveTo(first.x, first.y);
    for (const point of rest) context.lineTo(point.x, point.y);
    context.stroke();
  }
}

function canvasBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas without picture'))), type, SAVE_QUALITY));
}

/**
 * The picked photo with its lines and its cut, at its real size (José 17/12): drawn from the file, never from
 * what the screen shows. Untouched, the same file goes back. `createImageBitmap` turns it as its EXIF says, like
 * the `<img>` the editor shows.
 */
export async function renderEditedPhoto(file: File, markup: PhotoMarkup): Promise<File> {
  if (isUntouchedMarkup(markup)) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const plan = markupPlan({ width: bitmap.width, height: bitmap.height }, markup);
    const canvas = document.createElement('canvas');
    canvas.width = plan.source.width;
    canvas.height = plan.source.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas without 2d context');
    context.drawImage(bitmap, -plan.source.originX, -plan.source.originY);
    paintStrokes(context, plan.strokes);
    const png = file.type === 'image/png';
    const type = png ? 'image/png' : 'image/jpeg';
    return new File([await canvasBlob(canvas, type)], editedFileName(file.name, png), { type, lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}
