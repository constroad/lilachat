import { useAskToClose } from './useAskToClose';
import { useContext, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { PageHostContext } from './pageHost';
import { useBackCloses } from '../pwa/useBackCloses';

/**
 * How the window is dressed. `plain`: a form. `sheet`: a list of choices, the
 * prototype's floating `.sheet`. `page`: a screen of its own (Hilos, Pendientes,
 * Llamadas): the whole window on a phone, the list's column on a computer, or a
 * dialog where there is no column (`PageHostContext`).
 */
const LOOK = {
  plain: {
    backdrop: 'p-0 sm:p-4',
    panel: 'max-h-[92%] rounded-t-2xl bg-surface sm:rounded-2xl',
    header: 'border-b border-outline/15 px-4 py-3',
    title: 'text-base font-bold tracking-tight',
    body: 'overflow-y-auto px-4 py-4',
    footer: 'border-t border-outline/15 px-4 py-3',
    width: 'sm:max-w-md',
    closeHover: 'hover:bg-background',
  },
  sheet: {
    backdrop: 'p-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] sm:p-4',
    panel: 'max-h-[85%] rounded-[30px] bg-sheet text-on-surface',
    header: 'py-1 pl-5 pr-2 sm:pt-3',
    title: 'text-lg font-extrabold',
    body: 'overflow-y-auto px-3 pb-3.5',
    footer: 'px-5 pb-3.5',
    width: 'sm:max-w-md',
    closeHover: 'hover:bg-surface',
  },
  page: {
    backdrop: 'p-0 sm:p-4',
    panel: 'h-full bg-list pt-[env(safe-area-inset-top)] sm:h-auto sm:max-h-[92%] sm:rounded-[30px] sm:pt-0 dark:sm:ring-1 dark:sm:ring-outline/20',
    header: 'min-h-[62px] px-2 py-1.5 sm:pb-2 sm:pl-5 sm:pt-3',
    title: 'text-xl font-bold',
    body: 'overflow-y-auto px-3 pb-[calc(40px+env(safe-area-inset-bottom))] sm:pb-5',
    footer: 'px-4 pb-4',
    width: 'sm:max-w-md',
    closeHover: 'hover:bg-surface',
  },
  /**
   * A chat in a window (José 18/12, prototype `svcchat`): a sheet at 91 % of what the screen leaves on a phone (the
   * backdrop already ends above the keyboard), a dialog at 86 % from `sm`. The body is a column: the thread scrolls
   * inside it and the writing bar stays at its foot. It enters unless the person asked for less motion (`index.css`).
   */
  chat: {
    backdrop: 'p-0 sm:p-4',
    panel: 'obrix-chat-modal h-[91%] rounded-t-[28px] bg-chat-bg text-on-surface sm:h-[86%] sm:rounded-[28px] [@media(max-height:480px)]:!h-full dark:sm:ring-1 dark:sm:ring-outline/20',
    header: 'border-b border-outline/15 pb-2 pl-4 pr-3 pt-3.5',
    title: 'text-base font-bold',
    body: 'flex flex-col overflow-hidden',
    footer: '',
    width: 'sm:max-w-[600px]',
    closeHover: 'bg-surface hover:bg-on-surface/10',
  },
} as const;
export type OverlayLook = keyof typeof LOOK;


/** A sheet that places itself (the space switcher hangs from the list's corner) is dressed the same. */
export const SHEET_LOOK = LOOK.sheet;
export const SheetGrab = () => <span aria-hidden className="mx-auto mt-2.5 block h-1 w-9 shrink-0 rounded-full bg-outline/25 sm:hidden" />;

/**
 * La ventana modal de la web: una sola, para todo lo que se crea.
 *
 * El cierre es lo último que se sacrifica —`shrink-0`, 44 px de área táctil— y
 * además responde a Escape y al clic en el fondo. Un modal sin salida visible
 * en el celular deja al usuario tocando el botón de atrás, que cierra la
 * pestaña entera.
 *
 * It lives at the end of the body (E2E 12/11): inside the panel that opened it,
 * on the phone it sat under the thread panel, also `fixed z-30` and later in
 * the page, so «Editar» on an expense showed nothing.
 */
export function Overlay({
  title,
  heading,
  onClose: leave,
  children,
  footer,
  wide,
  header,
  look = 'plain',
  tab = false,
  unsaved = false,
  closeLabel,
  closeTestId,
}: {
  title: string;
  /** The title on screen, when it is not the window's name for a screen reader. Empty: the content brings its own. */
  heading?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** A list to explore (the channels of a space), not a form: twice the width on a computer. */
  wide?: boolean;
  /** Its own header (an app's form, design gst-02): the title and the close button keep their place. */
  header?: ReactNode;
  look?: OverlayLook;
  /** A page that is a tab of the bar: the bar stays under it and leads out of it, so it has no close button there. */
  tab?: boolean;
  /** Something was written or taken and is not saved: every way out of it (Back, Escape, the X, a tap outside) asks first. */
  unsaved?: boolean;
  /** What the close button says to a screen reader when «Cerrar» is not enough («Cerrar el chat»). */
  closeLabel?: string;
  closeTestId?: string;
}) {
  const { askToClose: onClose, dialog } = useAskToClose({ changed: unsaved, saving: false }, leave);
  const host = useContext(PageHostContext);
  useBackCloses(true, onClose);
  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onClose]);
  const style = LOOK[look];
  const heads = header ? <div className="min-w-0 flex-1">{header}</div> : heading === '' ? <span className="flex-1" /> : <h2 className={`line-clamp-2 min-w-0 flex-1 ${style.title}`}>{heading ?? title}</h2>;
  if (look === 'page' && host.column) {
    return createPortal(
      <section data-testid="overlay" role="region" aria-label={title} className="absolute inset-0 z-10 flex flex-col bg-list">
        <header className={`flex min-h-[62px] shrink-0 gap-2 py-1.5 ${header ? 'items-start px-4' : 'items-center px-2'}`}>
          {tab ? null : <CloseButton onClose={onClose} backArrow="always" hover="hover:bg-surface" />}
          {heads}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">{children}</div>
        {footer ? <div className={style.footer}>{footer}</div> : null}
        {dialog}
      </section>,
      host.column,
    );
  }
  const bar = look === 'page' && tab ? host.bar : null;

  return createPortal(
    <>
    <div
      className={`fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center ${style.backdrop}`}
      onClick={onClose}
    >
      <div
        data-testid="overlay"
        role="dialog"
        aria-label={title}
        onClick={(evento) => evento.stopPropagation()}
        className={`relative flex w-full flex-col overflow-hidden shadow-2xl ${wide ? 'sm:max-w-2xl' : style.width} ${style.panel}`}
      >
        {look === 'sheet' ? <SheetGrab /> : null}
        <header className={`flex gap-2 ${style.header} ${header ? 'items-start' : 'items-center'}`}>
          {heads}
          <span className={`contents ${bar ? 'max-sm:hidden' : ''}`}><CloseButton onClose={onClose} backArrow={look === 'page' && !header ? 'phone' : 'never'} hover={style.closeHover} label={closeLabel} testId={closeTestId} /></span>
        </header>

        <div className={`min-h-0 flex-1 ${style.body} ${bar ? 'max-sm:pb-[calc(96px+env(safe-area-inset-bottom))]' : ''}`}>{children}</div>

        {footer ? <div className={style.footer}>{footer}</div> : null}
        {bar ? <div className="sm:hidden">{bar}</div> : null}
      </div>
    </div>
    {dialog}
    </>,
    document.body,
  );
}

/** A page is left by the arrow before its title: on a phone, where a dialog on a computer keeps its X at the right, or always in the list's column. */
const CLOSE_STYLE = {
  always: 'order-first text-on-surface',
  phone: 'order-first text-on-surface sm:order-last sm:text-on-surface-variant',
  never: 'text-on-surface-variant',
} as const;

function CloseButton({ onClose, backArrow, hover, label, testId }: { onClose: () => void; backArrow: keyof typeof CLOSE_STYLE; hover: string; label?: string; testId?: string }) {
  return (
    <button type="button" data-testid={testId ?? 'btn-cerrar-overlay'} aria-label={label ?? 'Cerrar'} onClick={onClose} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${hover} ${CLOSE_STYLE[backArrow]}`}>
      {backArrow === 'never' ? null : <ArrowLeft size={22} className={backArrow === 'phone' ? 'sm:hidden' : undefined} />}
      {backArrow === 'always' ? null : <X size={20} className={backArrow === 'phone' ? 'hidden sm:block' : undefined} />}
    </button>
  );
}

/** The big title of a section's page (prototype `big`), for an `Overlay`'s `header`: what it is, a line under it, and its one action. */
export function PageTitle(props: { title: string; line: string; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-2 pb-3 pl-2 pt-4 sm:pl-0 sm:pt-1">
      <div className="min-w-0 flex-1">
        <h2 className="text-[30px] font-extrabold leading-9 tracking-[-0.02em] sm:text-[26px] sm:leading-8">{props.title}</h2>
        <p className="mt-1 truncate text-sm text-on-surface-variant">{props.line}</p>
      </div>
      {/* Level with the title and with the close button a computer shows beside it. */}
      {props.action ? <span className="-mt-1 shrink-0">{props.action}</span> : null}
    </div>
  );
}

/** El botón principal de los formularios de creación. */
export function PrimaryButton({
  children,
  onClick,
  disabled,
  testId,
  tall,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
  /** 52 px and a bolder label: a compact report section's only button (design imp-01). */
  tall?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      className={`grid w-full place-items-center rounded-xl bg-primary text-on-primary transition-opacity disabled:opacity-40 ${tall ? 'h-[52px] text-[16px] font-bold' : 'h-11 text-sm font-semibold'}`}
    >
      {children}
    </button>
  );
}

/** El texto de error de un formulario, siempre debajo de lo que falló. */
export function FieldError({ children }: { children: ReactNode }) {
  return children ? (
    <p data-testid="error-formulario" className="mt-1 text-[12px] leading-4 text-error">
      {children}
    </p>
  ) : null;
}
