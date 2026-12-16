import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { markFeedback, SIGN_IN_CODE_LENGTH } from '@lilachat/shared';
import { ObrixMark, type MarkAnswer } from '../ui/ObrixMark';

const STILL: MarkAnswer = {};

/** A screen of the way in (José 16/12, prototype `out_o9/v9`): one narrow column in the middle, cards 12 apart. */
export function EntryPage(props: { testId?: string; onBack?: () => void; backTestId?: string; children: ReactNode }) {
  return (
    <main className="relative grid min-h-full grow place-items-center px-4 py-16" data-testid={props.testId}>
      {props.onBack ? (
        <button type="button" data-testid={props.backTestId} aria-label="Volver" onClick={props.onBack} className="absolute left-2 top-2 grid h-12 w-12 place-items-center rounded-full hover:bg-surface-variant">
          <ArrowLeft size={24} />
        </button>
      ) : null}
      <div className="flex w-full max-w-sm flex-col gap-3">{props.children}</div>
    </main>
  );
}

/** The mark drawing itself and answering, what the screen asks and one line. `strong`: the email or the number, on its own line. `mark` takes its place when there is more to draw. */
export function EntryHero(props: { size: number; title: string; children?: ReactNode; strong?: string; answer?: MarkAnswer; mark?: ReactNode; as?: 'h1' | 'h2' }) {
  const Title = props.as ?? 'h1';
  return (
    <div className="flex flex-col items-center px-3 pb-3 text-center">
      {props.mark ?? <ObrixMark size={props.size} draw answer={props.answer ?? STILL} />}
      <Title className="mt-5 text-balance text-[27px] font-extrabold leading-[1.15] tracking-[-0.02em]">{props.title}</Title>
      <p className="mt-2 text-balance text-[15px] leading-[1.45] text-on-surface-variant">
        {props.children}
        {props.strong ? <b className="block break-words font-bold text-on-surface">{props.strong}</b> : null}
      </p>
    </div>
  );
}

const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Six boxes over one invisible input: they only draw what is written. */
export function CodeCells(props: { code: string; refused: boolean; accepted: boolean; inputRef: React.RefObject<HTMLInputElement>; onChange: (typed: string) => void }) {
  const { code, refused, accepted } = props;
  const { cells } = markFeedback({ reducedMotion: reducedMotion() });
  const ring = (index: number) => (refused ? 'ring-error' : accepted ? 'ring-primary' : index === code.length ? 'group-focus-within:ring-primary ring-transparent' : 'ring-transparent');
  return (
    <label className="group relative mt-2.5 grid grid-cols-6 gap-2">
      {Array.from({ length: SIGN_IN_CODE_LENGTH }, (_unused, index) => (
        <span
          key={index}
          className={`grid h-[62px] place-items-center rounded-[20px] bg-surface text-[26px] font-extrabold tabular-nums ring-2 ${ring(index)}`}
          style={accepted && cells.ms > 0 ? { animation: `obrix-cell ${cells.ms}ms ease-out ${index * cells.stagger}ms`, ['--obrix-cell-rise' as string]: `-${cells.rise}px` } : undefined}
        >
          {code[index] ?? ''}
        </span>
      ))}
      {/* Twice as long: the digit that starts a new code goes over a refused one (`typedCode`). */}
      <input ref={props.inputRef} data-testid="input-codigo" aria-label="Código" inputMode="numeric" autoComplete="one-time-code" maxLength={SIGN_IN_CODE_LENGTH * 2} value={code} onChange={(event) => props.onChange(event.target.value)} className="absolute inset-0 w-full cursor-text opacity-0" />
    </label>
  );
}
