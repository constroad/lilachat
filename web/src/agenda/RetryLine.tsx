import { RotateCw } from 'lucide-react';

/** It could not be brought up to date: what there is stays, and a click tries again. */
export function RetryLine({ testId, text, onClick }: { testId?: string; text: string; onClick: () => void }) {
  return (
    <button type="button" role="alert" data-testid={testId} onClick={onClick} className="flex min-h-[48px] w-full items-center gap-2 rounded-3xl bg-error/10 px-4 py-3 text-left text-sm font-semibold text-error">
      <RotateCw size={16} className="shrink-0" aria-hidden /> <span className="min-w-0">{text}</span>
    </button>
  );
}
