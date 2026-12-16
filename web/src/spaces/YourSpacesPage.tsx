import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, CirclePlus, RectangleEllipsis } from 'lucide-react';
import { invitedByLine, membersLabel, owesItsName, accountOwesItsName, spacesToOpen, type ClientWorkspace, type MyProfile, type SpaceInvitation } from '@lilachat/shared';
import type { Credential } from '../api';
import { CreateUserPage } from '../profile/CreateUserPage';
import { TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow } from '../ui/form/FormCard';
import { ListCard, ListSkeleton } from '../ui/ListCard';
import { ObrixMark } from '../ui/ObrixMark';
import { CreateSpaceDialog } from './CreateSpaceDialog';
import { setCurrentSpaceId } from './currentSpace';
import { JoinSpaceDialog } from './JoinSpaceDialog';
import { SpaceLogo } from './SpaceLogo';
import { acceptSpaceInvitation, mySpaces, spaceInvitations } from './spacesApi';
import { getProfile } from '../profile/profileApi';
import { markWelcomeSeen } from './welcomeSeen';

type EnteredSpace = { name: string; logoUrl?: string };
type Lists = { spaces: ClientWorkspace[]; invitations: SpaceInvitation[] };
type Naming = { space: EnteredSpace; next: () => void };

const LOAD_ERROR = 'No se pudieron cargar tus espacios.';

/**
 * «Tus espacios» on the web (José 16/12, prototype `espacios`). A new account
 * writes its name BEFORE accepting, so the space hears «Ana se unió».
 */
export function YourSpacesPage(props: { credential: Credential; account: string; onEnter: (credential: Credential) => void }) {
  const { credential, onEnter } = props;
  const jwt = credential.jwt;
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<'join' | 'create' | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [naming, setNaming] = useState<Naming | null>(null);
  const ownName = useRef(credential.name);

  const load = useCallback(async () => {
    setError('');
    const [spaces, invitations] = await Promise.all([mySpaces(jwt), spaceInvitations(jwt)]);
    if (spaces.ok && invitations.ok) setLists({ spaces: spacesToOpen(spaces.data.workspaces), invitations: invitations.data.invitations });
    else setError(LOAD_ERROR);
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load]);

  const leave = useCallback((spaceId: string | null) => {
    markWelcomeSeen();
    setCurrentSpaceId(spaceId);
    onEnter({ ...credential, name: ownName.current });
  }, [credential, onEnter]);

  // The stored credential can be older than the account (Medaly 09/11): ask the account before asking the name.
  const afterName = async (space: EnteredSpace, next: () => void) => {
    if (!owesItsName(credential)) return next();
    const account = await getProfile(credential.jwt);
    if (account.ok && account.data.profile.name) ownName.current = account.data.profile.name;
    return accountOwesItsName(credential, account.ok ? account.data.profile : null) ? setNaming({ space, next }) : next();
  };

  const accept = async (invitation: SpaceInvitation) => {
    setAccepting(invitation.id);
    setError('');
    const response = await acceptSpaceInvitation(jwt, invitation.id);
    setAccepting(null);
    if (response.ok) return leave(response.data.workspaceId);
    setError(response.message);
    void load();
  };

  if (naming) {
    const finish = (profile: MyProfile) => {
      ownName.current = profile.name ?? undefined;
      setNaming(null);
      naming.next();
    };
    return <CreateUserPage jwt={jwt} email={props.account} space={naming.space} onDone={finish} />;
  }

  const settled = lists !== null || error !== '';
  return (
    <main className="grid min-h-full place-items-center px-4" data-testid="pantalla-tus-espacios">
      <div className="flex w-full max-w-md flex-col gap-3 py-8">
        <div className="px-2"><ObrixMark size={44} draw answer={{ busy: !settled || accepting !== null }} /></div>
        <div className="px-2 pb-2 pt-1">
          <h1 className="text-[30px] font-extrabold leading-[1.12] tracking-[-0.02em]">Tus espacios</h1>
          <p className="mt-2 break-words text-[15px] text-on-surface-variant">{props.account}</p>
        </div>
        {error ? <button type="button" data-testid="error-espacios" onClick={() => void load()} className="min-h-[44px] text-left"><FormError text={`${error}${error === LOAD_ERROR ? ' Reintentar' : ''}`} /></button> : null}
        {settled ? null : <ListSkeleton rows={2} testId="cargando-espacios" />}
        {lists ? <SpaceLists lists={lists} accepting={accepting} onOpen={(space) => void afterName(space, () => leave(space.id))} onJoin={(invitation) => void afterName(invitation.workspace, () => void accept(invitation))} /> : null}
        <FormCard>
          <FormRow testId="btn-unirme-codigo" Icon={RectangleEllipsis} title="Unirme con un código" chevron onClick={() => setSheet('join')} />
          <FormRow testId="btn-crear-espacio-ingreso" Icon={CirclePlus} title="Crear un espacio" chevron onClick={() => setSheet('create')} />
        </FormCard>
        <TextLink testId="btn-sin-espacio" className="mt-4" onClick={() => leave(null)}>Usar sin espacio de trabajo</TextLink>
      </div>
      {sheet === 'join' ? <JoinSpaceDialog jwt={jwt} onJoined={leave} onClose={() => setSheet(null)} /> : null}
      {sheet === 'create' ? <CreateSpaceDialog jwt={jwt} onCreated={(space) => void afterName(space, () => leave(space.id))} onJoinInstead={() => setSheet('join')} onClose={() => setSheet(null)} /> : null}
    </main>
  );
}

function SpaceLists(props: { lists: Lists; accepting: string | null; onOpen: (space: ClientWorkspace) => void; onJoin: (invitation: SpaceInvitation) => void }) {
  const { spaces, invitations } = props.lists;
  return (
    <>
      <ListCard>
        {spaces.map((space) => (
          <button key={space.id} type="button" data-testid={`abrir-espacio-${space.id}`} aria-label={`Abrir ${space.name}`} onClick={() => props.onOpen(space)} className={`${SPACE_ROW} hover:bg-background/60`}>
            <SpaceLine space={space} subtitle={membersLabel(space.members)} />
            <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
          </button>
        ))}
      </ListCard>
      {invitations.length ? (
        <>
          <FormLabel as="h2">Te invitaron</FormLabel>
          <ListCard>
            {invitations.map((invitation) => (
              <div key={invitation.id} className={SPACE_ROW}>
                <SpaceLine space={invitation.workspace} subtitle={invitedByLine(invitation)} />
                <button type="button" data-testid={`unirme-espacio-${invitation.id}`} disabled={props.accepting !== null} onClick={() => props.onJoin(invitation)} className="h-11 shrink-0 rounded-full bg-on-surface px-[18px] text-sm font-bold text-surface hover:opacity-90 disabled:opacity-50">{props.accepting === invitation.id ? 'Entrando…' : 'Unirme'}</button>
              </div>
            ))}
          </ListCard>
        </>
      ) : null}
    </>
  );
}

const SPACE_ROW = 'flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left';

function SpaceLine({ space, subtitle }: { space: EnteredSpace; subtitle: string }) {
  return (
    <>
      <SpaceLogo space={space} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-bold">{space.name}</span>
        <span className="block truncate text-sm text-on-surface-variant">{subtitle}</span>
      </span>
    </>
  );
}
