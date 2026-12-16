import { useState } from 'react';
import { CHECKLIST_SEGMENT_LABELS, pendingTasks, type ChecklistSegment } from '@lilachat/shared';
import { WorkPlanWeb, type WorkPlanWebState } from './WorkPlanWeb';
import { PendingWeb, type OpenTask } from './WorkListsWeb';
import { FilterChip } from '../../spaces/clients/ClientTabPartsWeb';

const SEGMENTS: ChecklistSegment[] = ['pending', 'plan'];

/**
 * «Checklist» on a phone (José 19/11, design cc-06): «Pendientes · Plan» in one segmented control,
 * the open tasks first. «Pendientes» stops being a tab of its own there.
 */
export function ChecklistSegmentsWeb(props: { plan: WorkPlanWebState; /** Who runs the plan (cc-06: the rows' box and camera). */ admin: boolean; onOpenTask: (task: OpenTask) => void; onChanged: () => void }) {
  const [segment, setSegment] = useState<ChecklistSegment>('pending');
  const open = pendingTasks(props.plan.stages ?? [], new Date()).length;
  const summary = props.plan.summary;
  const counts: Record<ChecklistSegment, string> = { pending: String(open), plan: summary?.total ? `${summary.done}/${summary.total}` : '' };
  return (
    <div data-testid="checklist-segmentos" className="flex min-h-0 flex-1 flex-col bg-chat-bg">
      {/* One UI (prototype `.filters .fc`): the two segments as chips on the chat's background. */}
      <div role="tablist" aria-label="Checklist" className="flex shrink-0 gap-2 px-3 pb-1.5 pt-2">
        {SEGMENTS.map((key) => <FilterChip key={key} role="tab" testId={`checklist-segmento-${key}`} label={CHECKLIST_SEGMENT_LABELS[key]} count={counts[key]} on={segment === key} onClick={() => setSegment(key)} />)}
      </div>
      {segment === 'pending' ? <PendingWeb stages={props.plan.stages ?? []} admin={props.admin} onOpen={props.onOpenTask} onChanged={props.onChanged} /> : <WorkPlanWeb plan={props.plan} onOpenTask={props.onOpenTask} />}
    </div>
  );
}
