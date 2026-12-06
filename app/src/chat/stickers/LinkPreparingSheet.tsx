import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { AlertCircle, Check, Link2 } from 'lucide-react-native';
import type { StickerLinkJobView } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';
import { formatMinutes, linkCardLine, preparingSteps, type PreparingStep } from './stickerLinkFlow';

const THUMB = { width: 112, height: 64 };

/**
 * «Preparando» (José 06/12, design sl-04): the link's card and three steps
 * (read, light preview with its %, filmstrip). An error is ONE line here, not
 * another screen. Back or the backdrop hides it and the work goes on; the trim
 * opens by itself when it is ready.
 */
export function LinkPreparingSheet(props: { visible: boolean; label: string; job: StickerLinkJobView | null; error: string | null; onHide: () => void; onCancel: () => void }) {
  const colors = useColores();
  return (
    <Sheet visible={props.visible} onClose={props.onHide} onBack={props.onHide} testID="hoja-sticker-enlace" className="gap-5 px-5 pt-2">
      <View className="gap-1">
        <Text className="text-[12px] font-bold uppercase tracking-[1.5px] text-primary">Sticker con sonido</Text>
        <Text className="text-[26px] font-bold text-on-surface">Desde un enlace</Text>
      </View>
      <LinkCard job={props.job} label={props.label} />
      <View>
        {preparingSteps(props.job).map((step, index) => (
          <StepRow key={step.key} step={step} last={index === 2} dimmed={props.error !== null} />
        ))}
      </View>
      {props.error ? (
        <View testID="error-sticker-enlace" accessibilityLiveRegion="polite" className="flex-row items-start gap-2 rounded-xl bg-error/10 px-3 py-3">
          <AlertCircle size={18} color={colors.error} />
          <Text className="flex-1 text-[15px] leading-[21px] text-error">{props.error}</Text>
        </View>
      ) : (
        <Text className="text-[15px] leading-[21px] text-on-surface-variant">Tarda unos segundos. Puedes seguir en el chat: te avisamos cuando esté listo.</Text>
      )}
      <Pressable testID="cancelar-sticker-enlace" onPress={props.onCancel} className="min-h-[52px] items-center justify-center rounded-2xl border border-outline/25 bg-surface">
        <Text className="text-[16px] font-semibold text-on-surface">{props.error ? 'Cerrar' : 'Cancelar'}</Text>
      </Pressable>
    </Sheet>
  );
}

/** The video being prepared: its picture with the length, title and «author · length». */
function LinkCard(props: { job: StickerLinkJobView | null; label: string }) {
  const colors = useColores();
  const job = props.job;
  return (
    <View testID="tarjeta-sticker-enlace" className="flex-row items-center gap-3 rounded-2xl border border-outline/20 bg-surface p-3">
      <View className="overflow-hidden rounded-xl bg-primary/10" style={THUMB}>
        {job?.thumbnail ? <Image source={{ uri: job.thumbnail }} style={THUMB} contentFit="cover" recyclingKey={job.thumbnail} /> : <View className="flex-1 items-center justify-center"><Link2 size={22} color={colors.primary} /></View>}
        {job?.totalMs ? (
          <View className="absolute bottom-1 right-1 rounded-md bg-black/75 px-1.5 py-0.5">
            <Text className="text-[12px] font-semibold text-white" style={{ fontVariant: ['tabular-nums'] }}>{formatMinutes(job.totalMs)}</Text>
          </View>
        ) : null}
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        {job?.title ? <Text numberOfLines={2} className="text-[16px] font-bold text-on-surface">{job.title}</Text> : <View className="h-4 w-4/5 rounded bg-surface-variant" />}
        <Text numberOfLines={1} className="text-[14px] text-on-surface-variant">{linkCardLine(job, props.label)}</Text>
      </View>
    </View>
  );
}

function StepRow(props: { step: PreparingStep; last: boolean; dimmed: boolean }) {
  const colors = useColores();
  const { step } = props;
  const active = step.status === 'active' && !props.dimmed;
  return (
    <View testID={`paso-sticker-enlace-${step.key}`} className={`gap-2 py-3.5 ${props.last ? '' : 'border-b border-outline/15'}`}>
      <View className="flex-row items-center justify-between gap-3">
        <Text className={`flex-1 text-[16px] ${active ? 'font-semibold text-on-surface' : step.status === 'done' ? 'text-on-surface' : 'text-on-surface-variant'}`}>{step.label}</Text>
        {step.status === 'done' ? <Check size={20} color={colors.primary} /> : null}
        {active && step.percent !== null ? <Text className="text-[16px] font-bold text-primary" style={{ fontVariant: ['tabular-nums'] }}>{step.percent} %</Text> : null}
        {step.status === 'pending' ? <Text className="text-[14px] text-on-surface-variant">Pendiente</Text> : null}
      </View>
      {active && step.percent !== null ? (
        <View className="h-1.5 overflow-hidden rounded-full bg-surface-variant">
          <View className="h-full rounded-full bg-primary" style={{ width: `${step.percent}%` }} />
        </View>
      ) : null}
    </View>
  );
}
