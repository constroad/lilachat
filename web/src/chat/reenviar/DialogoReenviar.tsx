import { Forward, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { alternarDestino, MAXIMO_DE_DESTINOS, type ChatParaReenviar } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Overlay } from '../../ui/Overlay';
import type { ChatSummary } from '../types';
import { leerFrecuencias } from './frecuenciasDeEnvio';
import { groupTargets, orderSources, ownChatTargets, targetName, type TargetGroup } from './forwardTargetGroups';
import { useSpaceTargets, type ForwardSpace } from './useSpaceTargets';

const LOADING_ROWS = 2;

type Props = {
  jwt: string;
  /** The personal chats. */
  chats: ChatSummary[];
  /** José 14/12: the channels and DMs of my spaces too, the open one first. */
  spaces?: readonly ForwardSpace[];
  currentSpaceId?: string | null;
  /** How many messages go: the title says it when there are several. */
  count?: number;
  onReenviar: (chatIds: string[], mensaje: string) => void;
  onCerrar: () => void;
  onAviso: (texto: string) => void;
};

/**
 * «Reenviar» (José, 20/10; design `f1-web-reacciones-reenviar`), like WhatsApp:
 * a search box, «Chats frecuentes», and the chats grouped by where they live
 * —the open space, the personal ones and my other spaces (14/12)—, up to 5
 * with their checkbox, «Para:» with the chosen ones, a note and «Enviar».
 */
export function DialogoReenviar(props: Props) {
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [mensaje, setMensaje] = useState('');
  const spaceSources = useSpaceTargets(props.jwt, props.spaces ?? []);
  const sources = useMemo(
    () => orderSources({ ownChats: { id: '', title: '', chats: ownChatTargets(props.chats) }, spaces: spaceSources, currentSpaceId: props.currentSpaceId ?? null }),
    [props.chats, spaceSources, props.currentSpaceId]
  );
  const frecuencias = useMemo(() => leerFrecuencias(), []);
  const groups = groupTargets({ sources, frequencies: frecuencias, query: busqueda, now: Date.now() });
  const alternar = (id: string) => {
    const r = alternarDestino(elegidos, id);
    if (r.lleno) props.onAviso(`Puedes reenviar a ${MAXIMO_DE_DESTINOS} chats como máximo.`);
    setElegidos(r.elegidos);
  };
  const title = props.count && props.count > 1 ? `Reenviar ${props.count} mensajes` : 'Reenviar mensaje';

  return (
    <Overlay title={title} onClose={props.onCerrar} footer={<SendBar chosen={elegidos} nameOf={(id) => targetName(sources, id)} note={mensaje} onNote={setMensaje} onToggle={alternar} onSend={() => props.onReenviar(elegidos, mensaje.trim())} />}>
      <p className="-mt-2 mb-2 text-[12px] text-on-surface-variant">{elegidos.length === 1 ? '1 seleccionado' : `${elegidos.length} seleccionados`}</p>
      <label className="flex min-h-[44px] items-center gap-2 rounded-xl bg-background px-3">
        <Search size={16} className="text-on-surface-variant" />
        <input data-testid="buscar-reenviar" value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar chats, canales o contactos…" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </label>
      {groups.map((group) => (
        <TargetSection key={group.key} group={group} chosen={elegidos} onToggle={alternar} />
      ))}
      {!groups.length ? <p className="py-6 text-center text-sm text-on-surface-variant">No hay chats con ese nombre.</p> : null}
    </Overlay>
  );
}

function TargetSection({ group, chosen, onToggle }: { group: TargetGroup; chosen: readonly string[]; onToggle: (id: string) => void }) {
  return (
    <section data-testid={`grupo-reenviar-${group.key}`}>
      <p className="px-1 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-wide text-on-surface-variant">{group.title}</p>
      <ul>
        {group.chats.map((chat) => (
          <TargetRow key={chat.id} chat={chat} chosen={chosen.includes(chat.id)} onToggle={() => onToggle(chat.id)} />
        ))}
        {group.loading && !group.chats.length ? Array.from({ length: LOADING_ROWS }, (_, index) => <li key={index} aria-hidden className="my-2 h-10 animate-pulse rounded-lg bg-background" />) : null}
      </ul>
    </section>
  );
}

function TargetRow({ chat, chosen, onToggle }: { chat: ChatParaReenviar; chosen: boolean; onToggle: () => void }) {
  return (
    <li>
      <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-lg px-1 hover:bg-background">
        <Avatar name={chat.nombre} kind={chat.esGrupo ? 'group' : chat.esBorrador ? 'notas' : 'direct'} foto={chat.avatarUrl} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{chat.nombre}</span>
          {chat.subtitulo ? <span className="block truncate text-[12px] text-on-surface-variant">{chat.subtitulo}</span> : null}
        </span>
        <input type="checkbox" data-testid={`destino-${chat.id}`} checked={chosen} onChange={onToggle} className="h-5 w-5 accent-primary" />
      </label>
    </li>
  );
}

function SendBar(props: { chosen: readonly string[]; nameOf: (id: string) => string; note: string; onNote: (text: string) => void; onToggle: (id: string) => void; onSend: () => void }) {
  return (
    <div data-testid="pie-reenviar" className="flex flex-col gap-2">
      {props.chosen.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-on-surface-variant">Para:</span>
          {props.chosen.map((id) => (
            <button key={id} type="button" data-testid={`elegido-${id}`} onClick={() => props.onToggle(id)} className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
              {props.nameOf(id)} <X size={12} />
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <input data-testid="input-mensaje-reenviar" value={props.note} onChange={(evento) => props.onNote(evento.target.value)} placeholder="Añadir un mensaje…" className="min-h-[44px] flex-1 rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary" />
        <button type="button" data-testid="btn-reenviar" disabled={props.chosen.length === 0} onClick={props.onSend} className="flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50">
          Enviar <Forward size={16} />
        </button>
      </div>
    </div>
  );
}
