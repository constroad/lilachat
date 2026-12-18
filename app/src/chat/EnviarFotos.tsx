import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { Image } from 'expo-image';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Crop, Pencil, Video, X } from 'lucide-react-native';
import { armarEnvioDeFotos, quitarFoto, type FotoAEnviar, type FotoElegida } from './envioDeFotos';
import { sendTitleOf } from './envioDeFotos';
import { shotsKeyOf } from './envioDeFotos';
import { useMargenes } from '../ui/useMargenes';
import { useColores } from '../ui/tema';
import { SendButton, WritingBar, WritingPill } from './writingBar/WritingBar';
import { WritingField } from './writingBar/WritingField';
import { useWritingField } from './writingBar/useWritingField';
import { CropEditor } from './crop/CropEditor';
import { DrawEditor } from './draw/DrawEditor';
import { VideoPreview } from './camara/VideoPreview';
import { StampedPreview } from './camara/StampedPreview';

/**
 * Antes de mandar fotos: verlas, sacar alguna y ponerle su pie a cada una,
 * como WhatsApp (FL9b; auditoría §46.2: se mandaba una sola, sin ver y sin pie).
 * El pie viaja con ella. La foto se comprime como en WhatsApp (José, 19/10);
 * «HD» la manda original.
 */
export function EnviarFotos(props: {
  fotos: FotoElegida[];
  onCancelar: () => void;
  onEnviar: (fotos: FotoAEnviar[], opciones: { hd: boolean }) => void;
  /** Dentro de la cámara (20/10): sin su propio modal, encima de la vista, como WhatsApp. */
  embebido?: boolean;
  /** Embedded, the camera's modal takes «back»: while cropping it closes the crop, not the photo (01/11). */
  backRef?: MutableRefObject<(() => void) | null>;
}) {
  const colores = useColores();
  const margenes = useMargenes();
  const [fotos, setFotos] = useState(props.fotos);
  const [actual, setActual] = useState(0);
  const [pies, setPies] = useState<Record<string, string>>({});
  /** Mandar la original, sin achicar (como el «HD» de WhatsApp). */
  const [hd, setHd] = useState(false);
  /** The photo being cropped (01/11, like WhatsApp). */
  const [cropping, setCropping] = useState<FotoElegida | null>(null);
  /** The photo being drawn on (José 17/12), over this screen like the crop. */
  const [drawing, setDrawing] = useState<FotoElegida | null>(null);

  // Cada vez que se abre con fotos nuevas, arranca de cero. By the shots, not the array: the camera
  // hands a new list on each render and the caption being typed was wiped (José 13/11).
  const shotsKey = shotsKeyOf(props.fotos);
  useEffect(() => {
    setFotos(props.fotos);
    setActual(0);
    setPies({});
    setHd(false);
    setCropping(null);
    setDrawing(null);
    // The shots, by their key: the list itself is new on every render of the camera.
  }, [shotsKey]);
  const { backRef } = props;
  useEffect(() => {
    if (!backRef) return;
    backRef.current = cropping ? () => setCropping(null) : drawing ? () => setDrawing(null) : null;
    return () => {
      backRef.current = null;
    };
  }, [backRef, cropping, drawing]);

  const vista = fotos[actual];
  // The field shows the caption of the picture in view; what is typed is kept by picture.
  const uri = vista?.uri;
  const caption = useWritingField((text) => uri && setPies((before) => ({ ...before, [uri]: text })));
  const shown = useRef({ pies, write: caption.write });
  shown.current = { pies, write: caption.write };
  useEffect(() => {
    shown.current.write(uri ? (shown.current.pies[uri] ?? '') : '');
  }, [uri, shotsKey]);
  const esVideo = (foto?: FotoElegida) => Boolean(foto?.mimeType?.startsWith('video/'));

  // The cut (or drawn on) photo takes the place of the original and keeps its caption.
  const onCropped = (original: FotoElegida, cropped: FotoElegida) => {
    setCropping(null);
    setDrawing(null);
    if (cropped.uri === original.uri) return;
    setFotos((before) => before.map((photo) => (photo.uri === original.uri ? cropped : photo)));
    setPies(({ [original.uri]: caption, ...rest }) => (caption === undefined ? rest : { ...rest, [cropped.uri]: caption }));
  };

  const quitar = (indice: number) => {
    const resultado = quitarFoto(fotos, indice, actual);
    if (resultado.fotos.length === 0) return props.onCancelar();
    setFotos(resultado.fotos);
    setActual(resultado.actual);
  };

  // Con el teclado abierto el campo del pie sube con él, como en el chat.
  const contenido = (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-black" testID="pantalla-enviar-fotos">
      <View className="flex-row items-center px-3 pb-2" style={{ paddingTop: margenes.cabecera }}>
        <Pressable testID="btn-cancelar-fotos" accessibilityLabel="Cancelar" onPress={props.onCancelar} className="h-11 w-11 items-center justify-center">
          <X size={24} color="white" />
        </Pressable>
        <Text className="flex-1 text-base font-semibold" style={{ color: 'white' }}>
          {sendTitleOf(fotos)}
        </Text>
        {vista && !esVideo(vista) ? (
          <Pressable testID="btn-recortar" accessibilityLabel="Recortar y girar" onPress={() => setCropping(vista)} className="h-11 w-11 items-center justify-center">
            <Crop size={22} color="white" />
          </Pressable>
        ) : null}
        {vista && !esVideo(vista) ? (
          <Pressable testID="btn-dibujar" accessibilityLabel="Dibujar sobre la foto" onPress={() => setDrawing(vista)} className="h-11 w-11 items-center justify-center">
            <Pencil size={22} color="white" />
          </Pressable>
        ) : null}
        <Pressable
          testID="btn-hd"
          accessibilityRole="switch"
          accessibilityState={{ checked: hd }}
          accessibilityLabel={hd ? 'Calidad HD: se manda la original' : 'Calidad estándar: se manda más liviana'}
          onPress={() => setHd((antes) => !antes)}
          className="h-11 min-w-[44px] items-center justify-center px-2"
        >
          <Text
            className="rounded-md border-2 px-1.5 text-[13px] font-bold"
            style={{ color: hd ? colores.primary : 'white', borderColor: hd ? colores.primary : 'white' }}
          >
            HD
          </Text>
        </Pressable>
      </View>

      <View className="flex-1 items-center justify-center">
        {vista ? (
          <StampedPreview seen={vista.seen} width={vista.width} height={vista.height}>
            {esVideo(vista) ? <VideoPreview key={vista.uri} uri={vista.uri} fit="contain" controls /> : <Image source={{ uri: vista.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />}
          </StampedPreview>
        ) : null}
      </View>

      {fotos.length > 1 ? (
        <FlatList
          horizontal
          // With the keyboard up, the first tap already changes the picture.
          keyboardShouldPersistTaps="handled"
          // Sin esto la tira horizontal se estira a todo el alto que sobra y
          // achica la foto principal (visto en el E2E).
          style={{ flexGrow: 0 }}
          data={fotos}
          keyExtractor={(foto) => foto.uri}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}
          renderItem={({ item, index }) => (
            <Pressable
              testID={`miniatura-${index}`}
              onPress={() => setActual(index)}
              style={{ borderWidth: 2, borderColor: index === actual ? colores.primary : 'transparent', borderRadius: 8 }}
            >
              {esVideo(item) ? (
                <View className="h-14 w-14 items-center justify-center rounded-md bg-white/10">
                  <Video size={20} color="white" />
                </View>
              ) : (
                <Image source={{ uri: item.uri }} style={{ width: 56, height: 56, borderRadius: 6 }} contentFit="cover" />
              )}
              <Pressable
                testID={`quitar-foto-${index}`}
                // 24 dp de dibujo, 44 de toque.
                hitSlop={10}
                accessibilityLabel="Sacar esta foto"
                onPress={() => quitar(index)}
                className="absolute -right-2 -top-2 h-6 w-6 items-center justify-center rounded-full bg-black/80"
              >
                <X size={12} color="white" />
              </Pressable>
            </Pressable>
          )}
        />
      ) : null}

      {/* The chat's own bar, over black (José 16/12, `writingBar/`). */}
      <WritingBar bottom={margenes.pie + 8}>
        <WritingPill tone="media">
          <WritingField field={caption} tone="media" testID="input-pie-de-foto" placeholder="Añade un comentario…" />
        </WritingPill>
        <SendButton testID="btn-enviar-fotos" label="Enviar" onPress={() => props.onEnviar(armarEnvioDeFotos(fotos, pies), { hd })} />
      </WritingBar>
      {cropping ? <CropEditor photo={cropping} onCancel={() => setCropping(null)} onDone={(cropped) => onCropped(cropping, cropped)} /> : null}
      {drawing ? <DrawEditor photo={drawing} onCancel={() => setDrawing(null)} onDone={(drawn) => onCropped(drawing, drawn)} /> : null}
    </KeyboardAvoidingView>
  );
  if (props.embebido) return props.fotos.length > 0 ? <View className="absolute inset-0">{contenido}</View> : null;
  return (
    // Fundido y no deslizamiento (20/10): desde la cámara, la foto aparece en el acto.
    <Modal visible={props.fotos.length > 0} animationType="fade" onRequestClose={() => (cropping ? setCropping(null) : drawing ? setDrawing(null) : props.onCancelar())}>
      {contenido}
    </Modal>
  );
}
