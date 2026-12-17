import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Bell, CircleHelp, HardDrive, Lock, LogOut, MessagesSquare, Palette, Star, Type } from 'lucide-react-native';
import { CHAT_FONT, type ClientWorkspace, type MediaLibraryItem } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { ListaDeDestacados } from '../chat/destacados/ListaDeDestacados';
import { MediaScreen } from '../media/MediaScreen';
import { SpaceCard, type SpaceSettingsLink } from '../spaces/SpaceCard';
import { AvisoDePantallaCompleta } from '../ui/AvisoDePantallaCompleta';
import { useChatFont } from '../ui/chatFont';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { Logo } from '../ui/Logo';
import { useTema } from '../ui/tema';
import type { ResultadoDelChequeo } from './actualizacion';
import { themeModeLabel } from './AparienciaAjuste';
import { ChatBackgroundSetting } from './chatBackground/ChatBackgroundSetting';
import { DeleteAccountSetting } from './DeleteAccountSetting';
import { DispositivosVinculadosAjuste } from './DispositivosVinculadosAjuste';
import { ProfileCard } from './ProfileCard';
import { RespaldoAjuste } from './RespaldoAjuste';
import { versionValue } from './rowValues';
import { SettingsPage, type SettingsPageKey } from './SettingsPage';
import { StorageScreen } from './storage/StorageScreen';
import { useStorageTotal } from './storage/useStorageTotal';
import type { EstadoActualizacion } from './useActualizador';
import { useNoticesAllowed } from './useNoticesAllowed';
import { versionActual } from './versionApi';
import { Alert } from '../ui/ask/alert';

export type SettingsScreenProps = {
  credential: Credential;
  visible: boolean;
  esOperador: boolean;
  segundoPlano: boolean;
  onSegundoPlano: (activo: boolean) => void;
  actualizaciones: {
    chequeo: ResultadoDelChequeo | null;
    estado: EstadoActualizacion;
    verificando: boolean;
    verificar: () => Promise<unknown>;
  };
  onInvitar: () => void;
  onRespaldoDelServidor: () => void;
  onLogout: () => void;
  /** Opens a starred message in its chat (20/10). */
  onAbrirDestacado: (chatId: string, seq: number) => void;
  /** «Medios» of the personal chats or of the space open (pending 38): its chat at that message. */
  media: { spaceId: string | null; spaceName?: string; onOpen: (item: MediaLibraryItem) => void };
  /** «Ver incógnitos»: open a space the switcher does not list (José 13/11). */
  onEnterIncognito: (spaceId: string) => void;
  /** The space open, with its page and its shortcuts. */
  space: { space: ClientWorkspace; apps: readonly string[]; open: (link: Exclude<SpaceSettingsLink, 'media'>) => void } | null;
};

/** With one tap it erased history and passphrase without asking (FL8). */
const askToSignOut = (onLogout: () => void) =>
  Alert.alert(
    'Cerrar sesión',
    'Se borran de este teléfono el historial y la clave del respaldo, y deja de recibir avisos. Tus chats vuelven al entrar; el historial, si tienes respaldo.',
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: onLogout },
    ]
  );

/**
 * «Ajustes» (José 16/12, option B of `out_o9/v7`): my profile, the space open with
 * its shortcuts, and short groups whose rows say what they are set to; what was a
 * section of the long screen is now a page of its own (`SettingsPage`). Signing out
 * and deleting the account stay last and in red: they are what cannot be undone.
 */
export function SettingsScreen(props: SettingsScreenProps) {
  const { credential, visible, space } = props;
  const { modo } = useTema();
  const font = useChatFont();
  const noticesAllowed = useNoticesAllowed(visible);
  const [page, setPage] = useState<SettingsPageKey | null>(null);
  const [showStarred, setShowStarred] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [showStorage, setShowStorage] = useState(false);
  const [storageVisits, setStorageVisits] = useState(0);
  const storageTotal = useStorageTotal(visible, storageVisits);
  // The page goes first: a link may end in a chat, and the page is drawn over the whole window.
  const openSpaceLink = (link: SpaceSettingsLink) => {
    setPage(null);
    if (link === 'media') setShowMedia(true);
    else space?.open(link);
  };
  const enterIncognito = (spaceId: string) => {
    setPage(null);
    props.onEnterIncognito(spaceId);
  };
  return (
    <>
      <MediaScreen visible={showMedia} jwt={credential.jwt} spaceId={props.media.spaceId} spaceName={props.media.spaceName} onOpen={(item) => { setShowMedia(false); setPage(null); props.media.onOpen(item); }} onClose={() => setShowMedia(false)} />
      <StorageScreen visible={showStorage} jwt={credential.jwt} onClose={() => { setShowStorage(false); setStorageVisits((count) => count + 1); }} />
      <ListaDeDestacados visible={showStarred} jwt={credential.jwt} yo={credential.userId} onIr={(starred) => props.onAbrirDestacado(starred.chatId, starred.seq)} onCerrar={() => setShowStarred(false)} />
      <SettingsPage {...props} onEnterIncognito={enterIncognito} noticesAllowed={noticesAllowed} page={page} onClose={() => setPage(null)} onSpaceLink={openSpaceLink} onMedia={() => setShowMedia(true)} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 12 }} testID="pantalla-ajustes">
        <Text className="px-1 pb-1 text-[14px] text-on-surface-variant">Cuenta, avisos y apariencia</Text>
        <ProfileCard credential={credential} onPress={() => setPage('profile')} />
        {space ? <SpaceCard space={space.space} onOpenPage={() => setPage('space')} onOpen={openSpaceLink} /> : null}
        {/* Only when Android denied it: a warning, not one more setting. */}
        <AvisoDePantallaCompleta visible={visible} />
        <GrupoDeAjustes>
          <FilaDeAjuste testID="ajustes-notificaciones" icono={Bell} titulo="Notificaciones" valor={noticesAllowed === null ? undefined : noticesAllowed ? 'Activadas' : 'Apagadas'} onPress={() => setPage('notices')} />
          <FilaDeAjuste testID="ajustes-apariencia" icono={Palette} titulo="Apariencia" valor={themeModeLabel(modo)} onPress={() => setPage('appearance')} />
          <ChatBackgroundSetting />
          <FilaDeAjuste testID="ajustes-letra" icono={Type} titulo="Tamaño de letra" valor={CHAT_FONT[font.choice].label} onPress={() => setPage('font')} />
        </GrupoDeAjustes>
        <GrupoDeAjustes>
          <FilaDeAjuste testID="ajustes-privacidad" icono={Lock} titulo="Privacidad y seguridad" onPress={() => setPage('privacy')} />
          <DispositivosVinculadosAjuste jwt={credential.jwt} visible={visible} />
          <FilaDeAjuste testID="btn-almacenamiento" icono={HardDrive} titulo="Almacenamiento" valor={storageTotal} onPress={() => setShowStorage(true)} />
          <RespaldoAjuste credential={credential} />
        </GrupoDeAjustes>
        <GrupoDeAjustes>
          <FilaDeAjuste testID="ajustes-chats" icono={MessagesSquare} titulo="Chats" onPress={() => setPage('chats')} />
          <FilaDeAjuste testID="btn-destacados" icono={Star} titulo="Mensajes destacados" onPress={() => setShowStarred(true)} />
          <FilaDeAjuste testID="ajustes-ayuda" icono={CircleHelp} titulo="Ayuda y versión" valor={versionValue(props.actualizaciones.chequeo, versionActual())} onPress={() => setPage('help')} />
        </GrupoDeAjustes>
        <GrupoDeAjustes>
          <FilaDeAjuste testID="btn-salir" icono={LogOut} tono="peligro" titulo="Cerrar sesión" onPress={() => askToSignOut(props.onLogout)} />
          {/* Google Play (José 19/11): closes at once, erased in 30 days; signing in again cancels it. */}
          <DeleteAccountSetting jwt={credential.jwt} onSignOut={props.onLogout} />
        </GrupoDeAjustes>
        <View className="items-center gap-1.5 py-2.5">
          <Logo tamano={36} />
          <Text className="text-[16px] font-bold text-on-surface">Obrix</Text>
          {/* The PWA looks the same and says «PWA» here (José 17/12). */}
          <Text testID="ajustes-cual-es" className="text-[13px] text-on-surface-variant">{`APK ${versionActual()}`}</Text>
        </View>
      </ScrollView>
    </>
  );
}
