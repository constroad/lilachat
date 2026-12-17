import { ArrowLeft } from 'lucide-react';
import { canManageMembers, chatDetailTabs, initialChatDetailTab, type ChatDetailTab, type NotificationLevel } from '@lilachat/shared';
import { useState, type ReactNode } from 'react';
import type { BaseLocal } from '../../local/baseLocal';
import { ClientAccessSection } from '../../spaces/clients/ClientAccessWeb';
import { useClientOfChat } from '../../spaces/clients/useSpaceClients';
import { useMySpaces } from '../../spaces/currentSpace';
import { ConfirmChatAction } from '../MenuDeChat';
import type { ChatAction } from '../menuDelChat';
import type { ChatSummary, MensajeEnPantalla } from '../types';
import type { DetalleDelChat } from '../useDetalleDelChat';
import { ChatInfoActions } from './ChatInfoActions';
import { ChatSettingsTab, isSecretChat } from './ChatSettingsTab';
import { ChatSharedSection } from './ChatSharedSection';
import { DescripcionDelChat } from './DescripcionDelChat';
import { DetailTabBar } from './DetailTabBar';
import { IdentidadDelChat } from './IdentidadDelChat';
import { armarInfo } from './infoDelChat';
import { ParticipantesDelChat } from './ParticipantesDelChat';
import { useEditarChat } from './useEditarChat';
import { useBackCloses } from '../../pwa/useBackCloses';

const NO_APPS: ReadonlySet<string> = new Set();

/**
 * «Información» of a group, a contact or a note (W3b, design
 * `w3-web-info-grupo.png`): a third column of 400 px from 1024 px up; on
 * narrower screens, over the conversation.
 *
 * Pending 69: grouped in tabs like WhatsApp (Miembros · Media · Ajustes).
 * Dressed as the prototype's `info`: cards on the list's ground (José 16/12).
 */
export function PanelDeInfo(props: {
  chat: ChatSummary;
  detalle: DetalleDelChat | null;
  yo: string;
  jwt: string;
  base: BaseLocal | null;
  onCerrar: () => void;
  onAviso: (texto: string) => void;
  onCambio: () => void;
  onAccionDeChat: (chat: ChatSummary, accion: ChatAction) => void;
  /** Voice or video, when this chat can be called: the header's own. */
  onCall?: (video: boolean) => void;
  /** E3b: a group's notification level. */
  onLevel: (chat: ChatSummary, level: NotificationLevel) => void;
  onVerFoto: (mensaje: MensajeEnPantalla) => void;
  /** Tarjetas que arma la conversación (20/10: los fijados), antes de los archivos. */
  tarjetas?: ReactNode;
  /** A member's row opens their card (José, 25/10). */
  onViewPerson?: (userId: string) => void;
  /** A space admin deleted the channel: it leaves the list and closes. */
  onChannelDeleted?: (chat: ChatSummary) => void;
}) {
  useBackCloses(true, props.onCerrar);
  const { chat, detalle } = props;
  const editar = useEditarChat({ chatId: chat.id, jwt: props.jwt, onCambio: props.onCambio, onAviso: props.onAviso });
  const [confirmando, setConfirmando] = useState<ChatAction | null>(null);
  const [tab, setTab] = useState<ChatDetailTab>(() => initialChatDetailTab(chat.kind));
  // José 30/10 night: in a client's channel a space admin decides what each member sees.
  const client = useClientOfChat(chat.id);
  const { spaces } = useMySpaces(props.jwt);
  const info = armarInfo({ chat, detalle, yo: props.yo, spaceName: spaces?.find((one) => one.id === chat.workspaceId)?.name });
  const muted = Boolean(chat.muted ?? detalle?.silenciado);
  const spaceAdmin = Boolean(spaces?.find((one) => one.id === chat.workspaceId && canManageMembers(one.role)));
  const accessTarget = client && chat.workspaceId && spaceAdmin ? { jwt: props.jwt, spaceId: chat.workspaceId, clientId: client.id } : null;
  const appIds = detalle?.appIds ?? NO_APPS;
  const people = info.miembros.filter((member) => !member.esYo && !appIds.has(member.id)).map((member) => ({ id: member.id, name: member.nombre, photo: member.foto }));
  return (
    <aside data-testid="panel-info" className="fixed inset-0 z-30 flex flex-col bg-list pt-[env(safe-area-inset-top)] lg:static lg:z-auto lg:w-[400px] lg:shrink-0 lg:border-l lg:border-outline/15">
      <header className="flex min-h-[62px] shrink-0 items-center gap-2 px-2 py-1.5">
        <button type="button" data-testid="btn-cerrar-info" aria-label="Cerrar" onClick={props.onCerrar} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface">
          <ArrowLeft size={22} />
        </button>
        <h2 className="min-w-0 truncate text-base font-bold">Información</h2>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-[calc(40px+env(safe-area-inset-bottom))]">
        <IdentidadDelChat
          chat={chat}
          nombre={chat.name ?? chat.phone ?? 'Conversación'}
          foto={chat.avatarUrl ?? detalle?.foto}
          subtitulo={info.subtitulo}
          puedeEditar={info.puedeEditar}
          onRenombrar={editar.renombrar}
          onCambiarFoto={(archivo) => void editar.cambiarFoto(archivo)}
        />
        <ChatInfoActions muted={muted} onCall={props.onCall} onMute={chat.kind === 'notas' ? undefined : () => props.onAccionDeChat(chat, muted ? 'reactivar' : 'silenciar')} />
        {chat.kind !== 'direct' ? <DescripcionDelChat descripcion={detalle?.descripcion} editable={info.puedeEditar} onGuardar={editar.describir} /> : null}
        {props.tarjetas}
        <DetailTabBar tabs={chatDetailTabs(chat.kind, chat.encrypted)} active={tab} onChange={setTab} />
        {tab === 'members' && accessTarget ? <ClientAccessSection target={accessTarget} people={people} /> : null}
        {tab === 'members' && info.miembros.length ? (
          <ParticipantesDelChat
            jwt={props.jwt}
            workspaceId={chat.workspaceId}
            sharedChatId={chat.channel?.shared || chat.sharedFrom ? chat.id : undefined}
            miembros={info.miembros}
            memberSpaces={detalle?.memberSpaces}
            appIds={appIds}
            puedeAgregar={info.puedeAgregar}
            hasHistory={chat.lastSeq > 0}
            onAgregar={(userId, history, access) => void editar.addMember(userId, history, access)}
            clientJoin={Boolean(accessTarget)}
            onCambiarRol={(userId, role) => void editar.cambiarRol(userId, role)}
            onSacar={(userId) => void editar.sacar(userId)}
            onViewPerson={props.onViewPerson}
          />
        ) : null}
        {tab === 'media' ? <ChatSharedSection jwt={props.jwt} base={props.base} chatId={chat.id} secret={isSecretChat(chat, detalle)} onVerFoto={props.onVerFoto} /> : null}
        {tab === 'settings' ? (
          <ChatSettingsTab
            chat={chat}
            detalle={detalle}
            jwt={props.jwt}
            canLeave={info.puedeSalir}
            canDelete={info.puedeEliminar}
            onNotice={props.onAviso}
            onLevel={props.onLevel}
            onChatAction={props.onAccionDeChat}
            onAsk={setConfirmando}
            onDeleted={() => {
              props.onChannelDeleted?.(chat);
              props.onCerrar();
            }}
          />
        ) : null}
      </div>
      {confirmando ? (
        <ConfirmChatAction
          chat={chat}
          accion={confirmando}
          onCerrar={() => setConfirmando(null)}
          onConfirmar={() => {
            const accion = confirmando;
            setConfirmando(null);
            props.onAccionDeChat(chat, accion);
            if (accion === 'eliminar') props.onCerrar();
          }}
        />
      ) : null}
    </aside>
  );
}
