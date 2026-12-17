import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Bell, ChevronRight, CircleHelp, Images, Lock, LogOut, MessagesSquare, Palette, Star, Type, X } from 'lucide-react';
import { CHAT_FONT, formatPhoneDisplay } from '@lilachat/shared';
import { DeleteAccountChoice } from '../account/DeleteAccountChoice';
import { ChatBackgroundChoice } from '../chat/background/ChatBackgroundChoice';
import { PresenceChoice } from '../presence/PresenceChoice';
import { BlockedContactsChoice } from '../privacy/BlockedContactsChoice';
import { NoticePreviewChoice } from '../privacy/NoticePreviewChoice';
import { ReadReceiptsChoice } from '../privacy/ReadReceiptsChoice';
import { ScreenLockChoice } from '../privacy/ScreenLockChoice';
import { pushState } from '../push';
import { InstallRow } from '../pwa/IphoneInstallGuide';
import { SuperadminSettings } from '../spaces/SuperadminSettings';
import { StorageChoice } from '../storage/StorageChoice';
import { Avatar } from '../ui/Avatar';
import { readChatFont } from '../ui/chatFont';
import { ChatFontChoice } from '../ui/ChatFontChoice';
import { GroupsAsListChoice } from '../ui/GroupsAsListChoice';
import { Logo } from '../ui/Logo';
import { SettingsCard, SettingsRow } from '../ui/SettingsRow';
import { readThemeChoice } from '../ui/tema';
import { useDismiss } from '../ui/useDismiss';
import { isStandalone } from '../pwa/iosInstall';
import { WEB_BUILD, webVersionLabel, webVersionShort } from '../ui/webVersion';
import { AppearanceChoice, themeChoiceLabel } from './AppearanceChoice';
import { PushChoice } from './PushChoice';
import { SpaceCard, SpacePageRows, type SettingsSpace } from './SpaceCard';

type PageKey = 'profile' | 'space' | 'notices' | 'appearance' | 'font' | 'privacy' | 'chats' | 'help';
const TITLES: Record<PageKey, string> = { profile: 'Perfil', space: 'Espacio', notices: 'Notificaciones', appearance: 'Apariencia', font: 'Tamaño de letra', privacy: 'Privacidad y seguridad', chats: 'Chats', help: 'Ayuda y versión' };
/** The rows need this much, even over a list dragged thinner. */
const MIN_WIDTH = 340;
/** What opens and closes it, or the bar that leaves it by itself: a click there is not a click outside. */
const TOGGLES = '[data-testid="btn-ajustes"], [data-testid="riel-perfil"], [data-testid="btn-perfil"]';

export type SettingsPanelProps = {
  jwt: string;
  userId: string;
  me: { name?: string | null; phone: string };
  /** The whole window with the bar of tabs over it; at the desk, the place of the list. */
  phone: boolean;
  width: number;
  space: SettingsSpace | null;
  superadmin: boolean;
  onNotice: (text: string) => void;
  onSignOut: () => void;
  onClose: () => void;
  onEnterIncognito: (spaceId: string) => void;
  /** Only where this window has them outside the list's menu (the desk's rail left them here, One UI batch 3). */
  onMedia?: () => void;
  onStarred?: () => void;
};

/**
 * «Ajustes» on the web (José 16/12, option B of `out_o9/v7`, as the app): my
 * profile, the space with its shortcuts and short groups whose rows say what they
 * are set to. It takes the list's place instead of floating over a corner.
 */
export function SettingsPanel(props: SettingsPanelProps) {
  const [page, setPage] = useState<PageKey | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useDismiss(true, panel, props.onClose, { ignore: TOGGLES, onEscape: page ? () => setPage(null) : undefined });
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [page]);
  const place = props.phone ? 'inset-0 z-[9]' : 'inset-y-0 left-[72px] z-10 border-r border-outline/10';
  return (
    <div ref={panel} data-testid="panel-ajustes" style={props.phone ? undefined : { width: Math.max(props.width, MIN_WIDTH) }} className={`absolute flex flex-col bg-list ${place}`}>
      <header className="flex shrink-0 items-start gap-2 px-4 pb-3 pt-[calc(16px+env(safe-area-inset-top))]">
        {page ? (
          <button type="button" data-testid="ajustes-volver" aria-label="Volver" onClick={() => setPage(null)} className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface"><ArrowLeft size={22} /></button>
        ) : null}
        <div className="min-w-0 flex-1 self-center">
          {page ? <h2 className="truncate text-xl font-bold">{page === 'space' && props.space ? props.space.space.name : TITLES[page]}</h2> : (
            <>
              <h2 className={`font-extrabold tracking-tight ${props.phone ? 'text-[30px] leading-9' : 'text-[26px] leading-8'}`}>Ajustes</h2>
              <p className="mt-1 text-sm text-on-surface-variant">Cuenta, avisos y apariencia</p>
            </>
          )}
        </div>
        <button type="button" data-testid="cerrar-ajustes" aria-label="Cerrar ajustes" title="Cerrar" onClick={props.onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface"><X size={20} /></button>
      </header>
      <div ref={body} className={`flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 ${props.phone ? 'pb-[calc(96px+env(safe-area-inset-bottom))]' : 'pb-6'}`}>
        {page ? PAGES[page](props) : <SettingsHome {...props} onOpen={setPage} />}
      </div>
    </div>
  );
}

function SettingsHome(props: SettingsPanelProps & { onOpen: (page: PageKey) => void }) {
  const { onOpen } = props;
  return (
    <>
      <ProfileButton me={props.me} onClick={() => onOpen('profile')} />
      {/* In sight, not inside «Ayuda y versión»: José looked for it and did not find it (16/12). */}
      <SettingsCard><InstallRow jwt={props.jwt} onDone={props.onClose} /></SettingsCard>
      {props.space ? <SpaceCard {...props.space} onOpenPage={() => onOpen('space')} /> : null}
      <SettingsCard>
        <SettingsRow testId="ajustes-notificaciones" Icon={Bell} title="Notificaciones" value={pushState() === 'encendido' ? 'Activadas' : 'Apagadas'} onClick={() => onOpen('notices')} />
        <SettingsRow testId="ajustes-apariencia" Icon={Palette} title="Apariencia" value={themeChoiceLabel(readThemeChoice())} onClick={() => onOpen('appearance')} />
        <ChatBackgroundChoice jwt={props.jwt} />
        <SettingsRow testId="ajustes-letra" Icon={Type} title="Tamaño de letra" value={CHAT_FONT[readChatFont()].label} onClick={() => onOpen('font')} />
      </SettingsCard>
      <SettingsCard>
        <SettingsRow testId="ajustes-privacidad" Icon={Lock} title="Privacidad y seguridad" onClick={() => onOpen('privacy')} />
        <StorageChoice userId={props.userId} />
      </SettingsCard>
      <SettingsCard>
        <SettingsRow testId="ajustes-chats" Icon={MessagesSquare} title="Chats" onClick={() => onOpen('chats')} />
        {props.onStarred ? <SettingsRow testId="ajustes-destacados" Icon={Star} title="Mensajes destacados" onClick={props.onStarred} /> : null}
        <SettingsRow testId="ajustes-ayuda" Icon={CircleHelp} title="Ayuda y versión" value={webVersionShort(WEB_BUILD, isStandalone())} onClick={() => onOpen('help')} />
      </SettingsCard>
      <SettingsCard>
        <SettingsRow testId="btn-salir" Icon={LogOut} title="Cerrar sesión" danger onClick={props.onSignOut} />
        <DeleteAccountChoice jwt={props.jwt} onSignOut={props.onSignOut} />
      </SettingsCard>
      <div className="flex shrink-0 flex-col items-center gap-1.5 py-2.5"><Logo size={36} /><b>Obrix</b><span data-testid="ajustes-cual-es" className="text-[13px] text-on-surface-variant">{webVersionShort(WEB_BUILD, isStandalone())}</span></div>
    </>
  );
}

function ProfileButton({ me, onClick }: { me: SettingsPanelProps['me']; onClick: () => void }) {
  return (
    <button type="button" data-testid="ajustes-perfil" onClick={onClick} className="flex min-h-[86px] shrink-0 items-center gap-3 rounded-[26px] bg-surface px-4 py-2.5 text-left hover:bg-surface-variant">
      <ProfileFace me={me} />
      <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
    </button>
  );
}

function ProfileFace({ me }: { me: SettingsPanelProps['me'] }) {
  return (
    <>
      <Avatar name={me.name ?? me.phone} size={60} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-bold">{me.name || formatPhoneDisplay(me.phone)}</span>
        <span className="block truncate text-sm text-on-surface-variant">{formatPhoneDisplay(me.phone)}</span>
      </span>
    </>
  );
}

const PAGES: Record<PageKey, (props: SettingsPanelProps) => ReactNode> = {
  profile: ({ me, jwt }) => (
    <>
      <div className="flex min-h-[86px] shrink-0 items-center gap-3 rounded-[26px] bg-surface px-4 py-2.5"><ProfileFace me={me} /></div>
      <SettingsCard><PresenceChoice jwt={jwt} /></SettingsCard>
    </>
  ),
  space: ({ space, onMedia }) => (space ? <SpacePageRows {...space} onMedia={onMedia} /> : null),
  notices: ({ jwt, onNotice }) => <SettingsCard><PushChoice jwt={jwt} onNotice={onNotice} /><NoticePreviewChoice jwt={jwt} onNotice={onNotice} /></SettingsCard>,
  appearance: () => <AppearanceChoice />,
  font: () => <ChatFontChoice />,
  privacy: ({ jwt, userId, onNotice }) => <SettingsCard><ScreenLockChoice userId={userId} /><ReadReceiptsChoice jwt={jwt} onNotice={onNotice} /><BlockedContactsChoice jwt={jwt} onNotice={onNotice} /></SettingsCard>,
  chats: ({ space, onMedia }) => (
    <SettingsCard>
      <GroupsAsListChoice />
      {/* In a space, «Medios» is on the space's page: these would be the same. */}
      {!space && onMedia ? <SettingsRow testId="ajustes-medios" Icon={Images} title="Medios" onClick={onMedia} /> : null}
    </SettingsCard>
  ),
  help: ({ jwt, superadmin, onEnterIncognito }) => (
    <>
      <SettingsCard>
        <p data-testid="version-web" className="flex min-h-[58px] flex-col justify-center px-4 py-2 text-sm text-on-surface-variant"><span className="font-semibold text-on-surface">{isStandalone() ? 'App web instalada (PWA)' : 'Web abierta en el navegador'}</span>{webVersionLabel(WEB_BUILD)}</p>
      </SettingsCard>
      {superadmin ? <SuperadminSettings jwt={jwt} onEnter={onEnterIncognito} /> : null}
    </>
  ),
};
