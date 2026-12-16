import { Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { ExternalLink, FileText, Video } from 'lucide-react-native';
import { nombreLimpio } from './archivoDescargado';
import { useColores } from '../ui/tema';
import { CardRows } from '../ui/CardRows';
import { SectionLabel } from '../ui/SectionLabel';
import { Segmentado } from '../ui/Segmentado';
import { sharedItemKey, type ChatSharedTab, type ViewableFile } from '@lilachat/shared';
import { useFileViewer } from '../spaces/clients/useFileViewer';
import type { SharedSection } from './useChatShared';
import { miniaturaDe } from './filasDelChat';

/**
 * «Compartido en el chat»: Media, Docs y Links en pestañas, como WhatsApp.
 *
 * Mezclar fotos, PDFs y enlaces en una sola tira obliga a scrollear entre cosas
 * distintas para encontrar la que se busca. Cada pestaña muestra lo suyo; la que
 * está vacía lo dice, en vez de desaparecer y dejar dudando si hubo algo.
 */
/** Placeholder tiles while the first page comes: a grid already in its place, never a jump (José 12/12). */
const LOADING_TILES = 9;

type Tile = SharedSection['medias'][number];

export function SeccionCompartido({
  clasificado,
  albumFiles,
  counts,
  loading,
  error,
  pestana,
  onPestana,
  onVerMedia,
}: {
  clasificado: SharedSection;
  /** An app album's files (Inframaq, 12/12): they open in the file viewer, not the chat's. */
  albumFiles: readonly ViewableFile[];
  /** The whole chat's, from the server: the tabs say how many there are, not how many are loaded. */
  counts: Record<ChatSharedTab, number>;
  loading: boolean;
  error: string;
  pestana: ChatSharedTab;
  onPestana: (p: ChatSharedTab) => void;
  onVerMedia: (m: Tile) => void;
}) {
  const colores = useColores();
  const fileViewer = useFileViewer();
  const open = (m: Tile) => {
    const file = m.fileIndex === undefined ? undefined : albumFiles.find((one) => one.url === m.media?.url);
    return file ? fileViewer.open(file, albumFiles) : onVerMedia(m);
  };
  const tabs = [
    { id: 'media' as const, etiqueta: 'Media', n: counts.media },
    { id: 'docs' as const, etiqueta: 'Docs', n: counts.docs },
    { id: 'links' as const, etiqueta: 'Links', n: counts.links },
  ];

  return (
    <>
      <SectionLabel title="Compartido en el chat" />
      <View className="mx-3 mb-3">
        <Segmentado
          opciones={tabs.map((tab) => ({ key: tab.id, etiqueta: tab.etiqueta, cuenta: tab.n, testID: `tab-${tab.id}` }))}
          valor={pestana}
          onCambiar={onPestana}
        />
      </View>

      {error ? <Text className="px-[22px] pb-2 text-[13px] text-error">{error}</Text> : null}
      {loading ? <LoadingGrid /> : null}

      {pestana === 'media' && !loading ? (
        clasificado.medias.length === 0 ? (
          <Vacio texto="Todavía no compartieron fotos ni videos." />
        ) : (
          // Cuadrícula de 3, como la galería de WhatsApp: mejor que una tira
          // horizontal para ver de un vistazo todo lo que hay.
          <View className="flex-row flex-wrap gap-1 px-3">
            {clasificado.medias.map((m) => (
              <Pressable
                key={sharedItemKey(m)}
                testID={m.fileIndex === undefined ? `detalle-media-${m.seq}` : `detalle-media-${m.seq}-${m.fileIndex}`}
                onPress={() => open(m)}
                className="overflow-hidden rounded-md"
                style={{ width: '32.5%', aspectRatio: 1 }}
              >
                <Image
                  source={{ uri: m.media ? miniaturaDe(m.media) : undefined }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
                {(m.media?.mime ?? '').startsWith('video/') ? (
                  <View className="absolute inset-0 items-center justify-center">
                    <View className="h-8 w-8 items-center justify-center rounded-full bg-black/50">
                      <Video size={16} color="#ffffff" />
                    </View>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        )
      ) : null}

      {pestana === 'docs' && !loading ? (
        clasificado.docs.length === 0 ? (
          <Vacio texto="Todavía no compartieron documentos." />
        ) : (
          <View className="mx-3">
            <CardRows>
            {clasificado.docs.map((m) => (
              <Pressable
                key={m.seq}
                testID={`detalle-doc-${m.seq}`}
                onPress={() => onVerMedia(m)}
                android_ripple={{ color: colores.outline }}
                className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5"
              >
                <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-primary/10">
                  <FileText size={20} color={colores.primary} />
                </View>
                <Text className="min-w-0 flex-1 text-[16px] font-semibold text-on-surface" numberOfLines={2}>
                  {m.media!.fileName ? nombreLimpio(m.media!.fileName) : 'Documento'}
                </Text>
              </Pressable>
            ))}
            </CardRows>
          </View>
        )
      ) : null}

      {pestana === 'links' && !loading ? (
        clasificado.links.length === 0 ? (
          <Vacio texto="Todavía no compartieron enlaces." />
        ) : (
          <View className="mx-3">
            <CardRows>
            {clasificado.links.map((l, i) => (
              <Pressable
                key={`${l.seq}-${i}`}
                testID={`detalle-link-${l.seq}-${i}`}
                onPress={() => void Linking.openURL(l.url)}
                android_ripple={{ color: colores.outline }}
                className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5"
              >
                <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-primary/10">
                  <ExternalLink size={18} color={colores.primary} />
                </View>
                <Text className="min-w-0 flex-1 text-[14px] text-primary" numberOfLines={2}>
                  {l.url}
                </Text>
              </Pressable>
            ))}
            </CardRows>
          </View>
        )
      ) : null}
      {fileViewer.viewer}
    </>
  );
}

function LoadingGrid() {
  return (
    <View testID="compartido-cargando" className="flex-row flex-wrap gap-1 px-3">
      {Array.from({ length: LOADING_TILES }, (_, index) => <View key={index} className="rounded-md bg-surface-variant" style={{ width: '32.5%', aspectRatio: 1 }} />)}
    </View>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <Text className="px-[22px] pb-2 text-[14px] text-on-surface-variant">{texto}</Text>;
}
