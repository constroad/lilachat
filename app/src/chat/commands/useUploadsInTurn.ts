import { useRef, useState } from 'react';
import { createSerialRunner } from '@lilachat/shared';
import type { PhotoUpload } from './AppFormFields';

/** One photo at a time, whatever field or form it belongs to: ten taken in a row do not fight for the field's signal. */
const inTurn = createSerialRunner();
export const uploadInTurn = (upload: PhotoUpload): PhotoUpload => (photo, stamp) => inTurn(() => upload(photo, stamp));

/** The same, counting what is still going: the form does not leave without its photos. */
export function useUploadsInTurn(upload: PhotoUpload): { upload: PhotoUpload; uploading: number } {
  const [uploading, setUploading] = useState(0);
  const latest = useRef(upload);
  latest.current = upload;
  const counted = useRef<PhotoUpload>((photo, stamp) => {
    setUploading((before) => before + 1);
    return uploadInTurn(latest.current)(photo, stamp).finally(() => setUploading((before) => before - 1));
  });
  return { upload: counted.current, uploading };
}
