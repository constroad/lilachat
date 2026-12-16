type PreviewAnswer<Space> = { ok: true; data: Space } | { ok: false; status?: number; message?: string };

/** A code is looked up when the writing stops, not at every letter. */
export const JOIN_PREVIEW_DELAY_MS = 350;
const NOT_FOUND = 404;

/** Looks up whose code it is after a pause. The answer of a code that changed meanwhile is dropped: call what it returns to leave. */
export function watchJoinPreview<Space>(
  lookUp: () => Promise<PreviewAnswer<Space>>,
  on: { found: (space: Space) => void; failed: (text: string) => void },
  delayMs = JOIN_PREVIEW_DELAY_MS
): () => void {
  let current = true;
  const timer = setTimeout(() => {
    void lookUp().then((answer) => {
      if (!current) return;
      if (answer.ok) on.found(answer.data);
      else on.failed(answer.status === NOT_FOUND ? 'No encontramos un espacio con ese código.' : (answer.message ?? 'No se pudo revisar el código.'));
    });
  }, delayMs);
  return () => {
    current = false;
    clearTimeout(timer);
  };
}
