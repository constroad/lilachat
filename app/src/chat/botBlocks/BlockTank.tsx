import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react-native';
import Svg, { Ellipse, Line, Rect } from 'react-native-svg';
import { tankDeltaTrend, tankPercent, type TankItem } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TONE_CLASS, TONE_COLOR } from './tones';
import { PantallaEnModal } from '../../ui/PantallaEnModal';
import { BotBlocksView } from './BotBlocksView';
import { AfterFill, LiveTankLiquid, type LiveEntry } from './LiveFill';
import { useLiveEntry } from './liveCard';

const STILL: LiveEntry = { key: null, delay: null };

const BODY = { width: 44, height: 76 };

/** A tank drawn, not photographed (José, 23/10): the cylinder, its liquid at the real level and the dashed minimum. */
export function TankDrawing({ tank, scale = 1, entry = STILL }: { tank: TankItem; scale?: number; entry?: LiveEntry }) {
  const colors = useColores();
  const width = BODY.width * scale;
  const height = BODY.height * scale;
  const minY = tank.min !== undefined ? height - tank.min * height : null;
  const lid = 5 * scale;
  return (
    <Svg width={width + 2} height={height + lid * 2 + 2} viewBox={`-1 ${-lid - 1} ${width + 2} ${height + lid * 2 + 2}`}>
      <Rect x={0} y={0} width={width} height={height} rx={4 * scale} fill={colors['surface-variant']} stroke={colors.outline} strokeWidth={1} />
      <LiveTankLiquid name={tank.name} level={tank.level} width={width} height={height} radius={3 * scale} entry={entry} color={tank.color ?? colors[TONE_COLOR[tank.tone === 'neutral' ? 'info' : tank.tone]]} />
      <Ellipse cx={width / 2} cy={0} rx={width / 2} ry={lid} fill={colors.surface} stroke={colors.outline} strokeWidth={1} />
      {minY !== null ? <Line x1={-1} x2={width + 1} y1={minY} y2={minY} stroke={colors.error} strokeWidth={1} strokeDasharray="3 3" /> : null}
    </Svg>
  );
}

/** What changed since the last reading, at a glance (José, 04/11: «casi pasa desapercibido»): arrow, accent and a size of its own. */
function TankDelta({ delta, big }: { delta: string; big: boolean }) {
  const colors = useColores();
  const trend = tankDeltaTrend(delta);
  const Arrow = trend === 'up' ? ArrowUp : ArrowDown;
  return (
    <View testID="tanque-delta" className={`mt-1.5 flex-row items-center gap-1 self-start rounded-lg border px-2 py-1 ${TONE_CLASS.info.soft}`}>
      {trend ? <Arrow size={big ? 17 : 14} strokeWidth={2.5} color={colors.primary} /> : null}
      <Text className={`shrink ${big ? 'text-[16px]' : 'text-[13px]'} font-bold ${TONE_CLASS.info.text}`} style={{ fontVariant: ['tabular-nums'] }}>{delta}</Text>
    </View>
  );
}

function TankFacts({ tank, big, entry }: { tank: TankItem; big: boolean; entry: LiveEntry }) {
  return (
    <View className="min-w-0 flex-1">
      <Text className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{tank.name}</Text>
      <Text className={`${big ? 'text-[26px]' : 'text-[15px]'} font-bold ${tank.tone === 'error' ? 'text-error' : 'text-on-surface'}`} style={{ fontVariant: ['tabular-nums'] }}>{tank.value}</Text>
      {/* The fill and the verdict, like design r155 and Portal's WhatsApp report (José, 24/10). */}
      <Text className="text-[12px] text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{tank.sub ? `${tank.sub} · ${tankPercent(tank.level)}` : tankPercent(tank.level)}</Text>
      {/* The verdict fades in once the liquid got to its level (José 18/12). */}
      {tank.status ? <AfterFill entry={entry}><View testID="tanque-estado" className={`mt-1 self-start rounded-md border px-1.5 py-0.5 ${TONE_CLASS[tank.tone].soft}`}><Text className={`text-[11px] font-semibold ${TONE_CLASS[tank.tone].text}`}>{tank.status}</Text></View></AfterFill> : null}
      {tank.delta ? <TankDelta delta={tank.delta} big={big} /> : null}
    </View>
  );
}

/** One tank big, several in a grid of two (`r155-asistencia-tanque`, `r155-tanques-detalle`); a tank with a detail opens it. */
export function BlockTank({ items }: { items: TankItem[] }) {
  const [open, setOpen] = useState<TankItem | null>(null);
  const sheet = open?.detail ? (
    <PantallaEnModal visible titulo={open.detail.title} onCerrar={() => setOpen(null)} testIDCerrar="detalle-tanque-cerrar">
      <View testID="detalle-tanque" className="gap-3 px-4 pb-8 pt-2"><BotBlocksView blocks={open.detail.blocks} detail /></View>
    </PantallaEnModal>
  ) : null;
  if (items.length === 1) return <OneTank tank={items[0]!} onOpen={setOpen} sheet={sheet} />;
  return (
    <View testID="bloque-tanques" className="flex-row flex-wrap" style={{ gap: 8 }}>
      {items.map((tank) => <GridTank key={tank.name} tank={tank} onOpen={setOpen} />)}
      {sheet}
    </View>
  );
}

/** The one tank, big: it fills from empty the first time its card appears (José 18/12). */
function OneTank({ tank, onOpen, sheet }: { tank: TankItem; onOpen: (tank: TankItem) => void; sheet: ReactNode }) {
  const palette = useColores();
  const entry = useLiveEntry(`tank:${tank.name}`);
  return (
    <Pressable testID="bloque-tanque" disabled={!tank.detail} accessibilityRole={tank.detail ? 'button' : undefined} accessibilityHint={tank.detail ? 'Abre el detalle del tanque' : undefined} onPress={() => onOpen(tank)} className="flex-row items-center gap-3">
      <TankDrawing tank={tank} entry={entry} />
      <TankFacts tank={tank} big entry={entry} />
      {tank.detail ? <ChevronRight size={18} color={palette['on-surface-variant']} /> : null}
      {sheet}
    </Pressable>
  );
}

/** A tank of the grid of two; the tanks of a card fill one after the other. */
function GridTank({ tank, onOpen }: { tank: TankItem; onOpen: (tank: TankItem) => void }) {
  const entry = useLiveEntry(`tank:${tank.name}`);
  return (
    <Pressable testID={`tanque-${tank.name}`} disabled={!tank.detail} accessibilityRole={tank.detail ? 'button' : undefined} onPress={() => onOpen(tank)} className={`flex-row items-center gap-2 rounded-xl border px-2 py-2 ${tank.tone === 'error' ? TONE_CLASS.error.soft : 'border-outline/15'}`} style={{ width: '48%' }}>
      <TankDrawing tank={tank} scale={0.6} entry={entry} />
      <TankFacts tank={tank} big={false} entry={entry} />
    </Pressable>
  );
}
