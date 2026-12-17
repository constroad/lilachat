import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, UserPlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { AccionDeMiembro } from '@lilachat/shared';
import { membersHeading } from '@lilachat/shared';
import { ContactPicker } from '../../contacts/ContactPicker';
import type { Contact } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { ListCard, ROW_LINE, ROW_TITLE, SectionLabel } from '../../ui/ListCard';
import { MENU_PANEL, MENU_ROW } from '../../ui/menuStyle';
import { Overlay } from '../../ui/Overlay';
import { RowIcon, RowText, SETTINGS_ROW, SettingsCard } from '../../ui/SettingsRow';
import type { MiembroEnInfo } from './infoDelChat';
import { useAddCandidates } from './useAddCandidates';
import { HistoryChoiceDialog } from './HistoryChoiceDialog';
import { JoinClientChannelDialog } from '../../spaces/clients/ClientAccessWeb';
import type { MemberAccess } from '@lilachat/shared';
import { MenuRoot } from '../../ui/MenuRoot';

const ETIQUETAS: Record<AccionDeMiembro, string> = { 'hacer-admin': 'Nombrar admin', 'dejar-admin': 'Quitar como admin', sacar: 'Sacar del grupo' };
/** An app is taken out of the channel, and stays out until an admin adds it again (pending 91). */
const labelOf = (isApp: boolean, accion: AccionDeMiembro) => (isApp && accion === 'sacar' ? 'Quitar del canal' : ETIQUETAS[accion]);

/** Los participantes del grupo (W3b): sumar, y el menú de cada uno con lo que se puede. */
export function ParticipantesDelChat(props: {
  jwt: string;
  /** Inside a space, «Agregar miembros» lists the space's members. */
  workspaceId?: string;
  /** José 11/11: a channel shared with other spaces offers their people too. */
  sharedChatId?: string;
  miembros: MiembroEnInfo[];
  /** In a shared channel, the space of whoever comes from another one. */
  memberSpaces?: ReadonlyMap<string, string>;
  /** The installed apps among them (pending 91). */
  appIds: ReadonlySet<string>;
  puedeAgregar: boolean;
  /** The chat already has messages: adding someone asks whether they see them. */
  hasHistory?: boolean;
  onAgregar: (userId: string, history?: boolean, access?: MemberAccess) => void;
  /** A client's channel and I am a space admin (José 30/10 night): adding asks what they see, too. */
  clientJoin?: boolean;
  onCambiarRol: (userId: string, role: 'admin' | 'member') => void;
  onSacar: (userId: string) => void;
  /** Tapping a row opens that person's card (José, 25/10). Without it, the rows are plain. */
  onViewPerson?: (userId: string) => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [askingHistory, setAskingHistory] = useState<Contact | null>(null);
  const [joining, setJoining] = useState<Contact | null>(null);
  const [sacando, setSacando] = useState<MiembroEnInfo | null>(null);
  const aplicar = (miembro: MiembroEnInfo, accion: AccionDeMiembro) => {
    if (accion === 'sacar') return setSacando(miembro);
    props.onCambiarRol(miembro.id, accion === 'hacer-admin' ? 'admin' : 'member');
  };
  return (
    <section data-testid="participantes" className="space-y-3">
      {props.puedeAgregar ? (
        <SettingsCard>
          <button type="button" data-testid="btn-agregar-participante" onClick={() => setAgregando(true)} className={`${SETTINGS_ROW} text-primary`}>
            <RowIcon Icon={UserPlus} />
            <RowText title="Agregar miembros" />
          </button>
        </SettingsCard>
      ) : null}
      {/* Pending 69 (design `r151-detalle-grupo`): «Agregar miembros» first, then how many they are. */}
      <div>
        <SectionLabel>{membersHeading(props.miembros.length)}</SectionLabel>
        <ListCard>
          {props.miembros.map((miembro) => (
            <div key={miembro.id} data-testid={`participante-${miembro.id}`} className="group flex min-h-[66px] items-center gap-2 px-4 hover:bg-background">
              <MemberTap onTap={props.onViewPerson && !miembro.esYo ? () => props.onViewPerson?.(miembro.id) : undefined} id={miembro.id} name={miembro.nombre}>
                <Avatar name={miembro.nombre} foto={miembro.foto} size={44} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${ROW_TITLE}`}>{miembro.nombre}</span>
                  {miembro.telefono && !miembro.esYo ? <span className={`block truncate ${ROW_LINE}`}>{miembro.telefono}</span> : null}
                </span>
              </MemberTap>
              {props.memberSpaces?.has(miembro.id) ? <span title="De otro espacio" className="max-w-[40%] shrink-0 truncate rounded-full bg-surface-variant px-2.5 py-0.5 text-[11px] font-extrabold text-on-surface-variant">{props.memberSpaces.get(miembro.id)}</span> : null}
              {miembro.rol === 'admin' ? <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary">Admin del grupo</span> : null}
              {miembro.acciones.length ? (
                <MenuRoot modal={false}>
                  <DropdownMenu.Trigger asChild>
                    <button type="button" data-testid={`menu-participante-${miembro.id}`} aria-label={`Opciones de ${miembro.nombre}`} className="-mr-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant opacity-60 hover:bg-surface focus:opacity-100 group-hover:opacity-100">
                      <ChevronDown size={18} />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end" sideOffset={4} onCloseAutoFocus={(evento) => evento.preventDefault()} className={`min-w-[220px] ${MENU_PANEL}`}>
                      {miembro.acciones.map((accion) => (
                        <DropdownMenu.Item
                          key={accion}
                          data-testid={`accion-participante-${accion}`}
                          onSelect={() => aplicar(miembro, accion)}
                          className={`${MENU_ROW} ${accion === 'sacar' ? 'text-error' : ''}`}
                        >
                          {labelOf(props.appIds.has(miembro.id), accion)}
                        </DropdownMenu.Item>
                      ))}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </MenuRoot>
              ) : null}
            </div>
          ))}
        </ListCard>
      </div>
      {agregando ? (
        <AddParticipant
          jwt={props.jwt}
          workspaceId={props.workspaceId}
          sharedChatId={props.sharedChatId}
          yaEstan={new Set(props.miembros.map((uno) => uno.id))}
          onElegir={(contact) => {
            setAgregando(false);
            if (props.clientJoin) setJoining(contact);
            else if (props.hasHistory) setAskingHistory(contact);
            else props.onAgregar(contact.id);
          }}
          onCerrar={() => setAgregando(false)}
        />
      ) : null}
      {askingHistory ? (
        <HistoryChoiceDialog
          name={askingHistory.name ?? askingHistory.phone}
          onChoose={(history) => {
            setAskingHistory(null);
            props.onAgregar(askingHistory.id, history);
          }}
          onClose={() => setAskingHistory(null)}
        />
      ) : null}
      {joining && props.clientJoin ? (
        <JoinClientChannelDialog
          name={joining.name ?? joining.phone}
          askHistory={Boolean(props.hasHistory)}
          onConfirm={(history, access) => {
            setJoining(null);
            props.onAgregar(joining.id, history, access ?? undefined);
          }}
          onClose={() => setJoining(null)}
        />
      ) : null}
      {sacando ? (
        <Overlay
          title={props.appIds.has(sacando.id) ? `¿Quitar ${sacando.nombre} del canal?` : `¿Sacar a ${sacando.nombre} del grupo?`}
          onClose={() => setSacando(null)}
          footer={
            <div className="flex gap-2">
              <button type="button" onClick={() => setSacando(null)} className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-outline/25 text-sm font-semibold hover:bg-background">
                Cancelar
              </button>
              <button
                type="button"
                data-testid="btn-confirmar-sacar"
                onClick={() => {
                  props.onSacar(sacando.id);
                  setSacando(null);
                }}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-error text-sm font-semibold text-white"
              >
                {props.appIds.has(sacando.id) ? 'Quitar' : 'Sacar'}
              </button>
            </div>
          }
        >
          <p className="text-sm text-on-surface-variant">{props.appIds.has(sacando.id) ? 'Deja de publicar aquí y no vuelve sola. Para que vuelva, un admin elige este canal en «¿Dónde llega cada aviso?», en el detalle de la app.' : 'Deja de recibir los mensajes del grupo. En el chat queda la línea «sacaste a…».'}</p>
        </Overlay>
      ) : null}
    </section>
  );
}

const SHARED_CHANNEL_FULL = 'Ya están en el canal todas las personas de los espacios con acceso.';

/** Pick who to add: the contacts with Lilachat that are not in yet (inside a space, its members). */
function AddParticipant(props: { jwt: string; workspaceId?: string; sharedChatId?: string; yaEstan: ReadonlySet<string>; onElegir: (contact: Contact) => void; onCerrar: () => void }) {
  const groups = useAddCandidates(props.jwt, props.workspaceId, props.sharedChatId);
  const available = (groups ?? []).map((group) => ({ ...group, contacts: group.contacts.filter((one) => !props.yaEstan.has(one.id)) })).filter((group) => group.contacts.length);
  return (
    <Overlay title="Añadir participante" onClose={props.onCerrar}>
      <ContactPicker groups={available} selected={[]} onToggle={(contact) => props.onElegir(contact)} loading={groups === null} multiple={false} emptyText={props.sharedChatId ? SHARED_CHANNEL_FULL : undefined} />
    </Overlay>
  );
}

/** The photo and name of a member: a button to their card when there is one, the plain row when not. */
function MemberTap(props: { onTap?: () => void; id: string; name: string; children: ReactNode }) {
  if (!props.onTap) return <div className="flex min-w-0 flex-1 items-center gap-3 py-2">{props.children}</div>;
  return (
    <button type="button" data-testid={`ver-participante-${props.id}`} aria-label={`Ver a ${props.name}`} onClick={props.onTap} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 text-left">
      {props.children}
    </button>
  );
}
