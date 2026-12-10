import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Camera, FileText, Images, Play, X, type LucideIcon } from 'lucide-react-native';
import { MAX_DEBT_PROOFS } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { reportarError } from '../../ui/reportarError';
import { ChatCamera } from '../camara/CamaraDelChat';
import { armarEnvioDeFotos } from '../envioDeFotos';
import { pickDocuments, pickGalleryMedia } from '../useAdjuntosDelChat';
import { addProofFiles, type ProofFile } from './debtForm';
import { ErrorText, FIELD_BOX } from './DebtFields';

const THUMB = 56;

/** A message of the chat already picked as proof (its long press). */
export type PickedMessage = { seq: number; name: string; thumb?: string };

/**
 * «Comprobante»: the chat's own camera, the gallery and the phone's files. What
 * is picked waits here until the movement is saved; then it goes by the chat's
 * file queue.
 */
export function ProofField(props: { files: readonly ProofFile[]; picked?: readonly PickedMessage[]; onFiles: (files: ProofFile[]) => void; onRemovePicked?: (seq: number) => void }) {
  const picked = props.picked ?? [];
  const [cameraOpen, setCameraOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const add = (files: readonly ProofFile[]) => {
    const next = addProofFiles(props.files, files, picked.length);
    setProblem(next.length < props.files.length + files.length && next.length + picked.length >= MAX_DEBT_PROOFS ? `Máximo ${MAX_DEBT_PROOFS} archivos.` : '');
    props.onFiles(next);
  };
  const pick = (choose: () => Promise<readonly ProofFile[]>) => () => {
    choose().then((files) => (files.length ? add(files) : undefined), (error: unknown) => {
      reportarError('debts.pick', error);
      setProblem('No se pudo abrir. Inténtalo otra vez.');
    });
  };
  const fromGallery = pick(async () => armarEnvioDeFotos(await pickGalleryMedia(), {}));
  return (
    <View>
      <Text className="mb-2 text-[14px] font-medium text-on-surface-variant">Comprobante</Text>
      <View className="flex-row gap-2">
        <Source testID="deuda-comprobante-camara" label="Cámara" Icon={Camera} onPress={() => setCameraOpen(true)} />
        <Source testID="deuda-comprobante-galeria" label="Galería" Icon={Images} onPress={fromGallery} />
        <Source testID="deuda-comprobante-archivo" label="Archivo" Icon={FileText} onPress={pick(pickDocuments)} />
      </View>
      {picked.length + props.files.length ? (
        <View className="mt-3 flex-row flex-wrap gap-3">
          {picked.map((one) => <Chosen key={one.seq} testID={`deuda-elegido-${one.seq}`} name={one.name} thumb={one.thumb} onRemove={() => props.onRemovePicked?.(one.seq)} />)}
          {props.files.map((file, index) => (
            <Chosen key={file.uri} testID={`deuda-archivo-${index}`} name={file.fileName} thumb={file.mimeType.startsWith('image/') ? file.uri : undefined} video={file.mimeType.startsWith('video/')} onRemove={() => props.onFiles(props.files.filter((one) => one.uri !== file.uri))} />
          ))}
        </View>
      ) : null}
      <ErrorText testID="deuda-error-comprobante" text={problem} />
      <ChatCamera visible={cameraOpen} nombreDelChat="Comprobante" onEnviar={(shots, options) => add(shots.map((shot) => ({ ...shot, hd: options.hd })))} onGaleria={() => { setCameraOpen(false); fromGallery(); }} onCerrar={() => setCameraOpen(false)} />
    </View>
  );
}

function Source(props: { testID: string; label: string; Icon: LucideIcon; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={`Comprobante: ${props.label}`} onPress={props.onPress} className={`min-h-[56px] flex-1 items-center justify-center gap-1 py-2 ${FIELD_BOX}`}>
      <props.Icon size={20} color={colors['on-surface-variant']} />
      <Text className="text-[14px] text-on-surface" numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

function Chosen(props: { testID: string; name: string; thumb?: string; video?: boolean; onRemove: () => void }) {
  const colors = useColores();
  const Icon = props.video ? Play : FileText;
  return (
    <View testID={props.testID} className="items-center" style={{ width: THUMB + 16 }}>
      <View style={{ width: THUMB, height: THUMB }} className="items-center justify-center overflow-hidden rounded-thumb border border-outline/25 bg-primary/10">
        {props.thumb ? <Image source={{ uri: props.thumb }} style={{ width: THUMB, height: THUMB }} contentFit="cover" /> : <Icon size={22} color={colors.primary} />}
      </View>
      <Text className="mt-1 text-[12px] text-on-surface-variant" numberOfLines={1} ellipsizeMode="middle">{props.name}</Text>
      {/* 24 dp drawn, 48 to touch. */}
      <Pressable testID={`${props.testID}-quitar`} accessibilityLabel={`Quitar ${props.name}`} hitSlop={12} onPress={props.onRemove} className="absolute -top-2 right-0 h-6 w-6 items-center justify-center rounded-full bg-on-surface-variant">
        <X size={12} color={colors.surface} />
      </Pressable>
    </View>
  );
}
