import type { LucideIcon } from 'lucide-react';
import { Children, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MAX_CATEGORY_NAME } from '@lilachat/shared';
import { useBackCloses } from '../../pwa/useBackCloses';

/**
 * The prototype's sheet (José 16/12, out_o9/v8 `.sheet`): off the edges, round all around, with cards of rows
 * inside. At the foot on a phone, in the middle on a computer. Escape or a click outside closes it.
 */
export function LinkSheet({ title, onClose, children, testId = 'hoja-enlaces' }: { title: string; onClose: () => void; children: ReactNode; testId?: string }) {
  useBackCloses(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-2.5 sm:items-center" onClick={onClose}>
      <div data-testid={testId} role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()} className="max-h-[85%] w-full max-w-[440px] space-y-2.5 overflow-y-auto rounded-[30px] bg-sheet px-3 pb-3.5 pt-2.5 text-on-surface shadow-2xl">
        <span aria-hidden className="mx-auto block h-1 w-9 rounded-full bg-outline/25" />
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Rows in their card (prototype `.acts`): 52 high, with a fine line between them. */
export function SheetCard({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-outline/10 overflow-hidden rounded-[22px] bg-surface">{Children.toArray(children)}</div>;
}

type RowProps = { testId: string; label: string; icon: LucideIcon; onClick: () => void; /** The current one: its icon filled. */ filled?: boolean; accent?: boolean; disabled?: boolean; trailing?: ReactNode };

export function SheetRow({ testId, label, icon: Icon, onClick, filled, accent, disabled, trailing }: RowProps) {
  return (
    <button type="button" data-testid={testId} aria-current={filled ? 'true' : undefined} disabled={disabled} onClick={onClick} className={`flex h-[52px] w-full items-center gap-3.5 px-[18px] text-left text-[15px] font-semibold hover:bg-on-surface/5 disabled:opacity-50 ${accent ? 'text-primary' : 'text-on-surface'}`}>
      <Icon size={21} aria-hidden className="shrink-0" fill={filled ? 'currentColor' : 'none'} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </button>
  );
}

/** A name and its button, for a new category or another name for one. `onSave` answers why it could not be saved. */
export function NameRow({ testId, initial = '', action, onSave, placeholder = 'Nombre de la categoría', maxLength = MAX_CATEGORY_NAME }: { testId: string; initial?: string; action: string; onSave: (name: string) => Promise<string | null>; placeholder?: string; maxLength?: number }) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = name.trim();
  const blocked = busy || !clean || clean === initial;
  const save = async () => {
    if (blocked) return;
    setBusy(true);
    const failure = await onSave(clean);
    setBusy(false);
    setProblem(failure ?? '');
  };
  return (
    <div>
      <div className="flex h-[52px] items-center pl-[18px] pr-2">
        <input autoFocus data-testid={testId} aria-label={placeholder} value={name} maxLength={maxLength} placeholder={placeholder} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void save()} className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-on-surface-variant" />
        <button type="button" data-testid={`${testId}-guardar`} disabled={blocked} onClick={() => void save()} className="h-11 shrink-0 rounded-full px-3 text-[15px] font-bold text-primary disabled:opacity-40">{action}</button>
      </div>
      {problem ? <p data-testid="problema-enlaces" className="px-[18px] pb-3 text-[13px] text-error">{problem}</p> : null}
    </div>
  );
}
