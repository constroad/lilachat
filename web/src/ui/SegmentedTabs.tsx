export type Segment<K extends string> = { key: K; label: string; count?: number; testId: string };

/**
 * The prototype's `.seg`: a white pill with the choices, the active one tinted.
 * Each is drawn 36 high and answers on 44. `inCard`: inside a card, on the ground's color.
 */
export function SegmentedTabs<K extends string>(props: { segments: readonly Segment<K>[]; active: K; onChange: (key: K) => void; testId?: string; inCard?: boolean }) {
  return (
    <div role="tablist" data-testid={props.testId} className={`flex gap-1 rounded-[18px] p-1 ${props.inCard ? 'bg-background' : 'bg-surface'}`}>
      {props.segments.map((segment) => {
        const active = segment.key === props.active;
        return (
          <button
            key={segment.key}
            type="button"
            role="tab"
            data-testid={segment.testId}
            aria-selected={active}
            onClick={() => props.onChange(segment.key)}
            className={`relative h-9 min-w-0 flex-1 rounded-[14px] px-1 text-[13px] font-bold before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${active ? 'bg-primary/10 text-primary dark:bg-primary/[0.14]' : 'hover:text-primary'}`}
          >
            <span className="block truncate">
              {segment.label}
              {segment.count ? <span className="tabular-nums opacity-80"> {segment.count}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
