import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Alert } from '../ui/ask/alert';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { pollOptionDetail, resumenDeEncuesta, tallyPoll, type PollTally } from '@lilachat/shared';
import { RoundCheck } from '../chat/cards/RoundCheck';
import { ChatCardError } from '../chat/cards/ChatCard';
import { TextLink } from '../ui/form/FormActions';
import type { AgendaPoll } from './agendaApi';

/** Prototype `.op .fl`. */
const BAR_MS = 350;
const BAR_EASING = Easing.bezier(0.2, 0.9, 0.25, 1);

/** The share of an option, behind its text: it moves once when a vote changes it, and is simply there the first time. */
function ShareBar({ percent }: { percent: number }) {
  const reduced = useReducedMotion();
  const share = useSharedValue(percent / 100);
  useEffect(() => {
    const next = percent / 100;
    share.value = reduced ? next : withTiming(next, { duration: BAR_MS, easing: BAR_EASING });
  }, [percent, reduced, share]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: share.value }] }));
  return <Animated.View className="absolute inset-0 bg-primary/[0.24]" style={[{ transformOrigin: 'left' }, style]} />;
}

type OptionProps = { pollId: string; option: PollTally; detail: string; multiple: boolean; disabled: boolean; onPress: () => void; onLongPress?: () => void };

/** One option (prototype `.op`): all of it is the vote. */
function PollOption({ pollId, option, detail, multiple, disabled, onPress, onLongPress }: OptionProps) {
  const id = `${pollId}-${option.optionIndex}`;
  return (
    <Pressable
      testID={`opcion-${id}`}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: option.votedByMe, disabled }}
      accessibilityLabel={`${option.text}, ${option.percent} %${detail ? `, ${detail}` : ''}`}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      className="mt-2 min-h-[46px] justify-center overflow-hidden rounded-[18px] bg-background px-3.5 py-3"
    >
      <ShareBar percent={option.percent} />
      <View className="flex-row items-center gap-2.5">
        <RoundCheck on={option.votedByMe} />
        <Text className="min-w-0 flex-1 text-[15px] font-bold leading-5 text-on-surface">{option.text}</Text>
        <Text className="shrink-0 text-[15px] font-bold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{`${option.percent} %`}</Text>
      </View>
      {detail ? <Text testID={`votantes-${id}`} numberOfLines={2} className="ml-8 mt-0.5 text-[13px] leading-[18px] text-on-surface-variant">{detail}</Text> : null}
    </Pressable>
  );
}

export type PollBallotProps = {
  poll: AgendaPoll;
  me: string;
  agenda: ReadonlyMap<string, string>;
  /** A request of this poll is on its way: it takes no other. */
  busy: boolean;
  error?: string;
  onVote: (optionIndex: number) => void;
  onClose: () => void;
  onDelete: () => void;
  /** In the chat, holding an option selects the message like the rest of the card. */
  onLongPress?: () => void;
};

/** «Resultados anónimos», «Varias respuestas»: under the question, in the list and in the chat. */
export const pollModes = (poll: AgendaPoll): string => [poll.allowMultiple ? 'Varias respuestas' : '', poll.anonymous ? 'Resultados anónimos' : ''].filter(Boolean).join(' · ');

/** The options of a poll and its foot, the same in «Encuestas» and in the chat. Results always show: hiding them until one votes forces a vote to look. */
export function PollBallot(props: PollBallotProps) {
  const { poll, me, busy } = props;
  const closed = Boolean(poll.closedAt);
  const tally = tallyPoll({ ...poll, closedAt: poll.closedAt ? new Date(poll.closedAt) : null }, me);
  return (
    <View>
      {tally.map((option) => (
        <PollOption
          key={option.optionIndex}
          pollId={poll.id}
          option={option}
          detail={pollOptionDetail({ votes: poll.options[option.optionIndex]?.votes ?? [], people: poll.personas ?? {}, me, agenda: props.agenda, anonymous: poll.anonymous })}
          multiple={poll.allowMultiple}
          disabled={closed || busy}
          onPress={() => props.onVote(option.optionIndex)}
          onLongPress={props.onLongPress}
        />
      ))}
      <ChatCardError testID={`error-encuesta-${poll.id}`} text={props.error} />
      <View className="mt-1 min-h-[44px] flex-row items-center">
        <Text testID={`resumen-${poll.id}`} className="min-w-0 flex-1 text-[13px] text-on-surface-variant">{resumenDeEncuesta({ opciones: poll.options, cerrada: closed })}</Text>
        {poll.esMia ? <OwnerActions pollId={poll.id} closed={closed} busy={busy} onClose={props.onClose} onDelete={props.onDelete} /> : null}
      </View>
    </View>
  );
}

/** Only for whoever asked: each one is confirmed first. */
function OwnerActions(props: { pollId: string; closed: boolean; busy: boolean; onClose: () => void; onDelete: () => void }) {
  const askToClose = () =>
    Alert.alert('¿Cerrar la encuesta?', 'Ya nadie podrá votar. Los resultados quedan a la vista.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar', onPress: props.onClose },
    ]);
  const askToDelete = () =>
    Alert.alert('¿Eliminar la encuesta?', 'Se borra para todos los del chat.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: props.onDelete },
    ]);
  const look = `px-2 ${props.busy ? 'opacity-50' : ''}`;
  return (
    <View className="-mr-2 flex-row">
      {props.closed ? null : <TextLink testID={`btn-cerrar-encuesta-${props.pollId}`} label="Cerrar" accessibilityLabel="Cerrar la encuesta" tone="accent" disabled={props.busy} className={look} onPress={askToClose} />}
      <TextLink testID={`btn-eliminar-encuesta-${props.pollId}`} label="Eliminar" accessibilityLabel="Eliminar la encuesta" tone="danger" disabled={props.busy} className={look} onPress={askToDelete} />
    </View>
  );
}
