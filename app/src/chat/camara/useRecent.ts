import { useEffect, useState } from 'react';
import * as MediaLibrary from 'expo-media-library/legacy';
import { reportarError } from '../../ui/reportarError';

const RECENT = 12;

/** The latest photos of the gallery, ONLY if it is already allowed (the camera asks for nothing more). */
export function useRecent(wanted: boolean): MediaLibrary.Asset[] {
  const [recent, setRecent] = useState<MediaLibrary.Asset[]>([]);
  useEffect(() => {
    if (!wanted) return undefined;
    let alive = true;
    void loadRecent().then((assets) => alive && setRecent(assets));
    return () => {
      alive = false;
    };
  }, [wanted]);
  return recent;
}

async function loadRecent(): Promise<MediaLibrary.Asset[]> {
  try {
    const allowed = await MediaLibrary.getPermissionsAsync(false, ['photo']);
    if (!allowed.granted) return [];
    const page = await MediaLibrary.getAssetsAsync({ first: RECENT, mediaType: MediaLibrary.MediaType.photo, sortBy: [[MediaLibrary.SortBy.creationTime, false]] });
    return page.assets;
  } catch (error) {
    reportarError('Camera.recent', error);
    return [];
  }
}
