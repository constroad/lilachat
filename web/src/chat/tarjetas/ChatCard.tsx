import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** The card around a poll, an event, a reminder or a checklist (José 16/12, prototype `echat`): the same surface whoever sent it. */
export const CHAT_CARD_FRAME = 'w-[290px] max-w-full overflow-hidden rounded-[22px] bg-surface px-3.5 pb-3 pt-3.5 text-on-surface';

export type ChatCardProps = {
  testId?: string;
  Icon: LucideIcon;
  /** What it is: «Encuesta de Ana Torres», «Checklist, 2 de 3». */
  label: string;
  title: string;
  /** Muted, under the title; an empty one is not drawn. */
  lines?: readonly (string | null | undefined)[];
  /** At the right of the label: edit, the menu. */
  aside?: ReactNode;
  /** A photo, from edge to edge of the frame. */
  photo?: string | null;
  children?: ReactNode;
};

/** What the four cards of the chat share; the APK's is `app/src/chat/cards/ChatCard.tsx`. Its frame is `CHAT_CARD_FRAME`: a thread or a window has its own. */
export function ChatCard(props: ChatCardProps) {
  return (
    <div data-testid={props.testId}>
      {props.photo ? <img src={props.photo} alt="" loading="lazy" className="-mx-3.5 mb-3 aspect-video w-[calc(100%+1.75rem)] max-w-none object-cover [:first-child>&]:-mt-3.5" /> : null}
      <div className="mb-1.5 flex min-h-[20px] items-center gap-2 text-[13px] font-semibold text-on-surface-variant">
        <props.Icon size={18} className="shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 truncate">{props.label}</p>
        {props.aside}
      </div>
      <p className="break-words text-base font-extrabold leading-[21px]">{props.title}</p>
      {props.lines?.map((line, index) => (line ? <p key={index} className="mt-0.5 break-words text-[13px] leading-[18px] text-on-surface-variant">{line}</p> : null))}
      {props.children}
    </div>
  );
}

/** A round button of the label's row: 36 drawn in 20 of height, so it does not push the title down. */
export function CardButton(props: { testId: string; label: string; Icon: LucideIcon; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} title={props.label} onClick={props.onClick} className="-my-2 -mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-background hover:text-on-surface">
      <props.Icon size={18} />
    </button>
  );
}

export const ChatCardError = ({ text }: { text?: string }) => (text ? <p role="alert" className="mt-2 text-[13px] font-bold leading-[18px] text-error">{text}</p> : null);
