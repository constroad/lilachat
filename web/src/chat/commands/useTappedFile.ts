import { useEffect, useRef, useState } from 'react';
import { followTappedFile, tappedFileOf, tappedFileStep, withoutTappedFile, type EphemeralAnswer } from '@lilachat/shared';
import { usePortalFileViewer } from '../../spaces/clients/PortalFileViewer';

/**
 * One tap on a card's «Ver PDF» opens the viewer, not the panel (José
 * 16/12/2026). `shown` is what the panel keeps; `tappedFile.ts` decides.
 */
export function useTappedFile(answers: readonly EphemeralAnswer[], onDismiss: (commandId: string) => void) {
  const { open, awaitPdf, viewer } = usePortalFileViewer();
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const tapped = tappedFileOf(answers, Date.now(), closedAt);
  const latest = useRef({ tapped, onDismiss });
  latest.current = { tapped, onDismiss };
  const step = tappedFileStep(tapped);
  useEffect(() => {
    followTappedFile(latest.current.tapped, { open, awaitPdf }, latest.current.onDismiss, setClosedAt);
  }, [step, open, awaitPdf]);
  return { shown: withoutTappedFile(answers, Date.now(), closedAt), viewer };
}
