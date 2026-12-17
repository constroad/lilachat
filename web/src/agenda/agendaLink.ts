/**
 * `/agenda`: where the notice of a reminder with no chat leads on the web, as the
 * phone's opens its Agenda (16/12). It waits here through the sign-in.
 */
const AGENDA_PATH = /^\/agenda\/?$/;
let asked = false;

export function catchAgendaLink(location: Pick<Location, 'pathname'> = window.location, history: Pick<History, 'replaceState'> = window.history): void {
  if (!AGENDA_PATH.test(location.pathname)) return;
  asked = true;
  history.replaceState(null, '', '/');
}

export const agendaAsked = (): boolean => asked;

export function agendaOpened(): void {
  asked = false;
}
