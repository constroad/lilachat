import { memo, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { PdfTile } from '@lilachat/shared';
import { pdfPages } from '../../../modules/pdf-pages/src';
import { pdfTileRenderer } from './pdfTileRenderer';

/** Prototype `.pg`: `0 2px 12px rgba(0,0,0,.12)`. */
const PAGE_SHADOW = { elevation: 3, shadowColor: 'black', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 2 } } as const;

/**
 * One page of the PDF viewer (pending 7): a white sheet of the page's size
 * that asks the native renderer for its image only while the list keeps it
 * mounted (the visible pages and a few around them).
 */
export const PdfPageView = memo(function PdfPageView(props: { documentId: string; index: number; width: number; height: number; renderWidth: number; /** The sharp squares over it past the page's cap (José 29/12). */ tiles?: readonly PdfTile[]; tileWidth?: number | null }) {
  const { documentId, index, renderWidth } = props;
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!pdfPages) return;
    let alive = true;
    setFailed(false);
    pdfPages
      .renderPage(documentId, index, renderWidth)
      .then((page) => alive && setUri(page.uri))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [documentId, index, renderWidth, attempt]);

  return (
    // One UI (José 15/12, prototype `.pg`): a white sheet with a soft shadow over the chat's background.
    <View testID={`pdf-pagina-${index + 1}`} style={{ width: props.width, height: props.height, ...PAGE_SHADOW }} className="overflow-hidden rounded-md bg-white">
      {uri ? <Image source={{ uri }} recyclingKey={uri} contentFit="contain" transition={120} style={{ width: props.width, height: props.height }} /> : null}
      {uri && props.tileWidth ? props.tiles?.map((tile) => <PdfTileView key={tile.key} documentId={documentId} index={index} pageWidth={props.tileWidth!} tile={tile} />) : null}
      {!uri && !failed ? (
        <View className="absolute inset-0 items-center justify-center">
          <Text className="text-[13px] text-on-surface-variant">Página {index + 1}</Text>
        </View>
      ) : null}
      {failed ? (
        <Pressable onPress={() => setAttempt((count) => count + 1)} className="absolute inset-0 items-center justify-center px-6">
          <Text className="text-center text-[13px] text-on-surface-variant">No se pudo mostrar la página {index + 1}. Toca para reintentar.</Text>
        </Pressable>
      ) : null}
    </View>
  );
});

/** What a tile that could not be drawn leaves: the page under it, a little soft. Only a real failure is logged. */
function warnTileFailure(error: unknown): void {
  const code = (error as { code?: string } | null)?.code;
  if (code !== 'ERR_PDF_TILE_FORGOTTEN') console.warn('[pdf] tile not drawn:', code ?? 'unknown');
}

/**
 * One sharp square of the page at the zoom's own resolution (José 29/12: a plan at 1600 %). Drawn only while it is on
 * screen; leaving it, the worker skips it if it was still waiting. No memory cache: the pictures on screen are all
 * the memory the detail takes.
 */
const PdfTileView = memo(function PdfTileView(props: { documentId: string; index: number; pageWidth: number; tile: PdfTile }) {
  const { documentId, index, pageWidth, tile } = props;
  const [uri, setUri] = useState<string | null>(null);
  const { x, y, width, height } = tile.px;
  useEffect(() => {
    const tiles = pdfTileRenderer;
    if (!tiles) return undefined;
    let alive = true;
    const region = [x, y, width, height];
    tiles.renderTile(documentId, index, pageWidth, region)
      .then((drawn) => alive && setUri(drawn.uri))
      .catch(warnTileFailure);
    return () => {
      alive = false;
      tiles.forgetTile(documentId, index, pageWidth, region);
    };
  }, [documentId, index, pageWidth, x, y, width, height]);
  if (!uri) return null;
  return <Image testID={`pdf-detalle-${index + 1}`} source={{ uri }} cachePolicy="none" contentFit="fill" transition={100} style={{ position: 'absolute', left: tile.at.x, top: tile.at.y, width: tile.at.width, height: tile.at.height }} />;
});
