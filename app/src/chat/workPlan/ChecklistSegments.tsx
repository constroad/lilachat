import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { FilterChip } from '../../spaces/clients/ClientTabParts';
import { CHECKLIST_SEGMENT_LABELS, type ChecklistSegment } from '@lilachat/shared';

const SEGMENTS: ChecklistSegment[] = ['pending', 'plan'];

/**
 * «Checklist» on a phone (José 19/11, design cc-06): «Pendientes · Plan» in one segmented control,
 * the open tasks first. «Pendientes» stops being a tab of its own there.
 */
export function ChecklistSegments(props: { counts: Record<ChecklistSegment, string>; pending: ReactNode; plan: ReactNode }) {
  const [segment, setSegment] = useState<ChecklistSegment>('pending');
  return (
    <View testID="checklist-segmentos" className="flex-1">
      {/* One UI (prototype `.filters .fc`): the two segments as chips on the chat's background. */}
      <View accessibilityRole="tablist" className="flex-row gap-2 px-3 pb-1.5 pt-2">
        {SEGMENTS.map((key) => <FilterChip key={key} testID={`checklist-segmento-${key}`} role="tab" label={CHECKLIST_SEGMENT_LABELS[key]} {...(props.counts[key] ? { countText: props.counts[key] } : {})} on={segment === key} onPress={() => setSegment(key)} />)}
      </View>
      <View className="flex-1">{segment === 'pending' ? props.pending : props.plan}</View>
    </View>
  );
}
