import { useCallback, useEffect, useState } from 'react';
import { EyeOff, UsersRound } from 'lucide-react';
import { memberCountLabel, workspacesOf, type ClientWorkspace } from '@lilachat/shared';
import { RowIcon, RowText, SETTINGS_ROW, SettingsCard, SettingsRow } from '../ui/SettingsRow';
import { incognitoSpaces } from './spacesApi';

type Listing = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; spaces: ClientWorkspace[] };

/** The list opens at the bottom of the settings panel, below the fold: it scrolls into view once. */
const bringIntoView = (node: HTMLUListElement | null) => node?.scrollIntoView?.({ block: 'nearest' });

/** The spaces where he is hidden, read each time the row opens (the list is short and rarely read). */
function useIncognitoList(jwt: string, open: boolean): { listing: Listing; retry: () => void } {
  const [listing, setListing] = useState<Listing>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setListing({ state: 'loading' });
    void incognitoSpaces(jwt).then((response) => {
      if (!alive) return;
      const spaces = response.ok ? workspacesOf(response.data) : null;
      setListing(spaces ? { state: 'ready', spaces } : { state: 'failed' });
    });
    return () => {
      alive = false;
    };
  }, [jwt, open, attempt]);
  return { listing, retry: useCallback(() => setAttempt((count) => count + 1), []) };
}

function IncognitoList(props: { listing: Listing; onRetry: () => void; onEnter: (spaceId: string) => void }) {
  const { listing } = props;
  if (listing.state === 'loading') return <div data-testid="incognitos-cargando" className="mx-3 mb-2 h-11 animate-pulse rounded-lg bg-background" />;
  if (listing.state === 'failed') {
    return (
      <div role="alert" className="mx-3 mb-2 flex items-center gap-2 text-xs text-error">
        <span className="min-w-0 flex-1">No se pudo cargar la lista.</span>
        <button type="button" data-testid="incognitos-reintentar" onClick={props.onRetry} className="rounded-full border border-error/30 px-3 py-1 font-semibold">Reintentar</button>
      </div>
    );
  }
  if (listing.spaces.length === 0) return <p data-testid="incognitos-vacio" className="mx-3 mb-2 text-xs text-on-surface-variant">No estás oculto en ningún espacio.</p>;
  return (
    <ul ref={bringIntoView} data-testid="lista-incognitos" className="mb-1 ml-5 border-l border-outline/15 pl-3 pr-3">
      {listing.spaces.map((space) => (
        <li key={space.id} className="flex min-h-[44px] items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{space.name}</p>
            <p className="text-[11px] text-on-surface-variant">{memberCountLabel(space.members)} · solo lees</p>
          </div>
          <button type="button" data-testid={`entrar-incognito-${space.id}`} onClick={() => props.onEnter(space.id)} className="rounded-full border border-outline/20 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-background">Entrar</button>
        </li>
      ))}
    </ul>
  );
}

/**
 * «Solo tú», at the foot of the help page of the settings (José 13/11; its place, 16/12): the users panel, and «Ver incógnitos», the spaces where he is
 * hidden. The space switcher does not list those: he enters them from here, and only reads there.
 */
export function SuperadminSettings(props: { jwt: string; onEnter: (spaceId: string) => void }) {
  const [open, setOpen] = useState(false);
  const { listing, retry } = useIncognitoList(props.jwt, open);
  return (
    <section data-testid="ajustes-superadmin">
      <h3 className="px-2.5 pb-2 pt-1 text-[13px] font-bold text-on-surface-variant">Solo tú</h3>
      <SettingsCard>
        <a href="/admin" data-testid="btn-usuarios-lilachat" className={SETTINGS_ROW}>
          <RowIcon Icon={UsersRound} />
          <RowText title="Usuarios de Obrix" />
        </a>
        <div>
          <SettingsRow testId="btn-incognitos" Icon={EyeOff} title="Ver incógnitos" expanded={open} onClick={() => setOpen((was) => !was)} />
          {open ? <IncognitoList listing={listing} onRetry={retry} onEnter={props.onEnter} /> : null}
        </div>
      </SettingsCard>
    </section>
  );
}
