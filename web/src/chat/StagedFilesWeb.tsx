import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Play, X } from 'lucide-react';
import { MOTION_MS, arrivedKeys, canEditPhoto, cssMotion, thumbEnterDelay } from '@lilachat/shared';

export type StagedFilesProps = {
  files: File[];
  onRemove: (index: number) => void;
  /** Opens the one preview (`SendFilesDialog`): caption, HD, remove. */
  onPreview: () => void;
  /** A photo's thumbnail opens its editor (José 17/12): cut it and draw on it. Without it, the preview. */
  onEdit?: (index: number) => void;
};

/** A stable key per picked file: removing one does not re-key (and re-animate) the ones after it. */
const fileKeys = new WeakMap<File, string>();
let nextFileKey = 0;
function keyOf(file: File): string {
  let key = fileKeys.get(file);
  if (!key) {
    key = `f${nextFileKey++}`;
    fileKeys.set(file, key);
  }
  return key;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * José 13/11: what was picked waits inside the field as thumbnails; a click
 * previews it. 15/12 (CHAT-MOTION c): each new one grows in after the one
 * before, a removed one shrinks away before it leaves, and the strip opens its
 * height instead of pushing the text down in one frame.
 */
export function StagedFilesWeb(props: StagedFilesProps) {
  const urls = useMemo(() => props.files.map((file) => (/^(image|video)\//.test(file.type) ? URL.createObjectURL(file) : null)), [props.files]);
  useEffect(() => () => urls.forEach((url) => url && URL.revokeObjectURL(url)), [urls]);
  const keys = props.files.map(keyOf);
  const shown = useRef<string[]>([]);
  const arrived = arrivedKeys(shown.current, keys);
  useEffect(() => {
    shown.current = keys;
  });
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const editable = (file: File) => Boolean(props.onEdit) && canEditPhoto(file.type);
  const remove = (index: number) => {
    const key = keys[index];
    if (!key || leaving.has(key)) return;
    if (reducedMotion()) return props.onRemove(index);
    setLeaving((before) => new Set(before).add(key));
    // It leaves the list once its shrink ended; the index is looked up again, the list may have changed.
    window.setTimeout(() => {
      setLeaving((before) => {
        const next = new Set(before);
        next.delete(key);
        return next;
      });
      const now = props.files.findIndex((file) => keyOf(file) === key);
      if (now >= 0) props.onRemove(now);
    }, MOTION_MS.thumbOut);
  };
  return (
    <div data-testid="adjuntos-en-espera" className="flex gap-2 overflow-x-auto px-2 pt-2" style={{ animation: `motion-strip-open ${cssMotion('resize')}` }}>
      {props.files.map((file, index) => {
        const key = keys[index]!;
        const arrival = arrived.indexOf(key);
        const motion = leaving.has(key)
          ? `motion-thumb-out ${cssMotion('thumbOut')} forwards`
          : arrival >= 0
            ? `motion-thumb-in ${cssMotion('thumbIn')} ${thumbEnterDelay(arrival)}ms both`
            : undefined;
        return (
          <div key={key} className="relative h-16 w-16 shrink-0" style={motion ? { animation: motion } : undefined}>
            <button type="button" data-testid="adjunto-en-espera" title={editable(file) ? 'Editar la foto' : 'Ver antes de enviar'} onClick={() => (editable(file) ? props.onEdit?.(index) : props.onPreview())} className="h-16 w-16 overflow-hidden rounded-lg border border-outline/20 bg-surface-variant">
              {urls[index] && file.type.startsWith('image/') ? <img src={urls[index]!} alt={file.name} className="h-full w-full object-cover" /> : null}
              {urls[index] && file.type.startsWith('video/') ? (
                <span className="relative block h-full w-full">
                  <video src={urls[index]!} muted className="h-full w-full object-cover" />
                  <Play size={18} className="absolute inset-0 m-auto text-on-primary" aria-hidden />
                </span>
              ) : null}
              {urls[index] ? null : <FileText size={22} className="m-auto text-on-surface-variant" aria-hidden />}
            </button>
            <button type="button" data-testid="quitar-adjunto" aria-label={`Quitar ${file.name}`} onClick={() => remove(index)} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-on-surface text-surface">
              <X size={12} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
