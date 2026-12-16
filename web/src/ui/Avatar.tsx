import { useState } from 'react';
import { Bot, NotebookPen, User, Users } from 'lucide-react';
import { avatarToneOf, initialsOfName, type AvatarTone } from '@lilachat/shared';
import type { ChatSummary } from '../chat/types';

/** Tailwind only sees literal classes: one per tone. */
export const AVATAR_TONE_BACKGROUND: Record<AvatarTone, string> = {
  'avatar-1': 'bg-avatar-1',
  'avatar-2': 'bg-avatar-2',
  'avatar-3': 'bg-avatar-3',
  'avatar-4': 'bg-avatar-4',
  'avatar-5': 'bg-avatar-5',
  'avatar-6': 'bg-avatar-6',
};

/** A group without a photo: one tone for all of them; a draft: tinted, in the accent (`chatPic` of the prototype). */
function lookOf(look: { kind: ChatSummary['kind']; bot?: boolean; tone: AvatarTone }): string {
  if (look.bot) return 'bg-badge text-on-badge';
  if (look.kind === 'notas') return 'bg-primary/[0.14] text-primary';
  return `${look.kind === 'group' ? 'bg-avatar-3' : AVATAR_TONE_BACKGROUND[look.tone]} text-on-avatar`;
}

/**
 * The photo, or two white initials on the person's own solid tone (José 16/12), or the icon
 * of a group, a draft or an app. El punto de presencia va PEGADO al borde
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
  /** Another tone than the one of the name. */
  tone?: AvatarTone;
}) {
  const initials = initialsOfName(name ?? '');
  // Una foto que no carga (enlace roto, bloqueada) cae a la inicial: un círculo vacío no dice quién es.
  const [fallo, setFallo] = useState<string | null>(null);
  const conFoto = Boolean(foto) && fallo !== foto;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className={`flex h-full w-full items-center justify-center rounded-full ${lookOf({ kind, bot, tone: tone ?? avatarToneOf(name ?? '') })}`}
        style={{ fontSize: size * 0.36 }}
      >
        {conFoto ? (
          <img src={foto} alt="" className="h-full w-full rounded-full object-cover" loading="lazy" onError={() => setFallo(foto ?? null)} />
        ) : bot ? (
          <Bot data-testid="avatar-bot" size={size * 0.55} strokeWidth={1.75} />
        ) : kind === 'group' ? (
          <Users size={size * 0.5} />
        ) : kind === 'notas' ? (
          <NotebookPen size={size * 0.5} />
        ) : initials ? (
          <span className="font-bold">{initials}</span>
        ) : (
          <User size={size * 0.5} />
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
