import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, CirclePlus, RectangleEllipsis } from 'lucide-react-native';
import { invitedByLine, membersLabel, owesItsName, accountOwesItsName, spacesToOpen, type ClientWorkspace, type MyProfile, type SpaceInvitation } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { CreateUserScreen } from '../onboarding/CreateUserScreen';
import { CardRows } from '../ui/CardRows';
import { TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow } from '../ui/form/FormCard';
import { FormPage, PageHeading } from '../ui/form/FormPage';
import { ObrixMark } from '../ui/ObrixMark';
import { useColores } from '../ui/tema';
import { CreateSpaceScreen } from './CreateSpaceScreen';
import { setCurrentSpaceId } from './currentSpace';
import { JoinSpaceScreen } from './JoinSpaceScreen';
import { SpaceLogo } from './SpaceSwitcherSheet';
import { acceptSpaceInvitation, mySpaces, spaceInvitations } from './spacesApi';
import { getProfile } from '../api/profileApi';
import { markWelcomeSeen } from './welcomeSeen';

type EnteredSpace = { name: string; logoUrl?: string };
type Lists = { spaces: ClientWorkspace[]; invitations: SpaceInvitation[] };
type Sheet = 'join' | 'create' | null;
type Naming = { space: EnteredSpace; next: () => void };

const MARK = 44;
const ROW_LOGO = 48;
const LOAD_ERROR = 'No se pudieron cargar tus espacios.';

/**
 * «Tus espacios» (José 16/12, prototype `espacios`): what comes after the
 * code, like Slack. The spaces to open, the invitations with «Unirme», and a
 * code or a new space. A new account writes its name BEFORE accepting, so the
 * space hears «Ana se unió» (`welcomeToGeneral` stays quiet without a name).
 */
export function YourSpacesScreen(props: { credential: Credential; account: string; onEnter: (credential: Credential) => void }) {
  const { credential, onEnter } = props;
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [naming, setNaming] = useState<Naming | null>(null);
  const ownName = useRef(credential.name);

  const load = useCallback(async () => {
    setError('');
    const [spaces, invitations] = await Promise.all([mySpaces(credential.jwt), spaceInvitations(credential.jwt)]);
    if (spaces.ok && invitations.ok) setLists({ spaces: spacesToOpen(spaces.data.workspaces), invitations: invitations.data.invitations });
    else setError(LOAD_ERROR);
  }, [credential.jwt]);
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
    const response = await acceptSpaceInvitation(credential.jwt, invitation.id);
    setAccepting(null);
    if (response.ok) return leave(response.data.workspaceId);
    setError(response.message ?? 'No se pudo aceptar la invitación.');
    void load();
  };

  if (naming) {
    const finish = (profile: MyProfile) => {
      ownName.current = profile.name;
      setNaming(null);
      naming.next();
    };
    return <CreateUserScreen credential={credential} email={props.account} space={naming.space} onDone={finish} />;
  }

  const settled = lists !== null || error !== '';
  return (
    <View testID="pantalla-tus-espacios" className="flex-1">
      <FormPage testID="tus-espacios">
        <View className="px-2 pt-4"><ObrixMark tamano={MARK} motion="draw" answer={{ busy: !settled || accepting !== null }} /></View>
        <PageHeading title="Tus espacios" subtitle={props.account} />
        {error ? <Pressable testID="error-espacios" accessibilityRole="button" onPress={() => void load()} className="min-h-[44px] justify-center"><FormError text={`${error}${error === LOAD_ERROR ? ' Toca para reintentar.' : ''}`} /></Pressable> : null}
        {settled ? null : <Loading />}
        {lists ? <SpaceLists lists={lists} accepting={accepting} onOpen={(space) => void afterName(space, () => leave(space.id))} onJoin={(invitation) => void afterName(invitation.workspace, () => void accept(invitation))} /> : null}
        <FormCard>
          <FormRow testID="btn-unirme-codigo" Icon={RectangleEllipsis} title="Unirme con un código" chevron onPress={() => setSheet('join')} />
          <FormRow testID="btn-crear-espacio-ingreso" Icon={CirclePlus} title="Crear un espacio" chevron onPress={() => setSheet('create')} />
        </FormCard>
        <View className="min-h-2 flex-1" />
        <TextLink testID="btn-sin-espacio" label="Usar sin espacio de trabajo" onPress={() => leave(null)} />
      </FormPage>
      <JoinSpaceScreen visible={sheet === 'join'} jwt={credential.jwt} onJoined={leave} onClose={() => setSheet(null)} />
      <CreateSpaceScreen visible={sheet === 'create'} jwt={credential.jwt} onCreated={(space) => void afterName(space, () => leave(space.id))} onJoinInstead={() => setSheet('join')} onClose={() => setSheet(null)} />
    </View>
  );
}

function SpaceLists(props: { lists: Lists; accepting: string | null; onOpen: (space: ClientWorkspace) => void; onJoin: (invitation: SpaceInvitation) => void }) {
  const { spaces, invitations } = props.lists;
  return (
    <>
      {spaces.length ? (
        <CardRows>
          {spaces.map((space) => <SpaceRow key={space.id} testID={`abrir-espacio-${space.id}`} space={space} subtitle={membersLabel(space.members)} onPress={() => props.onOpen(space)} />)}
        </CardRows>
      ) : null}
      {invitations.length ? (
        <>
          <FormLabel title="Te invitaron" />
          <CardRows>
            {invitations.map((invitation) => (
              <SpaceRow key={invitation.id} space={invitation.workspace} subtitle={invitedByLine(invitation)}>
                <JoinButton testID={`unirme-espacio-${invitation.id}`} joining={props.accepting === invitation.id} disabled={props.accepting !== null} onPress={() => props.onJoin(invitation)} />
              </SpaceRow>
            ))}
          </CardRows>
        </>
      ) : null}
    </>
  );
}

/** A space: the whole row opens it, or a button of its own answers an invitation. */
function SpaceRow(props: { testID?: string; space: EnteredSpace; subtitle: string; onPress?: () => void; children?: ReactNode }) {
  const colors = useColores();
  const { space } = props;
  return (
    <Pressable testID={props.testID} accessibilityRole={props.onPress ? 'button' : undefined} accessibilityLabel={props.onPress ? `Abrir ${space.name}` : undefined} disabled={!props.onPress} onPress={props.onPress} android_ripple={{ color: colors.outline }} className="min-h-[76px] flex-row items-center gap-3 px-4 py-2.5">
      <SpaceLogo space={space} size={ROW_LOGO} />
      <View className="min-w-0 flex-1">
        <Text className="text-[17px] font-bold text-on-surface" numberOfLines={1}>{space.name}</Text>
        <Text className="text-[14px] text-on-surface-variant" numberOfLines={1}>{props.subtitle}</Text>
      </View>
      {props.children ?? <ChevronRight size={20} color={colors['on-surface-variant']} />}
    </Pressable>
  );
}

function JoinButton(props: { testID: string; joining: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" disabled={props.disabled} onPress={props.onPress} className={`min-h-[44px] items-center justify-center rounded-full bg-on-surface px-[18px] ${props.disabled && !props.joining ? 'opacity-50' : ''}`}>
      <Text className="text-[14px] font-bold text-surface">{props.joining ? 'Entrando…' : 'Unirme'}</Text>
    </Pressable>
  );
}

/** The rows on their way; the mark over them is what moves. */
function Loading() {
  return (
    <View testID="cargando-espacios" accessibilityLabel="Cargando tus espacios">
      <CardRows>
        {[0, 1].map((row) => (
          <View key={row} className="min-h-[76px] flex-row items-center gap-3 px-4">
            <View className="rounded-2xl bg-surface-variant" style={{ width: ROW_LOGO, height: ROW_LOGO }} />
            <View className="h-4 w-1/2 rounded-full bg-surface-variant" />
          </View>
        ))}
      </CardRows>
    </View>
  );
}
