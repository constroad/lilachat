import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppBoundary } from './ui/ErrorBoundary';
import './index.css';
import { noteBootMark } from './ui/bootMarkAge';
import { prepararSonidos } from './sonidos/sonidoDeMensaje';
import { applyTheme, followSystemTheme, readThemeChoice } from './ui/tema';
import { applyChatFont, readChatFont } from './ui/chatFont';
import { catchJoinLink } from './spaces/pendingJoin';
import { catchAppReturn } from './spaces/apps/pendingAppReturn';
import { catchAgendaLink } from './agenda/agendaLink';
import { catchRequestsLink } from './spaces/pendingRequests';
import { catchCallLink } from './calls/pendingCallLink';
import { catchInstallPrompt } from './pwa/installPrompt';
import { followTouchHold } from './pwa/touchHold';
import { followVisualViewport } from './pwa/visualViewport';

// El navegador deja sonar recién después del primer gesto (20/10).
prepararSonidos();

// The theme: already applied before paint by `tema-inicial.js`; from here it follows the system when it switches.
applyTheme(readThemeChoice());
followSystemTheme();
// The chat's font size this browser chose (backlog 1).
applyChatFont(readChatFont());
// A space's join link (pending 47): its code waits through the sign-in.
catchJoinLink();
catchCallLink();
// Back from agentes after installing an app: that space opens on the app.
catchAppReturn();
// The notice of someone asking to come into a space (José 16/12).
catchRequestsLink();
catchAgendaLink();

// The browser offers to install once per load, often before anyone signs in.
catchInstallPrompt();

// On a phone: the keyboard and holding a row (José 05/11, the iPhones of the site).
followVisualViewport();
followTouchHold();

noteBootMark();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppBoundary>
      <App />
    </AppBoundary>
  </StrictMode>
);
