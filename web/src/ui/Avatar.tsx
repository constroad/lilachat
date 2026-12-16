import { useState } from 'react';
import { Bot, NotebookPen, Users } from 'lucide-react';
import type { AvatarTone } from '@lilachat/shared';
import type { ChatSummary } from '../chat/types';

/** Tailwind only sees literal classes: one per tone. */
const TONE_BACKGROUND: Record<AvatarTone, string> = {
  'avatar-1': 'bg-avatar-1',
  'avatar-2': 'bg-avatar-2',
  'avatar-3': 'bg-avatar-3',
  'avatar-4': 'bg-avatar-4',
  'avatar-5': 'bg-avatar-5',
};

/**
 * El avatar del diseño: círculo de acento con la inicial, o el icono de grupo
 * si es una conversación de varios. El punto de presencia va PEGADO al borde
 * inferior derecho, con un anillo del color del fondo para que se lea sobre
 * cualquier superficie.
 */
export function Avatar({
  name,
  kind = 'direct',
  size = 40,
  online,
  foto,
  bot,
  tone,
}: {
  name?: string | null;
  kind?: ChatSummary['kind'];
  size?: number;
  online?: boolean;
  /** La foto del chat o de la persona; sin ella, la inicial o el ícono. */
  foto?: string;
  /** An installed app (Lila): a sober robot instead of the initial (§118.2, point 8). */
  bot?: boolean;
  /** One UI (José 15/12): the person's own tone with the accent's ink, like the APK; without it, the accent. */
  tone?: AvatarTone;
}) {
  const initial = (name ?? '?').trim().slice(0, 1).toUpperCase() || '?';
  // Una foto que no carga (enlace roto, bloqueada) cae a la inicial: un círculo vacío no dice quién es.
  const [fallo, setFallo] = useState<string | null>(null);
  const conFoto = Boolean(foto) && fallo !== foto;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className={`flex h-full w-full items-center justify-center rounded-full ${tone && !bot ? `${TONE_BACKGROUND[tone]} text-primary` : 'bg-primary text-on-primary'}`}
        style={{ fontSize: size * 0.4 }}
      >
        {conFoto ? (
          <img src={foto} alt="" className="h-full w-full rounded-full object-cover" loading="lazy" onError={() => setFallo(foto ?? null)} />
        ) : bot ? (
          <Bot data-testid="avatar-bot" size={size * 0.55} strokeWidth={1.75} />
        ) : kind === 'group' ? (
          <Users size={size * 0.5} />
        ) : kind === 'notas' ? (
          <NotebookPen size={size * 0.5} />
        ) : (
          <span className="font-semibold">{initial}</span>
        )}
      </div>
      {online === undefined ? null : (
        <span
          data-testid="punto-presencia"
          className={`absolute bottom-0 right-0 rounded-full ring-2 ring-surface ${
            online ? 'bg-emerald-500' : 'bg-outline/50'
          }`}
          style={{ width: size * 0.25, height: size * 0.25 }}
        />
      )}
    </div>
  );
}
