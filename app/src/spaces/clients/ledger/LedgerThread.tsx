import type { ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { ArrowDownLeft, FileText, Receipt } from 'lucide-react-native';
import { formatClock, type LedgerCard, type LedgerLineView } from '@lilachat/shared';
import { Logo } from '../../../ui/Logo';
import { useColores } from '../../../ui/tema';

const THUMB = { width: 170, height: 204 };
const AVATAR = 30;
const CARD_WIDTH = 285;
const TONE_TEXT = { ok: 'text-en-linea', warn: 'text-warning', plain: 'text-on-surface' } as const;

export const WELCOME = 'Dime si es un adelanto del cliente o un gasto de este servicio, y manda la foto del voucher. Lo leo y te pregunto antes de registrarlo.';

/** Obrix's side of the thread (prototype `.from`): her mark beside what she says, her name over it. */
function ObrixSide({ children }: { children: ReactNode }) {
  return (
    <View className="max-w-[92%] flex-row items-end gap-2 self-start">
      <Logo tamano={AVATAR} />
      <View className="min-w-0 flex-shrink gap-1">
        <Text className="ml-1 text-[13px] font-bold text-on-surface">Obrix</Text>
        {children}
      </View>
    </View>
  );
}

const Bubble = ({ children, testID }: { children: ReactNode; testID?: string }) => <View testID={testID} className="rounded-[20px] bg-surface px-3 py-2">{children}</View>;

/** What Obrix opens the conversation with, while nothing was said. */
export const Welcome = () => <ObrixSide><Bubble testID="obrix-cuenta-bienvenida"><Text className="text-[15px] leading-[20px] text-on-surface">{WELCOME}</Text></Bubble></ObrixSide>;

/** What was written, as a card of the thread (prototype `.mvc`): the amount at the right, how it was paid under it, and where it stays. */
function MovementCard({ card, at }: { card: LedgerCard; at: number }) {
  const colors = useColores();
  const Icon = card.kind === 'payment' ? ArrowDownLeft : Receipt;
  return (
    <View testID="obrix-cuenta-tarjeta" style={{ width: CARD_WIDTH }} className="max-w-full rounded-[20px] bg-surface px-3.5 py-3">
      <View className="flex-row items-center gap-2.5">
        <View className="h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-background"><Icon size={17} color={card.tone === 'ok' ? colors['en-linea'] : colors['on-surface']} /></View>
        <Text className="min-w-0 flex-1 text-[15px] font-bold leading-[19px] text-on-surface">{card.title}</Text>
        <View className="items-end">
          <Text className={`text-[15px] font-extrabold ${TONE_TEXT[card.tone]}`}>{card.amount}</Text>
          {card.note ? <Text className="text-[11.5px] font-bold text-warning">{card.note}</Text> : null}
        </View>
      </View>
      {card.detail ? <Text className="mt-1.5 text-[12.5px] leading-[17px] text-on-surface-variant">{card.detail}</Text> : null}
      <Text className="mt-1 text-[11.5px] text-on-surface-variant">{`${formatClock(new Date(at))} · queda en ${card.kind === 'payment' ? 'Pagos' : 'Gastos'}`}</Text>
    </View>
  );
}

/** A PDF sent: its name, as a chat shows a document. */
function SentPdf({ name }: { name: string }) {
  const colors = useColores();
  return (
    <View testID="obrix-cuenta-pdf-enviado" className="mb-1 flex-row items-center gap-2 rounded-[12px] bg-on-burbuja-propia/10 px-2.5 py-2">
      <FileText size={20} color={colors['on-burbuja-propia']} />
      <Text className="min-w-0 flex-shrink text-[14px] font-semibold text-on-burbuja-propia" numberOfLines={1}>{name}</Text>
    </View>
  );
}

/** What I said: my bubble on the right, with the voucher's picture (or the PDF's name) when I sent one. */
function MyLine({ line }: { line: LedgerLineView }) {
  return (
    <View className="items-end">
      <View testID="obrix-cuenta-mio" className="max-w-[85%] rounded-[20px] bg-burbuja-propia px-3 py-2">
        {line.thumb ? <Image source={{ uri: line.thumb }} accessibilityLabel="Voucher" className="mb-1 rounded-[14px]" style={THUMB} resizeMode="cover" /> : null}
        {line.doc ? <SentPdf name={line.doc} /> : null}
        {(line.thumb || line.doc) && line.text === 'Voucher' ? null : <Text className="text-[15px] leading-[20px] text-on-burbuja-propia">{line.text}</Text>}
      </View>
    </View>
  );
}

/** One line of the thread: mine, Obrix's, the card of what she wrote, or a note. */
export function Line({ line }: { line: LedgerLineView }) {
  if (line.who === 'note') return <Text testID="obrix-cuenta-nota" className="px-2 text-center text-[13px] text-on-surface-variant">{line.text}</Text>;
  if (line.who === 'me') return <MyLine line={line} />;
  if (line.card) return <ObrixSide><MovementCard card={line.card} at={line.at} /></ObrixSide>;
  return <ObrixSide><Bubble testID="obrix-cuenta-obrix"><Text className="text-[15px] leading-[20px] text-on-surface">{line.text}</Text></Bubble></ObrixSide>;
}
