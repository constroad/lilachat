import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Camera, FileText, Images, Paperclip, Play, X, type LucideIcon } from 'lucide-react-native';
import { MAX_DEBT_PROOFS } from '@lilachat/shared';
import { FormCard, FormError, FormRow, RowCircle } from '../../ui/form/FormCard';
import { useColores } from '../../ui/tema';
import { reportarError } from '../../ui/reportarError';
import { ChatCamera } from '../camara/CamaraDelChat';
import { armarEnvioDeFotos } from '../envioDeFotos';
import { pickDocuments, pickGalleryMedia } from '../useAdjuntosDelChat';
import { addProofFiles, filesLabel, type ProofFile } from './debtForm';

const THUMB = { width: 36, height: 36 };

/** A message of the chat already picked as proof (its long press). */
export type PickedMessage = { seq: number; name: string; thumb?: string };

type ProofFieldProps = {
  /** `card`: the three sources in a card of their own. `row`: one row of the sheet, which opens them. */
  look: 'card' | 'row';
  files: readonly ProofFile[];
  picked?: readonly PickedMessage[];
  onFiles: (files: ProofFile[]) => void;
  onRemovePicked?: (seq: number) => void;
};

/** The chat's own camera, the gallery and the phone's files, up to the limit. */
function usePicking({ files, picked = [], onFiles }: ProofFieldProps, onAdded: () => void) {
  const [problem, setProblem] = useState('');
  const add = (added: readonly ProofFile[]) => {
    const next = addProofFiles(files, added, picked.length);
    const full = next.length < files.length + added.length && next.length + picked.length >= MAX_DEBT_PROOFS;
    setProblem(full ? `Máximo ${MAX_DEBT_PROOFS} archivos.` : '');
    onFiles(next);
    onAdded();
  };
  const pick = (choose: () => Promise<readonly ProofFile[]>) => () => {
    choose().then((chosen) => (chosen.length ? add(chosen) : undefined), (error: unknown) => {
      reportarError('debts.pick', error);
      setProblem('No se pudo abrir. Inténtalo otra vez.');
    });
  };
  return { problem, add, fromGallery: pick(async () => armarEnvioDeFotos(await pickGalleryMedia(), {})), fromFiles: pick(pickDocuments) };
}

/**
 * «Comprobante». What is picked waits here until the movement is saved; then it
 * goes by the chat's file queue.
 */
export function ProofField(props: ProofFieldProps) {
  const { look, files, picked = [] } = props;
  const [open, setOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const { problem, add, fromGallery, fromFiles } = usePicking(props, () => setOpen(false));
  const sources = (
    <View key="sources" className="flex-row px-1 py-2">
      <Source testID="deuda-comprobante-camara" label="Cámara" Icon={Camera} onPress={() => setCameraOpen(true)} />
      <Source testID="deuda-comprobante-galeria" label="Galería" Icon={Images} onPress={fromGallery} />
      <Source testID="deuda-comprobante-archivo" label="Archivo" Icon={FileText} onPress={fromFiles} />
    </View>
  );
  const chosen = [
    ...picked.map((one) => <Chosen key={one.seq} testID={`deuda-elegido-${one.seq}`} name={one.name} thumb={one.thumb} onRemove={() => props.onRemovePicked?.(one.seq)} />),
    ...files.map((file, index) => (
      <Chosen key={file.uri} testID={`deuda-archivo-${index}`} name={file.fileName} thumb={file.mimeType.startsWith('image/') ? file.uri : undefined} video={file.mimeType.startsWith('video/')} onRemove={() => props.onFiles(files.filter((one) => one.uri !== file.uri))} />
    )),
  ];
  const error = <FormError testID="deuda-error-comprobante" text={problem} />;
  const camera = <ChatCamera visible={cameraOpen} nombreDelChat="Comprobante" onEnviar={(shots, options) => add(shots.map((shot) => ({ ...shot, hd: options.hd })))} onGaleria={() => { setCameraOpen(false); fromGallery(); }} onCerrar={() => setCameraOpen(false)} />;
  if (look === 'card') return <View className="gap-1.5"><FormCard>{sources}{chosen}</FormCard>{error}{camera}</View>;
  return (
    <FormRow testID="deuda-comprobante" Icon={Paperclip} title="Comprobante" value={filesLabel(chosen.length) || 'Agregar'} expanded={open} onPress={() => setOpen((shown) => !shown)}>
      {open ? sources : null}
      {chosen}
      {problem ? <View className="px-3 pb-3">{error}</View> : null}
      {camera}
    </FormRow>
  );
}

function Source(props: { testID: string; label: string; Icon: LucideIcon; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={`Comprobante: ${props.label}`} onPress={props.onPress} android_ripple={{ color: colors.outline, borderless: true }} className="min-h-[72px] flex-1 items-center justify-center gap-1.5">
      <RowCircle Icon={props.Icon} />
      <Text className="text-[13px] font-bold text-on-surface" numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

function Chosen(props: { testID: string; name: string; thumb?: string; video?: boolean; onRemove: () => void }) {
  const colors = useColores();
  const remove = (
    <Pressable testID={`${props.testID}-quitar`} accessibilityRole="button" accessibilityLabel={`Quitar ${props.name}`} onPress={props.onRemove} className="-mr-2 h-11 w-11 items-center justify-center rounded-full">
      <X size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
  const leading = props.thumb ? <Image source={{ uri: props.thumb }} style={[THUMB, { borderRadius: 10 }]} contentFit="cover" /> : <RowCircle Icon={props.video ? Play : FileText} />;
  return <FormRow testID={props.testID} leading={leading} title={props.name} titleLines={1} right={remove} />;
}
