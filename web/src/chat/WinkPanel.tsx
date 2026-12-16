import { useMemo, useState } from 'react';
import { Play, Send, Vibrate } from 'lucide-react';
import { winkPanelGroups, type Wink, type WinkId } from '@lilachat/shared';
import { replayWink } from './nudge';
import { WinkCharacter } from './WinkCharacter';
import { riseOf } from './stickers/panelMotion';

/** The local preview has no message yet: any fixed seed. */
const PREVIEW_SEED = 0;

/**
 * The «Guiños» tab of the emoji panel (design `m-02-guinos-panel`, desktop):
 * clicking a wink previews it over the window and shows «Enviar» under its
 * name. Three groups (José, 21/10): the full-body characters, the
 * construction ones and the first emoji winks; in season its winks go
 * first (pending 73).
 */
export function WinkPanel({ recipient, onSend, onNudge }: { recipient: string; onSend: (wink: WinkId) => void; onNudge?: () => void }) {
  const [selected, setSelected] = useState<WinkId | null>(null);
  const groups = useMemo(() => winkPanelGroups(new Date()), []);
  const pick = (wink: WinkId) => {
    setSelected(wink);
    replayWink(PREVIEW_SEED, wink);
  };
  return (
    <div data-testid="panel-guinos" className="oneui-stk-fill max-h-[360px] overflow-y-auto p-1">
      <div className="mb-3 flex items-end gap-3 px-1">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-on-surface-variant">Una animación a pantalla completa para {recipient}</p>
        </div>
        {selected ? (
          <button type="button" data-testid="guino-vista-previa" onClick={() => replayWink(PREVIEW_SEED, selected)} className="flex h-[34px] items-center gap-1.5 rounded-full border border-outline/25 px-[13px] text-[13px] font-bold hover:bg-surface">
            <Play size={14} className="text-primary" /> Vista previa
          </button>
        ) : null}
      </div>
      {onNudge ? (
        <button type="button" data-testid="panel-zumbido" onClick={onNudge} className="mb-4 flex min-h-[56px] w-full items-center gap-3.5 rounded-[22px] bg-surface px-4 text-left transition-transform hover:bg-primary/5 active:scale-[.975]">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary"><Vibrate size={20} /></span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold">Zumbido</span>
            <span className="block truncate text-[12px] text-on-surface-variant">Sacude la pantalla de {recipient}</span>
          </span>
        </button>
      ) : null}
      {groups.map(({ key, title, winks }, groupIndex) => (
        <div key={key} data-testid={`grupo-guinos-${key}`} className="mb-4">
          <p className="mb-2 px-1 text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">{title}</p>
          {/* One UI (José 15/12, prototype `.stk`): a grid of four; the first group's tiles rise when the tab opens. */}
          <div className="grid grid-cols-4 gap-2.5">
            {winks.map((wink, index) => (
              <WinkTile key={wink.id} wink={wink} order={groupIndex === 0 ? index : -1} active={wink.id === selected} onPick={() => pick(wink.id)} onSend={() => onSend(wink.id)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function WinkTile({ wink, order, active, onPick, onSend }: { wink: Wink; order: number; active: boolean; onPick: () => void; onSend: () => void }) {
  const rise = riseOf(order);
  return (
    <div style={rise.style} className={`flex flex-col items-center rounded-[18px] border-2 bg-surface px-1 py-2.5 ${active ? 'border-primary' : 'border-transparent'} ${rise.className}`}>
      <button type="button" data-testid={`guino-${wink.id}`} onClick={onPick} className="flex w-full flex-col items-center transition-transform active:scale-[.975]">
        <span className="grid h-14 w-14 place-items-center overflow-hidden rounded-full">
          {wink.kind === 'character' ? <WinkCharacter wink={wink} size={46} /> : <span className="text-[36px] leading-none">{wink.hero}</span>}
        </span>
        <span className="mt-1 line-clamp-2 min-h-[30px] text-center text-[12px] font-semibold leading-[15px]">{wink.name}</span>
      </button>
      {active ? (
        <button type="button" data-testid={`enviar-guino-${wink.id}`} onClick={onSend} className="mt-1.5 flex h-9 w-full items-center justify-center gap-1 rounded-full bg-primary text-[13px] font-bold text-on-primary">
          <Send size={14} /> Enviar
        </button>
      ) : null}
    </div>
  );
}
