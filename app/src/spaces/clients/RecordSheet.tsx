import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { Box, ChevronRight, ExternalLink, FileText, Image as ImageIcon, Link2, ReceiptText, Truck, X, type LucideIcon } from 'lucide-react-native';
import { papersHeldOf, PREVIEW_ASKING, RECORD_MOTION, recordBlockDelay, recordSheetLayout, sheetColumnsOf, sheetDocumentsOf, type DetailRow, type DetailSheet, type PaperKind, type SheetFact, type SheetItem, type SheetMedia, type SheetPaper, type ViewableFile } from '@lilachat/shared';
import { FileThumb } from './FileThumb';
import { DriverCard } from './DriverCard';
import { Modal } from '../../ui/Modal';
import { Sheet } from '../../ui/Sheet';
import { Cta } from '../../ui/form/FormActions';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { useAvailableWidth } from '../../ui/availableWidth';
import { MONO_FONT } from '../../ui/monoFont';
import { DETAIL_TONE } from './tones';

type OpenFile = (file: ViewableFile, siblings?: readonly ViewableFile[]) => void;

/** A report with no PDF stored: asked to Portal on tap (agentes 30/10); the first one may take a few waits. */
export type PdfOnDemand = { asking: boolean; message: string | null; onAsk: () => void };
/** A button of the place that opened the sheet, like an order's «Crear enlace del pedido» (José 31/10). */
export type SheetAction = { label: string; onPress: () => void };

/**
 * A PDF button's icon and text (José 20/11: «Pidiendo el PDF…» went out of the button): asking,
 * a spinner and the short `PREVIEW_ASKING`, always on one line.
 */
export function PdfLabel(props: { asking: boolean; label: string; tone: 'primary' | 'on-primary'; textClassName: string }) {
  const colors = useColores();
  const color = colors[props.tone];
  return (
    <>
      {props.asking ? <ActivityIndicator size="small" color={color} /> : <FileText size={18} color={color} />}
      <Text className={`flex-shrink ${props.textClassName}`} numberOfLines={1}>{props.asking ? PREVIEW_ASKING : props.label}</Text>
    </>
  );
}

const CURVE = Easing.bezier(...RECORD_MOTION.curve);
const SLIDE = { ms: RECORD_MOTION.sheetMs, curve: RECORD_MOTION.curve };
/** The dialog grows in from here (prototype `.det.dialog`: a little lower, at 94 %). */
const DIALOG_FROM = { scale: 0.94, y: 24 };
const GROUP = 'overflow-hidden rounded-[26px] bg-surface';
const ROW = 'min-h-[64px] flex-row items-center gap-3 px-4 py-2.5';
const PAPER_ICON: Record<PaperKind, LucideIcon> = { vale: ReceiptText, guia: Truck, cubicaje: Box, file: FileText };

/** A block rises 10 dp and fades in after the one before (prototype `.dbody>*`). */
function riseEntering(delay: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    const timing = { duration: RECORD_MOTION.riseMs, easing: CURVE };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: RECORD_MOTION.risePx }] },
      animations: { opacity: withDelay(delay, withTiming(1, timing)), transform: [{ translateY: withDelay(delay, withTiming(0, timing)) }] },
    };
  };
}

function Rise({ index, children }: { index: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  return <Animated.View entering={reduced ? undefined : riseEntering(recordBlockDelay(index))}>{children}</Animated.View>;
}

/** The rows of a group with the fine line between them; a missing child leaves no line. */
function Group({ children }: { children: ReactNode[] }) {
  const rows = children.filter(Boolean);
  return (
    <View className={GROUP}>
      {rows.map((row, index) => <View key={index}>{index ? <View className="h-px bg-outline/15" /> : null}{row}</View>)}
    </View>
  );
}

/** A section's caption over its group (prototype `.cap`): its title and, at the right, its one action. */
function Caption({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View className="min-h-[34px] flex-row items-center justify-between gap-2 px-3 pb-1">
      <Text accessibilityRole="header" className="min-w-0 flex-1 text-[13px] font-extrabold text-on-surface-variant" numberOfLines={1}>{title}</Text>
      {action}
    </View>
  );
}

function CaptionLink({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  return <Pressable testID={testID} onPress={onPress} hitSlop={8}><Text className="text-[13px] font-bold text-primary">{label}</Text></Pressable>;
}

function PaperRow({ paper, testID, onOpen }: { paper: SheetPaper; testID: string; onOpen: (paper: SheetPaper) => void }) {
  const colors = useColores();
  const Icon = paper.chip === 'Foto' && paper.kind === 'file' ? ImageIcon : PAPER_ICON[paper.kind];
  const present = Boolean(paper.file);
  const content = (
    <>
      <View className={`h-10 w-10 items-center justify-center rounded-full ${present ? 'bg-primary/10' : 'bg-surface-variant'}`}>
        <Icon size={20} color={present ? colors.primary : colors['on-surface-variant']} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-bold text-on-surface" numberOfLines={1}>{paper.title}</Text>
        {paper.line ? <Text className="text-[12.5px] text-on-surface-variant" numberOfLines={1}>{paper.line}</Text> : null}
      </View>
      {present ? (
        <>
          {paper.chip ? <Text className="overflow-hidden rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary">{paper.chip}</Text> : null}
          <ChevronRight size={20} color={colors['on-surface-variant']} />
        </>
      ) : (
        // A paper Portal does not have yet: it says so and opens nothing (prototype `.it.miss`).
        <Text className="overflow-hidden rounded-full bg-warning/10 px-2.5 py-0.5 text-[11px] font-extrabold text-warning">Falta</Text>
      )}
    </>
  );
  if (!present) return <View testID={testID} className={ROW}>{content}</View>;
  return <Pressable testID={testID} accessibilityRole="button" onPress={() => onOpen(paper)} android_ripple={{ color: colors.outline }} className={ROW}>{content}</Pressable>;
}

/** «Ver cubicaje» unfolded (prototype `.cub`): the volume, the hopper and each measure as tiles, three a row. */
function CubicageTiles({ facts }: { facts: SheetFact[] }) {
  return (
    <View testID="cubicaje-ficha" className="flex-row flex-wrap gap-2 px-4 pb-3.5 pt-1">
      {facts.map((fact) => (
        <View key={fact.label} className="rounded-[14px] bg-surface-variant px-2.5 py-2" style={{ flexBasis: '30%', flexGrow: 1 }}>
          <Text className="text-[11px] font-bold text-on-surface-variant" numberOfLines={1}>{fact.label}</Text>
          <Text className="text-[15px] font-bold text-on-surface" numberOfLines={1}>{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

function AskPdfRow({ pdf }: { pdf: PdfOnDemand }) {
  const colors = useColores();
  return (
    <View>
      <Pressable testID="pedir-pdf-ficha" disabled={pdf.asking} onPress={pdf.onAsk} className={`${ROW} ${pdf.asking ? 'opacity-70' : ''}`}>
        <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10"><FileText size={20} color={colors.primary} /></View>
        <View className="min-w-0 flex-1 flex-row items-center gap-2"><PdfLabel asking={pdf.asking} label="Ver el PDF" tone="primary" textClassName="text-[15px] font-bold text-on-surface" /></View>
      </Pressable>
      {pdf.message ? <Text testID="pdf-ficha-fallo" className="px-4 pb-3 text-[14px] text-error">{pdf.message}</Text> : null}
    </View>
  );
}

/** «Documentos · 2 de 3»: the unit's papers, an order's guides or a report's PDF, each a row (prototype `.grp`). */
function Documents({ sheet, pdf, onOpen }: { sheet: DetailSheet; pdf?: PdfOnDemand; onOpen: (paper: SheetPaper) => void }) {
  const [cubicageOpen, setCubicageOpen] = useState(false);
  const documents = sheetDocumentsOf(sheet);
  const asks = Boolean(sheet.pdfOnDemand && pdf);
  if (!documents.length && !asks) return null;
  const files = documents.filter((paper) => paper.kind === 'file');
  const title = sheet.papers.length ? `Documentos · ${papersHeldOf(sheet)} de ${sheet.papers.length}` : 'Documentos';
  const toggle = sheet.cubicage ? <CaptionLink testID="ver-cubicaje" label={cubicageOpen ? 'Ocultar cubicaje' : 'Ver cubicaje'} onPress={() => setCubicageOpen((open) => !open)} /> : undefined;
  const rows = documents.map((paper) => {
    const at = files.indexOf(paper);
    const testID = paper.kind !== 'file' ? `papel-${paper.kind}` : at ? `ver-archivo-ficha-${at}` : 'ver-archivo-ficha';
    return (
      <View key={`${paper.kind}-${paper.file?.url ?? paper.title}`}>
        <PaperRow paper={paper} testID={testID} onOpen={onOpen} />
        {paper.kind === 'cubicaje' && cubicageOpen && sheet.cubicage ? <CubicageTiles facts={sheet.cubicage} /> : null}
      </View>
    );
  });
  return (
    <View testID="ficha-documentos">
      <Caption title={title} action={toggle} />
      <Group>{[...rows, asks && pdf ? <AskPdfRow key="pdf" pdf={pdf} /> : null]}</Group>
    </View>
  );
}

const GALLERY_PAD = 8;
const GALLERY_GAP = 6;
/** Three a row, the first one 2 × 2 (prototype `.gal`): sized from the card's own width. */
function Gallery({ media, onOpenFile }: { media: SheetMedia[]; onOpenFile: OpenFile }) {
  const [width, setWidth] = useState(0);
  const tile = Math.max(0, Math.floor((width - GALLERY_PAD * 2 - GALLERY_GAP * 2) / 3));
  const big = tile * 2 + GALLERY_GAP;
  const thumb = (one: SheetMedia, index: number, size: number) => (
    <Pressable key={one.url} testID={`media-ficha-${index}`} accessibilityLabel={one.name} onPress={() => onOpenFile(one, media)}>
      <FileThumb file={one} size={size} radius={18} />
    </Pressable>
  );
  const rest = media.slice(3);
  const rows = Array.from({ length: Math.ceil(rest.length / 3) }, (_, row) => rest.slice(row * 3, row * 3 + 3));
  return (
    <View testID="ficha-fotos">
      <Caption title={`Fotos y videos · ${media.length}`} action={<CaptionLink testID="ver-todo-ficha" label="Ver todo" onPress={() => onOpenFile(media[0]!, media)} />} />
      <View className={GROUP} style={{ padding: GALLERY_PAD, gap: GALLERY_GAP }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {tile ? (
          <>
            <View className="flex-row" style={{ gap: GALLERY_GAP }}>
              {thumb(media[0]!, 0, big)}
              <View style={{ gap: GALLERY_GAP }}>{media.slice(1, 3).map((one, index) => thumb(one, index + 1, tile))}</View>
            </View>
            {rows.map((row, at) => <View key={at} className="flex-row" style={{ gap: GALLERY_GAP }}>{row.map((one, index) => thumb(one, 3 + at * 3 + index, tile))}</View>)}
          </>
        ) : null}
      </View>
    </View>
  );
}

function Facts({ facts }: { facts: SheetFact[] }) {
  return (
    <View testID="ficha-datos">
      <Caption title="Datos" />
      <Group>
        {facts.map((fact) => (
          <View key={fact.label} className="flex-row justify-between gap-3 px-4 py-3.5">
            <Text className="text-[14.5px] text-on-surface-variant">{fact.label}</Text>
            <Text className="min-w-0 flex-shrink text-right text-[14.5px] font-bold text-on-surface">{fact.value}</Text>
          </View>
        ))}
      </Group>
    </View>
  );
}

const ItemRow = ({ item }: { item: SheetItem }) => (
  <View className="flex-row items-start gap-3 px-4 py-3">
    <View className="min-w-0 flex-1">
      <Text className="text-[14px] font-bold text-on-surface">{item.name}</Text>
      {item.line ? <Text className="mt-0.5 text-[12.5px] text-on-surface-variant">{item.line}</Text> : null}
    </View>
    {item.total ? <Text className="text-[14px] font-bold text-on-surface">{item.total}</Text> : null}
  </View>
);

/** One of the order's dispatches: tapping it opens its own sheet (photos, guide, cubicaje; José 01/11). */
function RelatedRow(props: { row: DetailRow; onOpen: (id: string) => void }) {
  const colors = useColores();
  const { row } = props;
  return (
    <Pressable testID={`relacionado-${row.id}`} onPress={() => props.onOpen(row.id)} className="min-h-[60px] flex-row items-center gap-3 px-4 py-2.5">
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-bold text-on-surface" style={{ fontFamily: MONO_FONT }} numberOfLines={1}>{row.title}</Text>
        {row.line ? <Text className="mt-0.5 text-[12.5px] text-on-surface-variant" numberOfLines={1}>{row.line}</Text> : null}
      </View>
      <Text className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${DETAIL_TONE[row.status.tone]}`}>{row.status.label}</Text>
      <ChevronRight size={18} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

/** «Salió 02:06 —— Llegó 04:01» and the state (prototype `.tl`); a record without times shows its state alone. */
function Timeline({ sheet }: { sheet: DetailSheet }) {
  const { left, arrived } = sheet.timeline ?? {};
  const stop = (label: string, hour: string) => (
    <View className="flex-row items-center gap-1.5">
      <View className="h-2.5 w-2.5 rounded-full bg-en-linea" />
      <Text className="text-[13px] font-bold text-on-surface-variant">{`${label} `}<Text className="text-on-surface">{hour}</Text></Text>
    </View>
  );
  return (
    <View testID="ficha-tiempos" className="flex-row flex-wrap items-center gap-2 px-1.5 pb-3">
      {left ? stop('Salió', left) : null}
      {left && arrived ? <View className="h-0.5 min-w-[20px] flex-1 rounded-full bg-outline/20" /> : null}
      {arrived ? stop('Llegó', arrived) : null}
      <Text className={`overflow-hidden rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${DETAIL_TONE[sheet.status.tone]}`}>{sheet.status.label}</Text>
    </View>
  );
}

function Head({ sheet, onClose }: { sheet: DetailSheet; onClose: () => void }) {
  const colors = useColores();
  return (
    <View testID="ficha-cabecera" className="flex-row items-start gap-2.5 px-[18px] pb-1.5 pt-1">
      <View className="min-w-0 flex-1">
        {sheet.kicker ? <Text className="text-[12px] font-extrabold tracking-[1.2px] text-primary" numberOfLines={1}>{sheet.kicker}</Text> : null}
        <Text accessibilityRole="header" className={`mt-0.5 font-extrabold text-on-surface ${sheet.kicker ? 'text-[26px]' : 'text-[22px]'}`} style={sheet.kicker ? { fontFamily: MONO_FONT } : undefined}>{sheet.title}</Text>
      </View>
      <Pressable testID="cerrar-ficha" accessibilityLabel="Cerrar" onPress={onClose} className="h-10 w-10 items-center justify-center rounded-full bg-surface">
        <X size={20} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

function PortalLink({ url }: { url: string }) {
  const colors = useColores();
  return (
    <Pressable testID="ficha-en-portal" onPress={() => void Linking.openURL(url)} className="min-h-[44px] flex-row items-center justify-center gap-1.5">
      <ExternalLink size={15} color={colors['on-surface-variant']} />
      <Text className="text-[14px] text-on-surface-variant">Abrir en el Portal</Text>
    </Pressable>
  );
}

/** The right column on a wide window: the photos, a quote's items or an order's dispatches. */
function SideBlocks({ sheet, onOpenFile, onOpenRelated }: { sheet: DetailSheet; onOpenFile: OpenFile; onOpenRelated?: (id: string) => void }) {
  return (
    <View className="gap-3.5">
      {sheet.media.length ? <Gallery media={sheet.media} onOpenFile={onOpenFile} /> : null}
      {sheet.items.length ? <View><Caption title="Partidas" /><Group>{sheet.items.map((item, index) => <ItemRow key={`${item.name}-${index}`} item={item} />)}</Group></View> : null}
      {sheet.related.length ? <View><Caption title="Despachos de este pedido" /><Group>{sheet.related.map((row) => <RelatedRow key={row.id} row={row} onOpen={onOpenRelated ?? (() => undefined)} />)}</Group></View> : null}
    </View>
  );
}

/** The place's own button («Crear enlace del pedido») and Portal, secondary, at the foot. */
function Foot({ url, action }: { url?: string; action?: SheetAction }) {
  return (
    <View className="mt-4 gap-2 px-1">
      {action ? <Cta testID="accion-ficha" label={action.label} Icon={Link2} onPress={action.onPress} /> : null}
      {url ? <PortalLink url={url} /> : null}
    </View>
  );
}

type BodyProps = { sheet: DetailSheet; columns: 1 | 2; onClose: () => void; onOpenFile: OpenFile; onOpenRelated?: (id: string) => void; pdf?: PdfOnDemand; action?: SheetAction };

/** What the sheet holds, in the prototype's order: times, driver, documents, photos (or an order's dispatches) and facts. */
function RecordBody(props: BodyProps) {
  const { sheet } = props;
  const margins = useMargenes();
  const open = (paper: SheetPaper) => {
    if (!paper.file) return;
    // The certificate is Portal's page: it opens the way the app opens a link.
    if (paper.opens === 'browser') void Linking.openURL(paper.file.url).catch(() => undefined);
    else props.onOpenFile(paper.file);
  };
  // José 26/12 (pm-02): the driver goes after the times and before the papers, in the same column.
  const documents = (
    <View className="gap-3.5">
      {sheet.driver ? <DriverCard contact={sheet.driver} portalUrl={sheet.url} /> : null}
      <Documents sheet={sheet} pdf={props.pdf} onOpen={open} />
    </View>
  );
  const side = sheet.media.length || sheet.items.length || sheet.related.length ? <SideBlocks sheet={sheet} onOpenFile={props.onOpenFile} onOpenRelated={props.onOpenRelated} /> : null;
  const facts = (
    <View className="gap-3.5">
      {sheet.facts.length ? <Facts facts={sheet.facts} /> : null}
      {sheet.note ? <Text testID="nota-ficha" className="px-2 text-[14px] text-on-surface-variant">{sheet.note}</Text> : null}
    </View>
  );
  const foot = props.action || sheet.url ? <Foot url={sheet.url} action={props.action} /> : null;
  return (
    <>
      <Head sheet={sheet} onClose={props.onClose} />
      <ScrollView testID="ficha-registro" keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: margins.pie + 24 }}>
        <Rise index={0}><Timeline sheet={sheet} /></Rise>
        {props.columns === 2 ? (
          <View className="flex-row items-start" style={{ gap: 14 }}>
            <View className="min-w-0 gap-3.5" style={{ flex: 1.1 }}><Rise index={1}>{documents}</Rise><Rise index={3}>{facts}</Rise></View>
            <View className="min-w-0" style={{ flex: 1 }}><Rise index={2}>{side}</Rise></View>
          </View>
        ) : (
          <View className="gap-3.5">
            <Rise index={1}>{documents}</Rise>
            {side ? <Rise index={2}>{side}</Rise> : null}
            <Rise index={3}>{facts}</Rise>
          </View>
        )}
        {foot ? <Rise index={4}>{foot}</Rise> : null}
      </ScrollView>
    </>
  );
}

/** A tablet or a turned phone: a centered card that grows in (prototype `.det.dialog`), the backdrop behind it. */
function RecordDialog(props: { visible: boolean; maxWidth: number; onClose: () => void; children: ReactNode }) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!props.visible) shown.value = reduced ? 1 : 0;
    else shown.value = reduced ? 1 : withTiming(1, { duration: RECORD_MOTION.sheetMs, easing: CURVE });
  }, [props.visible, reduced, shown]);
  const backdrop = useAnimatedStyle(() => ({ opacity: shown.value }));
  const card = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * DIALOG_FROM.y }, { scale: DIALOG_FROM.scale + (1 - DIALOG_FROM.scale) * shown.value }] }));
  return (
    <Modal visible={props.visible} transparent animationType="none" onRequestClose={props.onClose}>
      <View className="flex-1 items-center justify-center p-4">
        <Animated.View className="absolute inset-0 bg-black/40" style={backdrop}>
          <Pressable testID="ficha-fondo" accessibilityLabel="Cerrar" className="flex-1" onPress={props.onClose} />
        </Animated.View>
        <Animated.View testID="ficha-dialogo" className="w-full overflow-hidden rounded-[30px] bg-background pt-3" style={[{ maxWidth: props.maxWidth, maxHeight: '88%' }, card]}>
          {props.children}
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * An order, dispatch, report or quote inside Obrix (José 30/10: sending him to Portal for every detail was not
 * useful), in One UI as the prototype Planta draws it (José 23/12): a sheet that comes up on an upright phone, a
 * centered dialog on a tablet or a turned phone, with the papers and facts beside the photos when it is wide enough.
 * Each paper opens in Obrix's viewer; the cubicage certificate, Portal's page, as a link.
 */
export function RecordSheet(props: { sheet: DetailSheet | null; onClose: () => void; onOpenFile: OpenFile; /** An order's dispatch tapped: its sheet opens on top. */ onOpenRelated?: (id: string) => void; pdf?: PdfOnDemand; action?: SheetAction }) {
  const { width, height } = useWindowDimensions();
  const pane = useAvailableWidth();
  const { sheet } = props;
  const layout = recordSheetLayout({ width, height }, sheet ? sheetColumnsOf(sheet) : 1, pane);
  const body = sheet ? <RecordBody sheet={sheet} columns={layout.columns} onClose={props.onClose} onOpenFile={props.onOpenFile} onOpenRelated={props.onOpenRelated} pdf={props.pdf} action={props.action} /> : null;
  if (layout.frame === 'dialog') return <RecordDialog visible={Boolean(sheet)} maxWidth={layout.maxWidth} onClose={props.onClose}>{body}</RecordDialog>;
  return (
    <Sheet visible={Boolean(sheet)} onClose={props.onClose} testID="ficha-hoja" tone="background" dragArea="handle" height="92%" bottomRoom={0} slide={SLIDE}>
      {body}
    </Sheet>
  );
}
