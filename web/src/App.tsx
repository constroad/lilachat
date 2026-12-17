import { useEffect } from 'react';
import { useBootTraceGiveUp } from './boot/useBootTrace';
import { profileGateScreen, type MyProfile } from '@lilachat/shared';
import { AdminUsersScreen } from './admin/AdminUsersScreen';
import { AccessScreens } from './auth/AccessScreens';
import { useEmailHint, useEmailLink } from './auth/emailLink';
import { CodigoParaLaApp } from './auth/CodigoParaLaApp';
import { InstallAppScreen } from './apps/InstallAppScreen';
import { CompleteProfileScreen } from './profile/CompleteProfileScreen';
import { CreateUserPage } from './profile/CreateUserPage';
import { useProfileGate } from './profile/useProfileGate';
import { registrarServiceWorker } from './pwa/serviceWorker';
import { NewVersionBand } from './ui/NewVersionBand';
import { markWorkerWaiting } from './ui/webUpdate';
import { Shell } from './Shell';
import { BootSplash } from './ui/BootSplash';
import { MiniVideoPlayer } from './media/MiniVideoPlayer';
import { useSesion } from './sesion/useSesion';
import { MuteDialogHost } from './chat/MuteDialog';
import { ScreenLockGate } from './privacy/ScreenLockGate';
import { DeleteAccountPage } from './account/DeleteAccountPage';
import { LegalPage, legalPageHere } from './legal/LegalPage';

/**
 * La puerta: sin sesión, el acceso; con sesión, el shell de dos paneles.
 *
 * El shell es OTRO componente a propósito: todos sus hooks viven del lado de
 * adentro de la puerta. Un hook después de un `return` condicional tiraba
 * «Rendered more hooks than during the previous render» y la pantalla quedaba
 * en blanco justo al terminar de entrar (§16).
 */
export function App() {
  useBootTraceGiveUp();
  const sesion = useSesion();
  const emailLink = useEmailLink();
  const emailHint = useEmailHint();
  // Name, birthday and a verified email are required (backlog 17): a session without them completes them first.
  const profileGate = useProfileGate({ jwt: sesion.credential?.jwt || null, userId: sesion.credential?.userId ?? null, sessionSettled: sesion.refrescoResuelto });
  // Desde la primera visita, también sin sesión (W4): así la app ya queda guardada.
  useEffect(() => {
    registrarServiceWorker(markWorkerWaiting);
  }, []);
  // El QR de vincular abierto con la cámara del teléfono (W5): no es una sesión, es una indicación.
  if (window.location.pathname.startsWith('/v/')) return <CodigoParaLaApp />;
  // «Borrar mi cuenta» for Google Play (José 19/11): it asks for the code, never this browser's session.
  if (window.location.pathname === '/borrar-cuenta') return <DeleteAccountPage />;
  // Google Play's public pages (spec PLAY-STORE): readable with or without a session.
  const legalPage = legalPageHere();
  if (legalPage) return <LegalPage page={legalPage} />;
  if (!sesion.credential) return <AccessScreens onReady={sesion.entrar} emailLink={emailLink} emailHint={emailHint} />;
  // Waiting for the profile answer: the mark drawing itself, rather than the chats for an instant and then the form.
  if (profileGate.checking) return <BootSplash />;
  if (profileGate.incomplete) {
    if (profileGateScreen(profileGate.incomplete) === 'create') {
      const { credential } = sesion;
      const named = (profile: MyProfile) => {
        sesion.entrar({ ...credential, name: profile.name ?? undefined });
        profileGate.done();
      };
      return <CreateUserPage jwt={credential.jwt} email={profileGate.incomplete.email} onDone={named} />;
    }
    return <CompleteProfileScreen jwt={sesion.credential.jwt} profile={profileGate.incomplete} onDone={profileGate.done} />;
  }
  // Installing an app (agentes' Lila) in a space: after signing in it comes back to this same address.
  if (window.location.pathname === '/instalar-app') {
    return sesion.credential.jwt ? <InstallAppScreen jwt={sesion.credential.jwt} search={window.location.search} onRedirect={(url) => window.location.assign(url)} /> : null;
  }
  // The superadmin's users panel; the server decides who sees it (`adminRoutes.ts`).
  if (window.location.pathname === '/admin') return sesion.credential.jwt ? <AdminUsersScreen jwt={sesion.credential.jwt} /> : null;
  return (
    <>
      <Shell
        credential={sesion.credential}
        refrescoResuelto={sesion.refrescoResuelto}
        logout={sesion.logout}
        manejar401={sesion.manejar401}
      />
      {/* Outside the Shell: a video in the mini player outlives the chat it came from (pending 14). */}
      <MiniVideoPlayer />
      {/* José 17/12: over any screen, in Personal and in every space, instead of on top of two lists. */}
      <NewVersionBand />
      {/* R31/10: every «Silenciar» asks how long here, once for the whole web. */}
      <MuteDialogHost />
      {/* R31/10: the screen lock covers everything, like WhatsApp Web's. */}
      <ScreenLockGate userId={sesion.credential.userId} onForgot={sesion.logout} />
    </>
  );
}
