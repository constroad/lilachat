import { useSyncExternalStore } from 'react';
import { getAgendaNames, subscribeAgendaNames } from '../contacts/phoneAgenda';

/** The names I saved in my phone, by number, as far as the web knows them. */
export const usePhoneNames = (): ReadonlyMap<string, string> => useSyncExternalStore(subscribeAgendaNames, getAgendaNames, getAgendaNames);
