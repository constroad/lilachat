import { useEffect, useState } from 'react';
import { reportarError } from '../../ui/reportarError';
import type { FotoElegida } from '../envioDeFotos';
import { loadCropPreview, type CropPreview } from './cropPhoto';

/** The small copy the screen draws (the crop's and the pencil's), released when the editor closes. */
export function useCropPreview(photo: FotoElegida): { preview: CropPreview | null; failed: boolean } {
  const [preview, setPreview] = useState<CropPreview | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let loaded: CropPreview | null = null;
    loadCropPreview(photo)
      .then((result) => (alive ? setPreview((loaded = result)) : result.release()))
      .catch((error: unknown) => {
        reportarError('CropEditor.preview', error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      loaded?.release();
    };
  }, [photo]);
  return { preview, failed };
}
