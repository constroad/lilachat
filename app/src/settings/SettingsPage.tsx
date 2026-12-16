import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { BellOff, BellRing, Images, UserPlus } from 'lucide-react-native';
import type { Credential } from '../auth/credentialStore';
import { DiagnosticoAjuste } from '../diagnostico/DiagnosticoAjuste';
import { SpacePageRows, type SpaceSettingsLink } from '../spaces/SpaceCard';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { Interruptor } from '../ui/Interruptor';
import { PantallaEnModal } from '../ui/PantallaEnModal';
import { AparienciaAjuste } from './AparienciaAjuste';
import { AppLockSetting } from './AppLockSetting';
import { AutoRespuestaAjuste } from './AutoRespuestaAjuste';
import { BlockedContactsSetting } from './BlockedContactsSetting';
import { BuscarActualizacionesAjuste } from './BuscarActualizacionesAjuste';
import { ChatFontSetting } from './ChatFontSetting';
import { GroupsAsListSetting } from './GroupsAsListSetting';
import { NoticePreviewSetting } from './NoticePreviewSetting';
import { OnlyYouSection } from './OnlyYouSection';
import type { SettingsScreenProps } from './SettingsScreen';
import { PerfilAjuste } from './PerfilAjuste';
import { PresenceSetting } from './presence/PresenceSetting';
import { ReadReceiptsSetting } from './ReadReceiptsSetting';

/** What opens from a row of «Ajustes» (José 16/12, option B: «Dónde queda cada cosa» of `out_o9/v7`). */
export type SettingsPageKey = 'profile' | 'space' | 'notices' | 'appearance' | 'font' | 'privacy' | 'chats' | 'help';

const TITLES: Record<SettingsPageKey, string> = {
  profile: 'Perfil',
  space: 'Espacio',
  notices: 'Notificaciones',
  appearance: 'Apariencia',
  font: 'Tamaño de letra',
  privacy: 'Privacidad y seguridad',
  chats: 'Chats',
  help: 'Ayuda y versión',
};

type PageProps = SettingsScreenProps & { noticesAllowed: boolean | null; onSpaceLink: (link: SpaceSettingsLink) => void; onMedia: () => void };

export function SettingsPage(props: PageProps & { page: SettingsPageKey | null; onClose: () => void }) {
  const { page } = props;
  const title = page === 'space' && props.space ? props.space.space.name : page ? TITLES[page] : '';
  return (
    <PantallaEnModal visible={page !== null} titulo={title} onCerrar={props.onClose} testIDCerrar="btn-cerrar-pagina-ajustes">
      <View testID={`ajustes-pagina-${page}`} className="gap-3">{page ? PAGES[page](props) : null}</View>
    </PantallaEnModal>
  );
}

const PAGES: Record<SettingsPageKey, (props: PageProps) => ReactNode> = {
  profile: ({ credential }) => <ProfilePage credential={credential} />,
  space: ({ space, onSpaceLink }) => (space ? <SpacePageRows space={space.space} apps={space.apps} onOpen={onSpaceLink} /> : null),
  notices: (props) => <NoticesPage {...props} />,
  appearance: () => <AparienciaAjuste />,
  font: () => <ChatFontSetting />,
  privacy: ({ credential }) => (
    <GrupoDeAjustes>
      <AppLockSetting />
      <ReadReceiptsSetting jwt={credential.jwt} />
      <BlockedContactsSetting jwt={credential.jwt} />
    </GrupoDeAjustes>
  ),
  chats: ({ credential, space, onMedia }) => (
    <GrupoDeAjustes>
      <GroupsAsListSetting />
      <AutoRespuestaAjuste jwt={credential.jwt} />
      {/* In a space, «Medios» is on the space's page: these would be the same. */}
      {space ? null : <FilaDeAjuste testID="btn-medios" icono={Images} titulo="Medios" detalle="Fotos, videos, documentos y enlaces de tus chats" onPress={onMedia} />}
    </GrupoDeAjustes>
  ),
  help: (props) => <HelpPage {...props} />,
};

function ProfilePage({ credential }: { credential: Credential }) {
  return (
    <>
      <PerfilAjuste credential={credential} />
      <GrupoDeAjustes>
        <PresenceSetting jwt={credential.jwt} name={credential.name ?? 'Tú'} />
      </GrupoDeAjustes>
    </>
  );
}

function NoticesPage(props: PageProps) {
  return (
    <GrupoDeAjustes>
      {props.noticesAllowed === false ? (
        <FilaDeAjuste testID="btn-activar-avisos" icono={BellOff} tono="alerta" titulo="Activar los avisos" detalle="Android los tiene apagados: no te enteras de los mensajes." onPress={() => void Linking.openSettings()} />
      ) : null}
      <NoticePreviewSetting jwt={props.credential.jwt} />
      {/* Android asks for its fixed notice in exchange for keeping the socket alive: whoever sees it every day decides, with the cost written (José, 27/08/2026). */}
      <FilaDeAjuste
        icono={BellRing}
        titulo="Conexión permanente"
        detalle={props.segundoPlano ? 'Android muestra un aviso fijo y gasta más batería' : 'No hace falta: los mensajes llegan por notificación'}
        derecha={<Interruptor testID="sw-segundo-plano" value={props.segundoPlano} onValueChange={props.onSegundoPlano} />}
      />
    </GrupoDeAjustes>
  );
}

function HelpPage(props: PageProps) {
  const { actualizaciones } = props;
  return (
    <>
      <GrupoDeAjustes>
        <BuscarActualizacionesAjuste chequeo={actualizaciones.chequeo} estado={actualizaciones.estado} verificando={actualizaciones.verificando} onVerificar={() => void actualizaciones.verificar()} />
        <DiagnosticoAjuste />
        <FilaDeAjuste testID="btn-invitar" icono={UserPlus} titulo="Invitar a alguien" detalle="Por WhatsApp, con el enlace para descargarla" onPress={props.onInvitar} />
      </GrupoDeAjustes>
      <OnlyYouSection jwt={props.credential.jwt} operator={props.esOperador} onServerBackup={props.onRespaldoDelServidor} onEnter={props.onEnterIncognito} />
    </>
  );
}
