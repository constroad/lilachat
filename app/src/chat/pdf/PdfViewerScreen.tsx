import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, PixelRatio, Pressable, ScrollView, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Minus, Plus, Share2 } from 'lucide-react-native';
import { Modal } from '../../ui/Modal';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { abrirConOtraApp, shareFile } from '../guardarYCompartir';
import { downloadToPhone } from '../fileActions';
import { useViewerEntrance } from '../../ui/useViewerEntrance';
import { VIEWER_LIGHT_BUTTON_CLASS } from '../../ui/viewerStyle';
import { pdfViewerSubtitle, doubleTapZoomAllowed, listOffsetAfterZoom, nextZoom, pageAtOffset, pinchScaleBounds, sidewaysCenterAfterZoom, pageCounterLabel, pageDisplayHeight, pageDisplayWidth, pageOffsets, pageRenderWidth, PDF_DOUBLE_TAP_MAX_DISTANCE, PDF_PAGE_GAP, PDF_SIDE_MARGIN, PDF_ZOOM_STEPS, zoomAfterDoubleTap, zoomAfterPinch, zoomLabel } from './pdfLayout';
import { pdfFailureText, type ChatPdf } from './pdfSource';
import { PdfPageView } from './PdfPageView';
import { usePdfDocument } from './usePdfDocument';

/** Pages kept mounted around the visible ones: enough to scroll without blanks, few bitmaps alive. */
const WINDOW_SIZE = 5;
/** A pinch that does not land on another step eases back to the size it had, in ms. */
const PINCH_SETTLE_MS = 160;
/** The longest pause between the two taps of a double tap, in ms. */
const DOUBLE_TAP_DELAY_MS = 250;

/** Where the fingers were, from the top-left of the pages' area. */
type ZoomAnchor = { x: number; y: number };

/**
 * The PDF viewer inside the chat (pending 7, design `visor-archivos`): the
 * pages one under the other, zoom by steps (buttons, a two-finger pinch,
 * José 17/11, or a double tap, José 18/11), the «3 / 14» pill to move by page,
 * and the chat's other PDFs at the foot. «Abrir con otra app» stays as the
 * way out (a PDF with a password, or a reader that does more).
 */
export function PdfViewerScreen(props: { pdf: ChatPdf | null; others: readonly ChatPdf[]; onPick: (seq: number) => void; onClose: () => void }) {
  const { pdf } = props;
  const colors = useColores();
  const margins = useMargenes();
  const screen = useWindowDimensions();
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState<number>(PDF_ZOOM_STEPS[0]);
  const [page, setPage] = useState(0);
  const [listHeight, setListHeight] = useState(screen.height);
  const [openError, setOpenError] = useState('');
  const list = useRef<FlatList<number>>(null);
  const sideways = useRef<ScrollView>(null);
  const sidewaysX = useRef(0);
  const pendingSidewaysX = useRef<number | null>(null);
  const listY = useRef(0);
  /** When either scroll last moved (ms): a double tap during a scroll or a fling is not a zoom (José 30/11). */
  const lastScrollAt = useRef<number | null>(null);
  const document = usePdfDocument(pdf, attempt);
  const pages = document.status === 'ready' ? document.pages : [];
  const width = pageDisplayWidth(screen.width, zoom);
  const renderWidth = pageRenderWidth(width, PixelRatio.get());
  const offsets = useMemo(() => pageOffsets(pages, width), [pages, width]);
  const indexes = useMemo(() => pages.map((_, index) => index), [pages]);
  const subtitle = pdfViewerSubtitle(document.status === 'ready' ? { status: 'ready', pages: pages.length } : document, pdf?.kind);
  const entrance = useViewerEntrance(Boolean(pdf));
  const atMinZoom = zoom === PDF_ZOOM_STEPS[0];
  const atMaxZoom = zoom === PDF_ZOOM_STEPS[PDF_ZOOM_STEPS.length - 1];

  const pinch = usePdfPinch({ zoom, width: screen.width, height: listHeight, onPinchEnd: (scale, anchor) => applyZoom(zoomAfterPinch(zoom, scale), anchor), onDoubleTap: (anchor) => {
    if (doubleTapZoomAllowed(lastScrollAt.current, Date.now())) applyZoom(zoomAfterDoubleTap(zoom), anchor);
  } });

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    listY.current = event.nativeEvent.contentOffset.y;
    lastScrollAt.current = Date.now();
    const current = pageAtOffset(offsets, event.nativeEvent.contentOffset.y, listHeight);
    if (current !== page) setPage(current);
  };
  const goTo = (index: number) => {
    const target = Math.max(0, Math.min(pages.length - 1, index));
    list.current?.scrollToOffset({ offset: (offsets[target] ?? 0) - PDF_PAGE_GAP, animated: true });
    setPage(target);
  };
  /**
   * The buttons keep the current page at the top and the middle of the screen
   * on the same spot; a pinch keeps the spot under the fingers (`anchor`).
   * At 100 % there is no sideways room left.
   */
  const applyZoom = (target: number, anchor?: ZoomAnchor) => {
    if (target === zoom) {
      pinch.settle();
      return;
    }
    const ratio = target / zoom;
    const after = pageOffsets(pages, pageDisplayWidth(screen.width, target));
    const x = target === PDF_ZOOM_STEPS[0] ? 0 : sidewaysCenterAfterZoom(sidewaysX.current, screen.width, ratio, anchor?.x);
    const y = anchor ? listOffsetAfterZoom({ before: offsets, after, scrollY: listY.current, anchorY: anchor.y, ratio }) : (after[page] ?? 0) - PDF_PAGE_GAP;
    setZoom(target);
    sidewaysX.current = x;
    // Zooming in, the wider content is not laid out yet in the next frame and Android clamps the scroll to 0
    // (seen on the emulator 17/11: a pinch to 300 % showed the left edge). It is applied again once the size changes.
    pendingSidewaysX.current = x;
    listY.current = y;
    requestAnimationFrame(() => {
      list.current?.scrollToOffset({ offset: y, animated: false });
      sideways.current?.scrollTo({ x, animated: false });
      pinch.reset();
    });
  };
  const changeZoom = (direction: 1 | -1) => applyZoom(nextZoom(zoom, direction));
  const openOutside = async () => {
    if (!pdf || pdf.awaited) return;
    setOpenError('');
    // A Word goes out as itself (José 25/12): the PDF is only how Obrix shows it.
    const file = pdf.original ?? pdf;
    const opened = await abrirConOtraApp({ url: file.url, cuando: new Date(pdf.at), mime: file.mime, seq: pdf.seq, nombre: file.name });
    if (!opened.ok) setOpenError(opened.motivo);
  };
  // José 25/12: «Descargar» in Obrix's own viewer: the Word or Excel as itself (or the PDF) into the phone's Downloads.
  const download = () => {
    if (!pdf || pdf.awaited) return;
    setOpenError('');
    const file = pdf.original ?? pdf;
    void downloadToPhone({ url: file.url, cuando: new Date(pdf.at), mime: file.mime, seq: pdf.seq, nombre: file.name }, setOpenError);
  };
  const share = async () => {
    if (!pdf?.original) return;
    setOpenError('');
    const shared = await shareFile({ url: pdf.original.url, cuando: new Date(pdf.at), mime: pdf.original.mime, seq: pdf.seq, nombre: pdf.original.name });
    if (!shared.ok) setOpenError(shared.motivo);
  };
  const close = () => {
    setZoom(PDF_ZOOM_STEPS[0]);
    setPage(0);
    setOpenError('');
    props.onClose();
  };
  // Each row carries the gap above its page: row i starts where page i starts minus that gap.
  const getItemLayout = useCallback((_: ArrayLike<number> | null | undefined, index: number) => ({ length: pageDisplayHeight(pages[index] ?? { width: 1, height: 1 }, width) + PDF_PAGE_GAP, offset: (offsets[index] ?? PDF_PAGE_GAP) - PDF_PAGE_GAP, index }), [offsets, pages, width]);

  return (
    <Modal visible={Boolean(pdf)} animationType="none" onRequestClose={close}>
      {/* Its own root: if the modal falls back to a native window, the app's root does not reach it (nested, it is a plain view). */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* One UI (José 15/12, prototype `.pdfv`): grows from 94 % as it fades in, once. */}
        <Animated.View testID="visor-pdf" className="flex-1 bg-fondo-chat" style={entrance}>
          <View className="flex-row items-center gap-1.5 border-b border-outline/15 bg-background px-2 pb-2.5" style={{ paddingTop: margins.cabecera + 4 }}>
            <Pressable testID="btn-cerrar-pdf" accessibilityLabel="Volver al chat" onPress={close} hitSlop={4} className={VIEWER_LIGHT_BUTTON_CLASS}>
              <ArrowLeft size={22} color={colors['on-surface']} />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text testID="pdf-nombre" numberOfLines={1} ellipsizeMode="tail" className="text-[15px] font-bold text-on-surface">{pdf?.name ?? ''}</Text>
              {subtitle ? <Text testID="pdf-subtitulo" numberOfLines={1} className="text-[12px] text-on-surface-variant">{subtitle}</Text> : null}
            </View>
            {/* Prototype `.zoom`: «− 100 % +» in one pill. */}
            <View className="flex-row items-center rounded-full bg-surface px-1">
              <Pressable testID="btn-pdf-reducir" accessibilityLabel="Reducir" disabled={atMinZoom} onPress={() => changeZoom(-1)} hitSlop={4} className={`h-8 w-8 items-center justify-center rounded-full active:scale-90 ${atMinZoom ? 'opacity-40' : ''}`}>
                <Minus size={18} color={colors['on-surface']} />
              </Pressable>
              <Text testID="pdf-zoom" className="min-w-[42px] text-center text-[12px] font-bold text-on-surface">{zoomLabel(zoom)}</Text>
              <Pressable testID="btn-pdf-ampliar" accessibilityLabel="Ampliar" disabled={atMaxZoom} onPress={() => changeZoom(1)} hitSlop={4} className={`h-8 w-8 items-center justify-center rounded-full active:scale-90 ${atMaxZoom ? 'opacity-40' : ''}`}>
                <Plus size={18} color={colors['on-surface']} />
              </Pressable>
            </View>
            <Pressable testID="btn-pdf-descargar" accessibilityLabel="Descargar" onPress={download} hitSlop={4} className={VIEWER_LIGHT_BUTTON_CLASS}>
              <Download size={20} color={colors['on-surface']} />
            </Pressable>
            <Pressable testID="btn-pdf-otra-app" accessibilityLabel="Abrir con otra app" onPress={() => void openOutside()} hitSlop={4} className={VIEWER_LIGHT_BUTTON_CLASS}>
              <ExternalLink size={20} color={colors['on-surface']} />
            </Pressable>
            {pdf?.original ? (
              <Pressable testID="btn-pdf-compartir" accessibilityLabel="Compartir" onPress={() => void share()} hitSlop={4} className={VIEWER_LIGHT_BUTTON_CLASS}>
                <Share2 size={20} color={colors['on-surface']} />
              </Pressable>
            ) : null}
          </View>
          {openError ? <Text className="bg-error/10 px-4 py-2 text-[13px] text-error">{openError}</Text> : null}

          {document.status === 'ready' && document.pages.length > 0 ? (
            <View className="flex-1" onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}>
              <GestureDetector gesture={pinch.outer}>
                <View collapsable={false} className="flex-1 overflow-hidden">
                  <Animated.View style={[{ flex: 1 }, pinch.previewStyle]}>
                    <GestureDetector gesture={pinch.sideways}>
                      <ScrollView
                        ref={sideways}
                        onContentSizeChange={() => {
                          if (pendingSidewaysX.current === null) return;
                          sideways.current?.scrollTo({ x: pendingSidewaysX.current, animated: false });
                          pendingSidewaysX.current = null;
                        }}
                        onScroll={(event) => {
                          sidewaysX.current = event.nativeEvent.contentOffset.x;
                          lastScrollAt.current = Date.now();
                        }}
                        scrollEventThrottle={64}
                        horizontal
                        scrollEnabled={zoom > 1} showsHorizontalScrollIndicator={zoom > 1} contentContainerStyle={{ minWidth: screen.width }}>
                        <GestureDetector gesture={pinch.list}>
                          <FlatList
                            ref={list}
                            testID="pdf-paginas"
                            data={indexes}
                            keyExtractor={(index) => String(index)}
                            style={{ width: width + PDF_SIDE_MARGIN * 2 }}
                            contentContainerStyle={{ paddingHorizontal: PDF_SIDE_MARGIN, paddingBottom: 96 }}
                            renderItem={({ item: index }) => (
                              <View style={{ paddingTop: PDF_PAGE_GAP }}>
                                <PdfPageView documentId={document.id} index={index} width={width} height={pageDisplayHeight(document.pages[index]!, width)} renderWidth={renderWidth} />
                              </View>
                            )}
                            getItemLayout={getItemLayout}
                            onScroll={onScroll}
                            scrollEventThrottle={64}
                            initialNumToRender={2}
                            maxToRenderPerBatch={2}
                            windowSize={WINDOW_SIZE}
                            removeClippedSubviews
                            nestedScrollEnabled
                          />
                        </GestureDetector>
                      </ScrollView>
                    </GestureDetector>
                  </Animated.View>
                </View>
              </GestureDetector>
              {pages.length > 1 ? (
                // Prototype `.pill-pg`: dark glass, «‹ 1 / 3 ›», floating over the pages.
                <View pointerEvents="box-none" className="absolute inset-x-0 bottom-5 items-center">
                  <View className="flex-row items-center gap-1.5 rounded-full bg-black/80 px-1.5 py-1">
                    <Pressable testID="btn-pdf-anterior" accessibilityLabel="Página anterior" onPress={() => goTo(page - 1)} hitSlop={6} className="h-8 w-8 items-center justify-center rounded-full active:scale-90 active:bg-white/10">
                      <ChevronLeft size={20} color="white" />
                    </Pressable>
                    <Text testID="pdf-contador" accessibilityLabel={pageCounterLabel(page, pages.length)} className="min-w-[48px] text-center text-[14px] font-bold text-white">
                      {page + 1} / {pages.length}
                    </Text>
                    <Pressable testID="btn-pdf-siguiente" accessibilityLabel="Página siguiente" onPress={() => goTo(page + 1)} hitSlop={6} className="h-8 w-8 items-center justify-center rounded-full active:scale-90 active:bg-white/10">
                      <ChevronRight size={20} color="white" />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ) : document.status === 'failed' ? (
            <View testID="pdf-error" className="flex-1 items-center justify-center px-8">
              <View className="h-16 w-16 items-center justify-center rounded-[20px] bg-surface">
                <FileText size={30} color={colors['on-surface-variant']} />
              </View>
              <Text className="mt-4 text-center text-[15px] text-on-surface">{pdfFailureText(document.failure, pdf?.kind, Boolean(pdf?.plan))}</Text>
              <View className="mt-6 flex-row gap-3">
                {document.failure === 'download' || document.failure === 'generating' ? (
                  <Pressable testID="btn-pdf-reintentar" onPress={() => setAttempt((count) => count + 1)} className="min-h-[48px] items-center justify-center rounded-full border border-primary px-6 active:scale-95">
                    <Text className="text-sm font-semibold text-primary">Reintentar</Text>
                  </Pressable>
                ) : null}
                <Pressable testID="btn-pdf-abrir-afuera" onPress={() => void openOutside()} className="min-h-[48px] items-center justify-center rounded-full bg-primary px-6 active:scale-95">
                  <Text className="text-sm font-semibold text-on-primary">Abrir con otra app</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View testID="pdf-cargando" className="flex-1 items-center px-3 pt-3">
              {document.status === 'ready' ? (
                <View style={{ width: pageDisplayWidth(screen.width, 1), height: pageDisplayWidth(screen.width, 1) * 1.3 }} className="items-center justify-center rounded-md bg-surface">
                  <Text className="text-[13px] text-on-surface-variant">El PDF no tiene páginas.</Text>
                </View>
              ) : (
                <PageSkeleton width={pageDisplayWidth(screen.width, 1)} spinner={colors.primary} />
              )}
            </View>
          )}

          {props.others.length > 1 ? (
            // Prototype `.shared`: «Compartido en el chat» with the chat's PDFs as pills, the open one ringed.
            <View className="border-t border-outline/15 bg-background pt-2.5" style={{ paddingBottom: margins.pie + 10 }}>
              <Text className="px-3.5 text-[12px] font-bold text-on-surface-variant">Compartido en el chat</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 8, gap: 8 }}>
                {props.others.map((other) => {
                  const active = other.seq === pdf?.seq;
                  return (
                    <Pressable
                      key={other.seq}
                      testID={`pdf-otro-${other.seq}`}
                      onPress={() => {
                        if (active) return;
                        setZoom(PDF_ZOOM_STEPS[0]);
                        setPage(0);
                        props.onPick(other.seq);
                      }}
                      accessibilityState={{ selected: active }}
                      className={`max-w-[200px] flex-row items-center gap-1.5 rounded-[12px] border-2 bg-surface py-1 pl-1 pr-2.5 active:scale-95 ${active ? 'border-primary' : 'border-transparent'}`}
                    >
                      <View className="h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-error">
                        <Text className="text-[8px] font-extrabold text-on-primary">PDF</Text>
                      </View>
                      <Text numberOfLines={1} className="shrink text-[12px] font-bold text-on-surface">{other.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * Prototype `.pg.sk`: a blank page with grey lines while Portal answers 202
 * and the download retries. The lines stand still (no endless loop on the
 * phone); the native spinner in primary says it is working.
 */
const SKELETON_LINES = [40, 100, 100, 92, 100, 86, 100, 100, 74, 100, 60];
function PageSkeleton(props: { width: number; spinner: string }) {
  return (
    <View testID="pdf-esqueleto" style={{ width: props.width, maxWidth: 520, aspectRatio: 1 / 1.3, elevation: 3, shadowColor: 'black', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 2 } }} className="rounded-md bg-white p-[18px]">
      {SKELETON_LINES.map((width, index) => (
        <View key={index} className="my-[9px] h-[7px] rounded bg-outline/15" style={{ width: `${width}%` }} />
      ))}
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <ActivityIndicator size="large" color={props.spinner} />
      </View>
    </View>
  );
}

/**
 * The two-finger pinch over the pages: while the fingers move the pages grow
 * around them as a transform (nothing re-renders, the bitmaps stay), and on
 * release the screen lands on the nearest zoom step. It runs together with
 * both scrolls, so a scroll already under way never swallows it.
 */
function usePdfPinch(params: { zoom: number; width: number; height: number; onPinchEnd: (scale: number, anchor: ZoomAnchor) => void; onDoubleTap: (anchor: ZoomAnchor) => void }) {
  const { zoom, width, height } = params;
  const scale = useSharedValue(1);
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);
  const minScale = useSharedValue(1);
  const maxScale = useSharedValue(1);
  const latestEnd = useRef(params.onPinchEnd);
  latestEnd.current = params.onPinchEnd;
  const latestDoubleTap = useRef(params.onDoubleTap);
  latestDoubleTap.current = params.onDoubleTap;
  useEffect(() => {
    const bounds = pinchScaleBounds(zoom);
    minScale.value = bounds.min;
    maxScale.value = bounds.max;
  }, [zoom, minScale, maxScale]);
  // Only numbers cross to JS: a JS function passed as an argument of `runOnJS` does not arrive.
  const finish = useCallback((pinchScale: number, x: number, y: number) => latestEnd.current(pinchScale, { x, y }), []);
  const finishDoubleTap = useCallback((x: number, y: number) => latestDoubleTap.current({ x, y }), []);
  const gestures = useMemo(() => {
    const sideways = Gesture.Native();
    const list = Gesture.Native().simultaneousWithExternalGesture(sideways);
    const pinch = Gesture.Pinch()
      .simultaneousWithExternalGesture(sideways, list)
      .onStart((event) => {
        focalX.value = event.focalX;
        focalY.value = event.focalY;
      })
      .onUpdate((event) => {
        // One finger never zooms: only a real two-finger pinch moves the scale.
        if (event.numberOfPointers < 2) return;
        scale.value = Math.min(maxScale.value, Math.max(minScale.value, event.scale));
      })
      .onEnd((_event, success) => {
        if (success) runOnJS(finish)(scale.value, focalX.value, focalY.value);
        else scale.value = withTiming(1, { duration: PINCH_SETTLE_MS });
      });
    // Its spot is in the same frame as the pinch's fingers: both live on the outer detector.
    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDelay(DOUBLE_TAP_DELAY_MS)
      // A flick is not a tap: without a distance limit two quick flicks zoomed in (José 30/11).
      .maxDistance(PDF_DOUBLE_TAP_MAX_DISTANCE)
      .simultaneousWithExternalGesture(sideways, list)
      .onEnd((event, success) => {
        if (success) runOnJS(finishDoubleTap)(event.x, event.y);
      });
    return { outer: Gesture.Simultaneous(pinch, doubleTap), sideways, list };
  }, [finish, finishDoubleTap, scale, focalX, focalY, minScale, maxScale]);
  // Scaled around the fingers: RN scales around the middle, the shift moves that origin.
  const previewStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (focalX.value - width / 2) * (1 - scale.value) }, { translateY: (focalY.value - height / 2) * (1 - scale.value) }, { scale: scale.value }],
  }));
  const reset = useCallback(() => {
    scale.value = 1;
  }, [scale]);
  const settle = useCallback(() => {
    scale.value = withTiming(1, { duration: PINCH_SETTLE_MS });
  }, [scale]);
  return { ...gestures, previewStyle, reset, settle };
}
