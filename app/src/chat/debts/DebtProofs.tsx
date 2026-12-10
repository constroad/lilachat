import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { FileText, ImageIcon, Play } from 'lucide-react-native';
import type { DebtProof } from '@lilachat/shared';
import { useFileViewer } from '../../spaces/clients/useFileViewer';
import { useColores } from '../../ui/tema';
import { debtProofFile, isPdfProof } from './debtLabels';

const THUMB = 56;

type Opening = { proof: DebtProof; asked: number };

/** The app's viewers for a movement's proofs: photos and videos among their siblings, a PDF inside the app, the rest with the phone's app. */
function ProofViewer(props: { opening: Opening; proofs: readonly DebtProof[]; when: string }) {
  const { open, viewer, notice } = useFileViewer();
  const { opening, proofs, when } = props;
  useEffect(() => {
    open(debtProofFile(opening.proof, when), proofs.map((one) => debtProofFile(one, when)));
    // Only a new tap opens it again.
  }, [opening]);
  return (
    <>
      {viewer}
      {notice ? <Text accessibilityLiveRegion="polite" className="mt-1 text-[13px] text-error">{notice}</Text> : null}
    </>
  );
}

/** A movement's proofs: photos and videos as thumbnails, each document in its row. A tap opens them. */
export function DebtProofs(props: { proofs: readonly DebtProof[]; when: string; onLongPress?: () => void }) {
  const { proofs, when, onLongPress } = props;
  const [opening, setOpening] = useState<Opening | null>(null);
  const open = (proof: DebtProof) => setOpening((before) => ({ proof, asked: (before?.asked ?? 0) + 1 }));
  const pictures = proofs.filter((proof) => proof.kind !== 'file');
  const documents = proofs.filter((proof) => proof.kind === 'file');
  if (proofs.length === 0) return null;
  return (
    <View className="gap-2">
      {pictures.length ? (
        <View className="flex-row flex-wrap gap-2">
          {pictures.map((proof) => <ProofThumb key={proof.seq} proof={proof} onPress={() => open(proof)} onLongPress={onLongPress} />)}
        </View>
      ) : null}
      {documents.map((proof) => <ProofDocument key={proof.seq} proof={proof} onPress={() => open(proof)} onLongPress={onLongPress} />)}
      {opening ? <ProofViewer opening={opening} proofs={proofs} when={when} /> : null}
    </View>
  );
}

type ProofProps = { proof: DebtProof; onPress: () => void; onLongPress?: () => void };

function ProofThumb({ proof, onPress, onLongPress }: ProofProps) {
  const colors = useColores();
  const source = proof.thumbUrl ?? (proof.kind === 'image' ? proof.url : undefined);
  return (
    <Pressable testID={`comprobante-${proof.seq}`} accessibilityRole="button" accessibilityLabel={`Abrir ${proof.name}`} onPress={onPress} onLongPress={onLongPress} delayLongPress={350} style={{ width: THUMB, height: THUMB }} className="items-center justify-center overflow-hidden rounded-thumb border border-outline/25 bg-primary/10">
      {source ? <Image source={{ uri: source }} recyclingKey={source} style={{ width: THUMB, height: THUMB }} contentFit="cover" /> : <ImageIcon size={22} color={colors.primary} />}
      {proof.kind === 'video' ? <View className="absolute h-7 w-7 items-center justify-center rounded-full bg-primary"><Play size={14} color={colors['on-primary']} /></View> : null}
    </Pressable>
  );
}

function ProofDocument({ proof, onPress, onLongPress }: ProofProps) {
  const colors = useColores();
  return (
    <Pressable testID={`comprobante-${proof.seq}`} accessibilityRole="button" accessibilityLabel={`Abrir ${proof.name}`} onPress={onPress} onLongPress={onLongPress} delayLongPress={350} className="min-h-[56px] flex-row items-center gap-3 rounded-card border border-outline/20 bg-primary/[0.06] px-3 py-2">
      <View className="h-9 w-9 items-center justify-center rounded-thumb border border-outline/20 bg-surface"><FileText size={18} color={colors.primary} /></View>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-semibold text-on-surface" numberOfLines={1} ellipsizeMode="middle">{proof.name}</Text>
        <Text className="text-[13px] text-on-surface-variant">{isPdfProof(proof) ? 'Documento PDF' : 'Archivo'}</Text>
      </View>
    </Pressable>
  );
}
