import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Images, Play, Video } from 'lucide-react-native';
import { PICK_UNIT_VIDEO, RECORD_UNIT_VIDEO, REMOVE_UNIT_VIDEO, unitVideosOf, unitVideosTitle, type RepeatItem, type UnitVideo, type UnitVideoHandlers } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';

export type UnitVideoSource = 'camera' | 'gallery';
export type ApkUnitVideos = UnitVideoHandlers<UnitVideoSource>;

const THUMB = 56;

/** A video's frame with a play badge; without Portal's thumbnail, the badge alone on a dark tile. */
function VideoThumb({ video, onView, onRemove }: { video: UnitVideo; onView: () => void; onRemove?: () => void }) {
  return (
    <View className="items-center gap-1" style={{ width: THUMB }}>
      <Pressable testID={`video-${video.id}`} onPress={onView} accessibilityLabel={[video.caption, video.hour].filter(Boolean).join(' · ')} className="items-center justify-center overflow-hidden rounded-lg bg-black/80" style={{ width: THUMB, height: THUMB }}>
        {video.thumbUrl ? <Image source={{ uri: video.thumbUrl }} style={{ width: THUMB, height: THUMB, position: 'absolute' }} /> : null}
        <View className="h-6 w-6 items-center justify-center rounded-full bg-black/60"><Play size={12} color="white" fill="white" /></View>
      </Pressable>
      {onRemove ? (
        <Pressable testID={`quitar-video-${video.id}`} onPress={onRemove} hitSlop={6}>
          <Text className="text-[11px] font-semibold text-error">{REMOVE_UNIT_VIDEO}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** José 30/11: the unit's optional videos under its extra photos; recorded (up to 60 s) or from the gallery, at most five. */
export function UnitVideoStrip({ item, videos }: { item: RepeatItem; videos: ApkUnitVideos }) {
  const colors = useColores();
  const found = unitVideosOf(item);
  if (!found) return null;
  const note = videos.noteOf(item.id);
  const canAdd = videos.canAdd && !found.full;
  return (
    <View testID={`videos-${item.id}`} className="gap-1.5 rounded-xl border border-outline/10 bg-background p-1.5">
      <View className="flex-row items-center gap-2">
        <Text className="min-w-0 flex-1 text-[11px] font-bold uppercase tracking-[1.2px] text-on-surface-variant">{unitVideosTitle(found.videos.length)}</Text>
        {canAdd ? (
          <>
            <Pressable testID={`grabar-video-${item.id}`} onPress={() => videos.add(item, 'camera')} className="h-9 shrink-0 flex-row items-center gap-1 rounded-lg border border-primary/30 px-2">
              <Video size={14} color={colors.primary} />
              <Text className="text-[13px] font-bold text-primary">{RECORD_UNIT_VIDEO}</Text>
            </Pressable>
            <Pressable testID={`galeria-video-${item.id}`} onPress={() => videos.add(item, 'gallery')} className="h-9 shrink-0 flex-row items-center gap-1 rounded-lg border border-outline/25 px-2">
              <Images size={14} color={colors['on-surface']} />
              <Text className="text-[13px] font-semibold text-on-surface">{PICK_UNIT_VIDEO}</Text>
            </Pressable>
          </>
        ) : null}
      </View>
      {found.videos.length ? (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {found.videos.map((video) => (
            <VideoThumb key={video.id || video.url} video={video} onView={() => videos.view(item, video)} onRemove={videos.canRemove ? () => videos.remove(item, video) : undefined} />
          ))}
        </ScrollView>
      ) : null}
      {note ? <Text testID={`videos-nota-${item.id}`} className={`text-[12px] ${note.failed ? 'text-error' : 'text-on-surface-variant'}`}>{note.text}</Text> : null}
    </View>
  );
}
