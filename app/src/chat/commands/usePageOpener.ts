import { useEffect, useState } from 'react';
import { PageOpener } from '@lilachat/shared';
import { openPage } from './openPage';

/** The pages of this place's ⚡ (`pageAnswer`): they open while the person is still here. */
export function usePageOpener(key: string, onOpened?: () => void): PageOpener {
  const [opener] = useState(() => new PageOpener(openPage));
  opener.onOpened = onOpened;
  useEffect(() => {
    opener.place = key;
    return () => void (opener.place = '');
  }, [opener, key]);
  return opener;
}
