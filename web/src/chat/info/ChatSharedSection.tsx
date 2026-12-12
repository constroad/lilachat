import { useEffect, useRef } from 'react';
import { ExternalLink, FileText, Play } from 'lucide-react';
import { sharedItemKey, type ChatSharedTab } from '@lilachat/shared';
import type { BaseLocal } from '../../local/baseLocal';
import type { MensajeEnPantalla } from '../types';
import { usePortalFileViewer } from '../../spaces/clients/PortalFileViewer';
import { useChatShared, type SharedTile } from './useChatShared';

/** Placeholder tiles while the first page comes: the grid already in its place, never a jump. */
const LOADING_TILES = 9;
const TABS: readonly { id: ChatSharedTab; label: string; empty: string }[] = [
  { id: 'media', label: 'Media', empty: 'Todavía no compartieron fotos ni videos.' },
  { id: 'docs', label: 'Docs', empty: 'Todavía no compartieron documentos.' },
  { id: 'links', label: 'Links', empty: 'Todavía no compartieron enlaces.' },
];

const thumbOf = (tile: SharedTile): string | undefined => tile.media?.thumbUrl ?? (tile.media?.mime?.startsWith('image/') ? tile.media.url : undefined);
const fileNameOf = (tile: SharedTile): string => tile.media?.fileName ?? 'Documento';

/** Asks the next page when the end of the list comes into view. */
function useNearEnd(onReach: () => void, active: boolean) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !active) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && onReach(), { rootMargin: '600px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onReach, active]);
  return sentinel;
}

/**
 * «Compartido en el chat» (José 12/12): Media, Docs and Links of the WHOLE chat, from the server, as in
 * the APK — it used to show three thumbnails of what this browser had downloaded. A person's photo opens
 * in the chat viewer when this browser has it; an app album's file (Inframaq) and anything else, in the file viewer.
 */
export function ChatSharedSection(props: { jwt: string; base: BaseLocal | null; chatId: string; secret: boolean; onVerFoto: (mensaje: MensajeEnPantalla) => void }) {
  const shared = useChatShared({ jwt: props.jwt, chatId: props.chatId, secret: props.secret, base: props.base });
  const viewer = usePortalFileViewer();
  const sentinel = useNearEnd(shared.loadMore, shared.hasMore);
  const tilesAsFiles = (tiles: readonly SharedTile[]) => tiles.flatMap((tile) => (tile.media?.url ? [{ url: tile.media.url, name: tile.media.fileName ?? (tile.media.mime?.startsWith('video/') ? 'Video' : 'Foto'), ...(tile.media.mime ? { mime: tile.media.mime } : {}), ...(tile.media.thumbUrl ? { thumbUrl: tile.media.thumbUrl } : {}) }] : []));
  const open = async (tile: SharedTile, among: readonly SharedTile[]) => {
    const local = tile.fileIndex === undefined && props.base ? await props.base.mensajes.get([props.chatId, tile.seq]) : undefined;
    if (local?.media?.url) return props.onVerFoto(local);
    const files = tile.fileIndex === undefined ? tilesAsFiles(among) : shared.albumFiles;
    const file = files.find((one) => one.url === tile.media?.url);
    if (file) viewer.open(file, files);
  };
  const tab = TABS.find((one) => one.id === shared.tab)!;
  const { medias, docs, links } = shared.section;
  const empty = !shared.loading && (shared.tab === 'media' ? medias : shared.tab === 'docs' ? docs : links).length === 0;
  return (
    <section data-testid="compartido-del-chat" className="mt-2 bg-surface px-6 py-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface-variant">Compartido en el chat</p>
      <div role="tablist" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-background p-1">
        {TABS.map((one) => (
          <button key={one.id} type="button" role="tab" aria-selected={one.id === shared.tab} data-testid={`tab-${one.id}`} onClick={() => shared.setTab(one.id)} className={`min-h-[40px] rounded-lg text-sm ${one.id === shared.tab ? 'bg-surface font-semibold text-on-surface' : 'text-on-surface-variant hover:text-on-surface'}`}>
            {one.label} {shared.counts[one.id] ? <span className="tabular-nums text-on-surface-variant">{shared.counts[one.id]}</span> : null}
          </button>
        ))}
      </div>
      {shared.error ? <p className="mt-3 text-sm text-error">{shared.error}</p> : null}
      {shared.loading ? <div data-testid="compartido-cargando" className="mt-3 grid grid-cols-3 gap-1">{Array.from({ length: LOADING_TILES }, (_, index) => <span key={index} className="aspect-square rounded-md bg-surface-variant" />)}</div> : null}
      {empty ? <p className="mt-3 text-sm text-on-surface-variant">{tab.empty}</p> : null}
      {shared.tab === 'media' && !shared.loading ? (
        <div className="mt-3 grid grid-cols-3 gap-1">
          {medias.map((tile) => (
            <button key={sharedItemKey(tile)} type="button" data-testid={tile.fileIndex === undefined ? `detalle-media-${tile.seq}` : `detalle-media-${tile.seq}-${tile.fileIndex}`} onClick={() => void open(tile, medias)} className="relative aspect-square overflow-hidden rounded-md bg-black">
              {thumbOf(tile) ? <img src={thumbOf(tile)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
              {tile.media?.mime?.startsWith('video/') ? <span className="absolute inset-0 grid place-items-center"><span className="grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white"><Play size={16} fill="currentColor" /></span></span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {shared.tab === 'docs' && !shared.loading ? docs.map((tile) => (
        <button key={sharedItemKey(tile)} type="button" data-testid={`detalle-doc-${tile.seq}`} onClick={() => void open(tile, docs)} className="mt-2 flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-outline/10 p-3 text-left hover:bg-background">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><FileText size={20} /></span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{fileNameOf(tile)}</span>
        </button>
      )) : null}
      {shared.tab === 'links' && !shared.loading ? links.map((link, index) => (
        <a key={`${link.seq}-${index}`} href={link.url} target="_blank" rel="noopener noreferrer" data-testid={`detalle-link-${link.seq}-${index}`} className="mt-2 flex min-h-[56px] items-center gap-3 rounded-xl border border-outline/10 p-3 hover:bg-background">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><ExternalLink size={18} /></span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-primary">{link.url}</span>
        </a>
      )) : null}
      <div ref={sentinel} />
      {viewer.viewer}
    </section>
  );
}
