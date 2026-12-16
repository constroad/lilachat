import type { ReactNode } from 'react';
import { Phone } from 'lucide-react';

/** A call fills a phone and is a window on a computer; its ink is white in both modes (prototype `callScreen`, José 16/12). */
export const CALL_WINDOW_CLASS = 'relative flex h-full w-full flex-col overflow-hidden text-on-call md:rounded-[30px] md:shadow-2xl';

type ButtonProps = { testId: string; label: string; pressed?: boolean; /** Its name under it, as in a voice call. */ named?: boolean; onClick: () => void; children: ReactNode };

/** A round control: 64 with its name in a voice call, 48 in the floating bar. The one that is on goes white. */
export function RoundButton(props: ButtonProps) {
  const button = (
    <button type="button" data-testid={props.testId} aria-label={props.label} title={props.label} aria-pressed={props.pressed} onClick={props.onClick} className={`grid shrink-0 place-items-center rounded-full transition-transform active:scale-95 ${props.named ? 'h-16 w-16' : 'h-12 w-12'} ${props.pressed ? 'bg-on-call text-call-bottom' : 'bg-on-call/[0.16] hover:bg-on-call/25'}`}>
      {props.children}
    </button>
  );
  if (!props.named) return button;
  return (
    <span className="flex w-[72px] flex-col items-center gap-1.5">
      {button}
      <span className="text-[12px]">{props.label}</span>
    </span>
  );
}

/** Hanging up, apart from the rest: the handset lying down, whole (prototype `call_end`). */
export function HangUpButton(props: { testId: string; label: string; size: 'big' | 'dock'; onClick: () => void }) {
  const big = props.size === 'big';
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} title={props.label} onClick={props.onClick} className={`grid shrink-0 place-items-center rounded-full bg-call-end transition-transform active:scale-95 ${big ? 'h-[72px] w-[72px]' : 'h-[58px] w-[58px]'}`}>
      <Phone size={big ? 30 : 24} fill="currentColor" className="rotate-[135deg]" />
    </button>
  );
}

/** The floating bar of a video call, with hanging up at its end. */
export function CallDock(props: { onHangUp: () => void; hangUpTestId?: string; hangUpLabel?: string; children: ReactNode }) {
  return (
    <div data-testid="barra-llamada" className="relative flex h-[76px] w-full max-w-[460px] items-center justify-evenly self-center rounded-full bg-call-bar/[0.85] px-2 backdrop-blur-lg">
      {props.children}
      <HangUpButton testId={props.hangUpTestId ?? 'btn-colgar'} label={props.hangUpLabel ?? 'Colgar'} size="dock" onClick={props.onHangUp} />
    </div>
  );
}
