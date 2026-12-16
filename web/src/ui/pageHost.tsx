import { createContext, type ReactNode } from 'react';

/**
 * Where the pages of the shell go (José 16/12, prototype `callsList` and
 * `directorio`): on a computer, in the list's column with the conversation
 * beside it; on a phone, the whole window with the floating bar still under
 * the ones that are its tabs. With neither (Dali's desk, a login), a dialog.
 */
export type PageHost = { column: HTMLElement | null; bar: ReactNode };
export const PageHostContext = createContext<PageHost>({ column: null, bar: null });
