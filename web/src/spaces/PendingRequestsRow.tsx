import { Inbox } from 'lucide-react';
import { requestsFor, type ClientWorkspace } from '@lilachat/shared';

/**
 * Who waits to come into the space, in sight for its admins as in the app (José 16/12: on the
 * web it was only inside menus). `inline`: a pill inside a header, where a whole row leaves a band.
 */
export function PendingRequestsRow({ space, onOpen, inline }: { space: ClientWorkspace; onOpen: () => void; inline?: boolean }) {
  const requests = requestsFor(space);
  if (requests === 0) return null;
  return (
    <button type="button" data-testid="espacio-requests" onClick={onOpen} className={`flex shrink-0 items-center gap-3 rounded-[23px] bg-primary/10 text-left hover:bg-primary/15 ${inline ? 'h-10 px-3 text-[13px]' : 'mx-3 mb-2 min-h-[46px] px-4 text-[15px]'}`}>
      <Inbox size={18} className="shrink-0 text-primary" />
      <span className="flex-1 font-bold">Solicitudes</span>
      <span className="grid h-6 min-w-[24px] place-items-center rounded-full bg-badge px-1.5 text-[12px] font-bold text-on-badge">{requests}</span>
    </button>
  );
}
