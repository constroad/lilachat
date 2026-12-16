import { useMemo, useState } from 'react';
import { MessageCircle, Phone, Search, UserPlus, Users } from 'lucide-react';
import { directoryAreas, directorySections, filterMembers, membersLabel, peopleInSpace, type ClientWorkspace, type ClientWorkspaceMember } from '@lilachat/shared';
import { EmptyLine, LIST_ROW, ListCard, ListSkeleton, ROW_BUTTON, ROW_LINE, ROW_TITLE, RowTile, SectionLabel } from '../ui/ListCard';
import { Overlay, PageTitle } from '../ui/Overlay';
import { MemberAvatar, memberName, OnlinePill } from './memberWeb';
import { fetchMembers, membersCache, useCached } from './spaceCache';

/**
 * «Directorio» of a space (design `e1-08-directorio`): its active people,
 * searched by name, title, area or phone, by area, each with a button to
 * write to them in the space. As a picker («Nuevo mensaje directo») a click
 * writes at once.
 */
type DirectoryProps = { space: ClientWorkspace; jwt: string; myUserId: string; online: ReadonlySet<string>; picking?: boolean; onOpenMember: (member: ClientWorkspaceMember) => void; onMessage: (member: ClientWorkspaceMember) => void; /** Calls them in this space's 1:1; not offered while picking who to write to. */ onCall?: (member: ClientWorkspaceMember) => void; onInvite?: () => void; onClose: () => void };
export function DirectoryDialog(props: DirectoryProps) {
  // What this space's directory already showed paints at once and refreshes behind (22/10).
  const directory = useCached(membersCache, `${props.space.id}:members`, fetchMembers(props.jwt, props.space.id));
  const members = directory.value ?? null;
  const error = members ? '' : (directory.error ?? '');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<string | null>(null);
  const people = useMemo(() => (members ?? []).filter((member) => !props.picking || member.userId !== props.myUserId), [members, props.picking, props.myUserId]);
  const chips = useMemo(() => directoryAreas(people), [people]);
  const shown = filterMembers(people, { query, area });

  const title = props.picking ? 'Nuevo mensaje directo' : `Directorio de ${props.space.name}`;
  const header = (
    <PageTitle
      title={props.picking ? 'Nuevo mensaje directo' : 'Directorio'}
      line={peopleInSpace(props.space.members, props.space.name)}
      action={props.onInvite ? <button type="button" data-testid="directorio-invitar" aria-label="Invitar" title="Invitar" onClick={props.onInvite} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface"><UserPlus size={22} /></button> : null}
    />
  );

  return (
    <Overlay look="page" tab={!props.picking} title={title} header={header} onClose={props.onClose} wide>
      <div className="space-y-3">
        <label className="flex h-12 items-center gap-2.5 rounded-3xl bg-surface px-4 text-on-surface-variant">
          <Search size={20} className="shrink-0" />
          <input data-testid="buscar-directorio" value={query} autoFocus={props.picking} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre, cargo o área" className="min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none" />
        </label>
        {chips.length > 1 ? <AreaChips chips={chips} area={area} onPick={setArea} /> : null}
        {error ? <p role="alert" className="px-2.5 text-[13px] text-error">{error}</p> : null}
        {members === null ? (error ? null : <ListSkeleton />) : <Sections {...props} members={shown} filtered={Boolean(query || area)} />}
        {props.picking ? null : <SpaceFooter space={props.space} />}
      </div>
    </Overlay>
  );
}

/** A card of people per area (or per role, in a space without areas), or why there is nobody. */
function Sections(props: DirectoryProps & { members: readonly ClientWorkspaceMember[]; filtered: boolean }) {
  const { picking, onCall } = props;
  if (props.members.length === 0) return <EmptyLine>{props.filtered ? 'Nadie coincide con la búsqueda.' : 'Todavía no hay nadie más en el espacio.'}</EmptyLine>;
  return directorySections(props.members).map((section) => (
    <section key={section.key}>
      <SectionLabel>{section.title}</SectionLabel>
      <ListCard>
        {section.rows.map((member) => {
          const isMe = member.userId === props.myUserId;
          const reachable = Boolean(member.userId) && !isMe;
          const write = () => props.onMessage(member);
          return (
            <MemberRow
              key={member.id}
              member={member}
              isMe={isMe}
              isOnline={Boolean(member.userId && props.online.has(member.userId))}
              onOpen={picking && reachable ? write : () => props.onOpenMember(member)}
              onMessage={reachable ? write : undefined}
              onCall={reachable && onCall && !picking ? () => onCall(member) : undefined}
            />
          );
        })}
      </ListCard>
    </section>
  ));
}

type AreaChip = { area: string | null; label: string; count: number };

function AreaChips(props: { chips: readonly AreaChip[]; area: string | null; onPick: (area: string | null) => void }) {
  return (
    <div className="-mx-3 flex gap-2 overflow-x-auto px-3 py-[5px] [scrollbar-width:none]">
      {props.chips.map((chip) => {
        const active = props.area === chip.area;
        return (
          <button key={chip.label} type="button" data-testid={`area-${chip.label}`} aria-pressed={active} onClick={() => props.onPick(chip.area)} className={`relative h-[34px] shrink-0 whitespace-nowrap rounded-[17px] border px-3 text-[13px] font-bold before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] ${active ? 'border-on-surface bg-on-surface text-background' : 'border-outline/20 hover:bg-surface'}`}>
            {chip.label} <span className={`text-xs font-extrabold ${active ? 'opacity-80' : 'text-primary'}`}>{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The space itself, with the code to join it. */
function SpaceFooter({ space }: { space: ClientWorkspace }) {
  return (
    <ListCard>
      <div className={LIST_ROW}>
        <RowTile tone="checklist" Icon={Users} />
        <span className="min-w-0 flex-1"><span className={`block truncate ${ROW_TITLE}`}>{`Espacio ${space.name}`}</span><span className={`block ${ROW_LINE}`}>{`${membersLabel(space.members)} activos`}</span></span>
        {space.joinCode ? <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-xs font-bold text-primary">{space.joinCode}</span> : null}
      </div>
    </ListCard>
  );
}

function MemberRow(props: { member: ClientWorkspaceMember; isMe: boolean; isOnline: boolean; onOpen: () => void; onMessage?: () => void; onCall?: () => void }) {
  const { member } = props;
  return (
    <div data-testid={`miembro-${member.phone}`} className={`flex items-center gap-1 hover:bg-background ${props.onMessage ? 'pr-2' : 'pr-4'}`}>
      <button type="button" onClick={props.onOpen} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
        <MemberAvatar member={member} size={48} online={props.isOnline} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5"><span className={`truncate ${ROW_TITLE}`}>{memberName(member)}{props.isMe ? ' (Tú)' : ''}</span>{props.isOnline ? <OnlinePill /> : null}</span>
          {member.title ? <span className={`block truncate ${ROW_LINE}`}>{member.title}</span> : null}
        </span>
      </button>
      {props.onMessage ? <button type="button" data-testid={`escribir-${member.phone}`} aria-label={`Escribir a ${memberName(member)}`} title="Escribir" onClick={props.onMessage} className={ROW_BUTTON}><MessageCircle size={22} /></button> : null}
      {props.onCall ? <button type="button" data-testid={`llamar-${member.phone}`} aria-label={`Llamar a ${memberName(member)}`} title="Llamar" onClick={props.onCall} className={ROW_BUTTON}><Phone size={22} /></button> : null}
    </div>
  );
}
