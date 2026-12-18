import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import { Overlay } from '../../ui/Overlay';
import { BotBlocksView } from './BotBlocksView';
import { tankDeltaTrend, tankPercent, type TankItem } from '@lilachat/shared';
import { TONE } from './tones';
import { AfterFill, LiveTankLiquid, type LiveEntry } from './LiveFill';
import { useLiveEntry } from './liveCard';

const BODY = { width: 44, height: 76 };
const FILL: Record<TankItem['tone'], string> = { ok: 'fill-en-linea', warn: 'fill-warning', error: 'fill-error', info: 'fill-primary', neutral: 'fill-primary' };

/** A tank drawn, not photographed (José, 23/10): the cylinder, its liquid at the real level and the dashed minimum. */
function TankDrawing({ tank, scale = 1, entry }: { tank: TankItem; scale?: number; entry: LiveEntry }) {
  const width = BODY.width * scale;
  const height = BODY.height * scale;
  const lid = 5 * scale;
  const minY = tank.min !== undefined ? height - tank.min * height : null;
  return (
    <svg width={width + 2} height={height + lid * 2 + 2} viewBox={`-1 ${-lid - 1} ${width + 2} ${height + lid * 2 + 2}`} role="img" aria-label={`${tank.name}: ${Math.round(tank.level * 100)} %`} className="shrink-0">
      <rect x={0} y={0} width={width} height={height} rx={4 * scale} className="fill-surface-variant stroke-outline" strokeWidth={1} />
      <LiveTankLiquid name={tank.name} level={tank.level} width={width} height={height} radius={3 * scale} entry={entry} paint={tank.color ? { fill: tank.color } : { className: FILL[tank.tone] }} />
      <ellipse cx={width / 2} cy={0} rx={width / 2} ry={lid} className="fill-surface stroke-outline" strokeWidth={1} />
      {minY !== null ? <line x1={-1} x2={width + 1} y1={minY} y2={minY} className="stroke-error" strokeWidth={1} strokeDasharray="3 3" /> : null}
    </svg>
  );
}

/** What changed since the last reading, at a glance (José, 04/11: «casi pasa desapercibido»): arrow, accent and a size of its own. */
function TankDelta({ delta, big }: { delta: string; big: boolean }) {
  const trend = tankDeltaTrend(delta);
  const Arrow = trend === 'up' ? ArrowUp : ArrowDown;
  return (
    <span data-testid="tanque-delta" className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-1 font-bold tabular-nums ${big ? 'text-[16px]' : 'text-[13px]'} ${TONE.info.soft} ${TONE.info.text}`}>
      {trend ? <Arrow size={big ? 17 : 14} strokeWidth={2.5} aria-hidden /> : null}
      {delta}
    </span>
  );
}

function TankFacts({ tank, big, entry }: { tank: TankItem; big: boolean; entry: LiveEntry }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="break-words text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{tank.name}</p>
      <p className={`${big ? 'text-[26px]' : 'text-[15px]'} font-bold tabular-nums ${tank.tone === 'error' ? 'text-error' : ''}`}>{tank.value}</p>
      {/* The fill and the verdict, like design r155 and Portal's WhatsApp report (José, 24/10). */}
      <p className="break-words text-[12px] tabular-nums text-on-surface-variant">{tank.sub ? `${tank.sub} · ${tankPercent(tank.level)}` : tankPercent(tank.level)}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
      {/* The verdict fades in once the liquid got to its level (José 18/12). */}
      {tank.status ? <AfterFill entry={entry}><span data-testid="tanque-estado" className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${TONE[tank.tone].soft} ${TONE[tank.tone].text}`}>{tank.status}</span></AfterFill> : null}
      {tank.delta ? <TankDelta delta={tank.delta} big={big} /> : null}
      </div>
    </div>
  );
}

export function BlockTank({ items }: { items: TankItem[] }) {
  const [open, setOpen] = useState<TankItem | null>(null);
  const sheet = open?.detail
    ? createPortal(<Overlay title={open.detail.title} onClose={() => setOpen(null)} wide><div data-testid="detalle-tanque" className="space-y-3"><BotBlocksView blocks={open.detail.blocks} detail /></div></Overlay>, document.body)
    : null;
  if (items.length === 1) return <OneTank tank={items[0]!} onOpen={setOpen} sheet={sheet} />;
  return (
    <div data-testid="bloque-tanques" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,124px),1fr))] gap-2">
      {items.map((tank) => <GridTank key={tank.name} tank={tank} onOpen={setOpen} />)}
      {sheet}
    </div>
  );
}

/** The one tank, big: it fills from empty the first time its card appears (José 18/12). */
function OneTank({ tank, onOpen, sheet }: { tank: TankItem; onOpen: (tank: TankItem) => void; sheet: ReactNode }) {
  const entry = useLiveEntry(`tank:${tank.name}`);
  return (
    <>
      <button type="button" data-testid="bloque-tanque" disabled={!tank.detail} onClick={() => onOpen(tank)} className="flex w-full items-center gap-3 rounded-xl text-left enabled:hover:bg-background">
        <TankDrawing tank={tank} entry={entry} />
        <TankFacts tank={tank} big entry={entry} />
        {tank.detail ? <ChevronRight size={18} className="shrink-0 text-on-surface-variant" /> : null}
      </button>
      {sheet}
    </>
  );
}

/** A tank of the grid; the tanks of a card fill one after the other. */
function GridTank({ tank, onOpen }: { tank: TankItem; onOpen: (tank: TankItem) => void }) {
  const entry = useLiveEntry(`tank:${tank.name}`);
  return (
    <button type="button" data-testid={`tanque-${tank.name}`} disabled={!tank.detail} onClick={() => onOpen(tank)} className={`flex items-center gap-2 rounded-xl border px-2 py-2 text-left enabled:hover:bg-background ${tank.tone === 'error' ? TONE.error.soft : 'border-outline/15'}`}>
      <TankDrawing tank={tank} scale={0.6} entry={entry} />
      <TankFacts tank={tank} big={false} entry={entry} />
    </button>
  );
}
