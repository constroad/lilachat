import { Bell, BellOff, Phone, Video, type LucideIcon } from 'lucide-react';

type Action = { testId: string; label: string; Icon: LucideIcon; run: () => void };

/** The info's quick actions in one card (José 16/12, prototype `info`), only the ones this chat has. */
export function ChatInfoActions(props: { muted: boolean; onCall?: (video: boolean) => void; onMute?: () => void }) {
  const { onCall, onMute, muted } = props;
  const actions: Action[] = [
    ...(onCall ? [{ testId: 'btn-info-llamar', label: 'Llamar', Icon: Phone, run: () => onCall(false) }, { testId: 'btn-info-video', label: 'Video', Icon: Video, run: () => onCall(true) }] : []),
    ...(onMute ? [{ testId: 'btn-info-silenciar', label: muted ? 'Activar' : 'Silenciar', Icon: muted ? Bell : BellOff, run: onMute }] : []),
  ];
  if (actions.length === 0) return null;
  return (
    <div data-testid="acciones-info" className="flex rounded-[26px] bg-surface py-1.5">
      {actions.map(({ testId, label, Icon, run }) => (
        <button key={testId} type="button" data-testid={testId} onClick={run} className="flex min-h-[64px] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-[20px] text-xs font-bold hover:bg-background">
          <Icon size={22} className="text-primary" aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}
