import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, ImageOff, Play, ZoomIn } from 'lucide-react-native';
import { ALBUM_BROKEN_PHOTO, ALBUM_CANCEL, ALBUM_CLOSES_UNIT, ALBUM_MESSAGE_LABEL, ALBUM_MESSAGE_MAX, ALBUM_SENDING, albumClosesUnit, albumCountLine, albumCountOf, albumMessageCounter, albumMessageShown, capAlbumMessage, albumReviewTitle, albumSelection, albumSendLabel, freshAlbumMarks, markAlbumPhotoBroken, toggleAlbumPhoto, unitAlbumOf, type AlbumPhoto, type AlbumSend, type FinishBlock, type RepeatItem } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { Sheet } from '../../../ui/Sheet';
import { useAvailableWidth } from '../../../ui/availableWidth';
import { OwnedTextInput } from '../../../chat/commands/steps/OwnedTextInput';

type Props = { item: RepeatItem | null; onSend: (item: RepeatItem, urls: string[], message: string) => Promise<AlbumSend>; /** Portal's text, for the notice once it went. */ onSent: (message: string) => void; onClose: () => void; onView: (item: RepeatItem, url: string) => void; /** José 20/11: the unit before it in line has not left; nothing is sent. */ block?: FinishBlock | null; onGo?: (itemId: string) => void };

/** «Primero termina la Unidad 1 · F2K-908…» with «Ir a F2K-908» (design pv2-03). */
function BlockNotice({ block, onGo }: { block: FinishBlock; onGo?: (itemId: string) => void }) {
  const colors = useColores();
  return (
    <View testID="album-bloqueo" accessibilityRole="alert" className="mt-3 gap-2 rounded-xl border border-error/40 bg-error/10 p-3">
      <View className="flex-row gap-2">
        <AlertTriangle size={16} color={colors.error} />
        <Text className="flex-1 text-[13px] text-error">{block.text}</Text>
      </View>
      {onGo ? (
        <Pressable testID="album-ir-anterior" onPress={() => onGo(block.itemId)} className="h-9 flex-row items-center gap-1 self-end rounded-lg border border-error/40 px-3">
          <Text className="text-[13px] font-semibold text-error">{block.goLabel}</Text>
          <ArrowRight size={14} color={colors.error} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Thumbnails per row (design pv2-03): two on a phone with the data over the photo, more on a tablet. */
const TABLET_FROM = 600;
const WIDE_FROM = 900;
const SIDE_PADDING = 32;
const GAP = 8;
/** 4:3, like the photos the unit takes. */
const TILE_RATIO = 0.75;
const columnsFor = (width: number): number => (width >= WIDE_FROM ? 4 : width >= TABLET_FROM ? 3 : 2);

type TileProps = { photo: AlbumPhoto; index: number; size: number; checked: boolean; broken: boolean; onToggle: () => void; onBroken: () => void; onView: () => void };

/** One photo of the review: a tap checks or unchecks it; a long press or the magnifier opens it full size. */
function AlbumTile({ photo, index, size, checked, broken, onToggle, onBroken, onView }: TileProps) {
  const colors = useColores();
  const Check = checked ? CheckCircle2 : Circle;
  return (
    <View style={{ width: size }}>
      <Pressable testID={`album-foto-${index}`} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: broken }} accessibilityLabel={`${photo.label}${photo.hour ? ` · ${photo.hour}` : ''}`} disabled={broken} onPress={onToggle} onLongPress={onView} className={`overflow-hidden rounded-xl bg-surface-variant ${checked ? 'border-2 border-primary' : 'border-2 border-transparent'}`} style={{ width: size, height: Math.round(size * TILE_RATIO) }}>
        {broken ? (
          <View testID={`album-rota-${index}`} className="flex-1 items-center justify-center gap-1">
            <ImageOff size={22} color={colors['on-surface-variant']} />
            <Text className="text-center text-[11px] font-semibold text-on-surface-variant">{ALBUM_BROKEN_PHOTO}</Text>
          </View>
        ) : photo.thumbUrl ? (
          <Image source={{ uri: photo.thumbUrl }} onError={onBroken} style={{ width: '100%', height: '100%', opacity: checked ? 1 : 0.5 }} />
        ) : <View className="flex-1 bg-black/80" />}
        {photo.video && !broken ? <View testID={`album-video-${index}`} pointerEvents="none" className="absolute inset-0 items-center justify-center"><View className="h-10 w-10 items-center justify-center rounded-full bg-black/60"><Play size={18} color="white" fill="white" /></View></View> : null}
        <View testID={`album-dato-${index}`} pointerEvents="none" className="absolute inset-x-0 top-0 bg-black/55 px-2 pb-1.5 pr-9 pt-1.5">
          <Text className="text-[12px] font-semibold leading-tight text-white">{photo.label}{photo.hour ? <Text className="font-normal text-white/80">{` · ${photo.hour}`}</Text> : null}</Text>
        </View>
        {broken ? null : <View className="absolute right-1.5 top-1.5 rounded-full bg-surface"><Check size={22} color={checked ? colors.primary : colors['on-surface-variant']} /></View>}
      </Pressable>
      {broken ? null : (
        <Pressable testID={`album-ver-${index}`} onPress={onView} accessibilityLabel={`Ver ${photo.label} en grande`} hitSlop={6} className="absolute bottom-1.5 left-1.5 h-9 w-9 items-center justify-center rounded-full bg-surface/90">
          <ZoomIn size={16} color={colors['on-surface']} />
        </Pressable>
      )}
    </View>
  );
}

/** «Mensaje para el grupo»: 2–3 compact rows, the counter only near the limit. */
function MessageField({ value, onChange, disabled }: { value: string; onChange: (text: string) => void; disabled: boolean }) {
  const counter = albumMessageCounter(value);
  return (
    <View className="mt-3 gap-1">
      <View className="flex-row items-center justify-between">
        <Text className="text-[13px] font-semibold text-on-surface">{ALBUM_MESSAGE_LABEL}</Text>
        {counter ? <Text testID="album-mensaje-contador" className="text-[12px] text-on-surface-variant">{counter}</Text> : null}
      </View>
      <OwnedTextInput inset testID="album-mensaje" accessibilityLabel={ALBUM_MESSAGE_LABEL} value={value} onChangeText={(text) => onChange(capAlbumMessage(text))} maxLength={ALBUM_MESSAGE_MAX} multiline numberOfLines={2} editable={!disabled} textAlignVertical="top" className="max-h-[84px] min-h-[56px] rounded-xl border border-outline/25 bg-background px-3 py-2 text-[14px] text-on-surface" />
    </View>
  );
}

/** The review of one unit; it mounts fresh for each unit, so every photo starts checked and every video unchecked. */
function AlbumReview({ item, onSend, onSent, onClose, onView, block, onGo }: Omit<Props, 'item'> & { item: RepeatItem }) {
  const width = useAvailableWidth();
  const album = useMemo(() => unitAlbumOf(item), [item]);
  const [marks, setMarks] = useState(() => freshAlbumMarks(album));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [edited, setEdited] = useState<string | null>(null);
  const selected = albumSelection(album, marks);
  const count = albumCountOf(album, selected);
  const message = albumMessageShown(edited, item, count);
  const columns = columnsFor(width);
  const size = Math.floor((width - SIDE_PADDING - GAP * (columns - 1)) / columns);
  const send = async () => {
    setSending(true);
    setError('');
    const sent = await onSend(item, selected, message);
    setSending(false);
    if (sent.ok) onSent(sent.message);
    else setError(sent.message);
  };
  const off = selected.length === 0 || sending || Boolean(block);
  return (
    <>
      <Text className="text-[20px] font-bold text-on-surface">{albumReviewTitle(item)}</Text>
      <ScrollView testID="album-revision" keyboardShouldPersistTaps="handled" className="mt-3 shrink" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
        {album.map((photo, index) => (
          <AlbumTile key={photo.url} photo={photo} index={index} size={size} checked={selected.includes(photo.url)} broken={marks.broken.has(photo.url)} onToggle={() => setMarks((now) => toggleAlbumPhoto(now, photo.url))} onBroken={() => setMarks((now) => markAlbumPhotoBroken(now, photo.url))} onView={() => onView(item, photo.url)} />
        ))}
      </ScrollView>
      <Text testID="album-conteo" className="mt-3 text-center text-[14px] font-semibold text-on-surface">{albumCountLine(count)}</Text>
      {albumClosesUnit(item) ? <Text testID="album-cierra" className="mt-1 text-center text-[13px] text-on-surface-variant">{ALBUM_CLOSES_UNIT}</Text> : null}
      <MessageField value={message} onChange={setEdited} disabled={sending} />
      {block ? <BlockNotice block={block} onGo={onGo} /> : null}
      {error ? <Text testID="album-error" accessibilityRole="alert" className="mt-1 text-center text-[13px] text-error">{error}</Text> : null}
      <Pressable testID="album-enviar" disabled={off} onPress={() => void send()} className={`mt-3 min-h-[44px] items-center justify-center rounded-xl bg-primary ${off ? 'opacity-40' : ''}`}>
        <Text className="text-[16px] font-bold text-on-primary">{sending ? ALBUM_SENDING : albumSendLabel(count)}</Text>
      </Pressable>
      <Pressable testID="album-cancelar" onPress={onClose} className="mt-2 min-h-[44px] items-center justify-center rounded-xl border border-outline/20 bg-surface">
        <Text className="text-[16px] font-semibold text-on-surface">{ALBUM_CANCEL}</Text>
      </Pressable>
    </>
  );
}

/**
 * «Terminar unidad» (José 19/11, spec INFORMES-DESDE-LILACHAT §24): before the unit's photos go to
 * the client's group, the person sees them all, unchecks what should not go, and confirms. A photo
 * that does not open is left out by itself.
 */
export function UnitAlbumSheet(props: Props) {
  const { item, ...rest } = props;
  return (
    <Sheet visible={item !== null} onClose={props.onClose} testID="album-unidad" dragArea="handle" keyboard="avoid" maxHeight="90%" className="px-4 pt-2">
      {item ? <AlbumReview key={item.id} item={item} {...rest} /> : null}
    </Sheet>
  );
}
