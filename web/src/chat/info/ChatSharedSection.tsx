import { useEffect, useRef } from 'react';
import { ExternalLink, FileText, Play } from 'lucide-react';
import { sharedItemKey, type ChatSharedTab } from '@lilachat/shared';
import { SectionLabel } from '../../ui/ListCard';
import { SegmentedTabs } from '../../ui/SegmentedTabs';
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
    <section data-testid="compartido-del-chat">
      <SectionLabel>Compartido en el chat</SectionLabel>
      <div className="rounded-[26px] bg-surface p-3">
        <SegmentedTabs inCard segments={TABS.map((one) => ({ key: one.id, label: one.label, count: shared.counts[one.id], testId: `tab-${one.id}` }))} active={shared.tab} onChange={shared.setTab} />
        {shared.error ? <p className="mt-3 text-sm text-error">{shared.error}</p> : null}
        {shared.loading ? <div data-testid="compartido-cargando" className="mt-3 grid grid-cols-3 gap-1.5">{Array.from({ length: LOADING_TILES }, (_, index) => <span key={index} className="aspect-square rounded-[14px] bg-surface-variant" />)}</div> : null}
        {empty ? <p className="px-4 py-8 text-center text-sm text-on-surface-variant">{tab.empty}</p> : null}
        {shared.tab === 'media' && !shared.loading ? (
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {medias.map((tile) => (
              <button key={sharedItemKey(tile)} type="button" data-testid={tile.fileIndex === undefined ? `detalle-media-${tile.seq}` : `detalle-media-${tile.seq}-${tile.fileIndex}`} onClick={() => void open(tile, medias)} className="relative aspect-square overflow-hidden rounded-[14px] bg-black">
                {thumbOf(tile) ? <img src={thumbOf(tile)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                {tile.media?.mime?.startsWith('video/') ? <span className="absolute inset-0 grid place-items-center"><span className="grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white"><Play size={16} fill="currentColor" /></span></span> : null}
              </button>
            ))}
          </div>
        ) : null}
        {shared.tab === 'docs' && !shared.loading ? docs.map((tile) => (
          <button key={sharedItemKey(tile)} type="button" data-testid={`detalle-doc-${tile.seq}`} onClick={() => void open(tile, docs)} className="mt-1.5 flex min-h-[60px] w-full items-center gap-3 rounded-[18px] px-2 text-left hover:bg-background">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-avatar-5 text-on-avatar"><FileText size={20} /></span>
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{fileNameOf(tile)}</span>
          </button>
        )) : null}
        {shared.tab === 'links' && !shared.loading ? links.map((link, index) => (
          <a key={`${link.seq}-${index}`} href={link.url} target="_blank" rel="noopener noreferrer" data-testid={`detalle-link-${link.seq}-${index}`} className="mt-1.5 flex min-h-[60px] items-center gap-3 rounded-[18px] px-2 hover:bg-background">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-avatar-2 text-on-avatar"><ExternalLink size={18} /></span>
            <span className="min-w-0 flex-1 truncate text-sm text-primary">{link.url}</span>
          </a>
        )) : null}
        <div ref={sentinel} />
      </div>
      {viewer.viewer}
    </section>
  );
}
