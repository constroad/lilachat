import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Overlay } from '../../ui/Overlay';
import { useReturnFocus } from './useReturnFocus';

type DialogProps = {
  /** `page`: a form of its own («Nueva deuda»). `sheet`: what opens over the debt's chat. */
  look?: 'page' | 'sheet';
  title: string;
  subtitle?: string;
  action?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
};

const SheetTitle = ({ heading, title, subtitle, action }: Pick<DialogProps, 'title' | 'subtitle' | 'action'> & { heading: Ref<HTMLHeadingElement> }) => (
  <div className="flex items-start">
    {/* As wide as the close button at the other side, so the title is in the middle. */}
    <span className="flex w-10 shrink-0 justify-start">{action ? <span className="-ml-3">{action}</span> : null}</span>
    <div className="min-w-0 flex-1 py-2 text-center">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-extrabold leading-[26px] outline-none">{title}</h2>
      {subtitle ? <p data-testid="deuda-subtitulo" className="break-words text-sm leading-5 tabular-nums text-on-surface-variant">{subtitle}</p> : null}
    </div>
  </div>
);

/** The window of every debt screen (prototype `out_o9/v9`): a page with its big title, or a sheet with it in the middle. */
export function DebtDialog({ look = 'sheet', title, subtitle, action, onClose, footer, children }: DialogProps) {
  useReturnFocus();
  const heading = useRef<HTMLHeadingElement>(null);
  // Without a field that took it, the focus starts on the title: Tab goes on inside the dialog, not behind it.
  useEffect(() => {
    if (!heading.current?.closest('[data-testid="overlay"]')?.contains(document.activeElement)) heading.current?.focus();
  }, []);
  if (look === 'page') {
    return (
      <Overlay look="page" title={title} heading="" onClose={onClose} footer={footer}>
        <h2 ref={heading} tabIndex={-1} className="px-2 pb-4 text-[30px] font-extrabold leading-[1.12] tracking-[-0.02em] outline-none">{title}</h2>
        {children}
      </Overlay>
    );
  }
  return (
    <Overlay look="sheet" title={title} header={<SheetTitle heading={heading} title={title} subtitle={subtitle} action={action} />} onClose={onClose} footer={footer}>
      {children}
    </Overlay>
  );
}

/** How much is paid, in the accent; `slim` in a row of the list. */
export function DebtProgress({ percent, slim }: { percent: number; slim?: boolean }) {
  return (
    <span role="progressbar" aria-label="Pagado" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={`block w-full overflow-hidden rounded-full bg-outline/15 ${slim ? 'h-[5px]' : 'h-2'}`}>
      <span className="block h-full rounded-full bg-badge" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** Enter in any field saves: an implicit submit needs a submit button in the form. */
export const SubmitOnEnter = () => <button type="submit" hidden tabIndex={-1} aria-hidden />;
