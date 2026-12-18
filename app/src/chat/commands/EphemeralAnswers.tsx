import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { ChevronDown, ChevronUp, Eye, Sparkles, X } from 'lucide-react-native';
import { answerTextShown, answerTitleOf, canCloseAll, ephemeralSummary, openAnswerId, toggleAnswer, type EphemeralAnswer, type StackChoice } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { useOverBarRoom } from './useOverBarRoom';
import { useTappedFile } from './useTappedFile';
import { AppLogo } from '../../spaces/apps/AppLogo';
import { useColores } from '../../ui/tema';
import { AccionesDeTarjetaContext } from '../accionesDeTarjeta';
import { BotCardView } from '../BotCardView';
import { TextoConEnlaces } from '../TextoConEnlaces';
import { WaitLine } from './WaitLine';

const APP_AVATAR = 40;
const PILL = 'min-h-[44px] justify-center overflow-hidden rounded-full bg-background px-4';
/** The answers never take more than this share of the screen: the conversation stays in sight. */
const MAX_SCREEN_SHARE = 0.45;
type Props = { answers: readonly EphemeralAnswer[]; onDismiss: (commandId: string) => void; /** A row of a card runs its command; its answer comes here too. */ onRunLine?: (line: string, seq?: number) => void; /** A row of an answer runs as that app's row, even with its command off here (José 15/11). */ onRunAnswerLine?: (commandId: string, line: string) => void; onShare?: (commandId: string) => Promise<string | null>; onOpenForm?: (commandId: string) => void; chatId: string; jwt: string; /** Inside a sheet (the ⚡): it grows with its content instead of capping at the screen. */ embedded?: boolean; /** The command panel is open: with the keyboard up there is no room left, so the stack steps aside until it closes (E2E 28/10). */ hidden?: boolean };

/**
 * What an app answered only to me (§c-bis), over the bar like Slack's
 * «Only visible to you»: never stored, gone when the chat closes. Since
 * pending 104 (José, 28/10, design c-01) the newest open and the rest folded,
 * each with its X and «Cerrar todas» on top; one floating card each, signed and
 * marked «Solo tú lo ves» (José, 16/12, prototype `comandos`). A card here has
 * no actions to tap: there is no message behind it.
 * In a channel, «Enviar al canal» has the app post it there (José, 23/10).
 */
export function EphemeralAnswers(props: Props) {
  // What a card's button opens in the viewer (a quote's PDF) never shows here.
  const { shown, viewer } = useTappedFile(props.answers, props.onDismiss);
  return (
    <>
      <AnswerStack {...props} answers={shown} />
      {viewer}
    </>
  );
}

function AnswerStack(props: Props) {
  const maxHeight = useOverBarRoom(useWindowDimensions().height * MAX_SCREEN_SHARE);
  const scroll = useRef<ScrollView>(null);
  const [choice, setChoice] = useState<StackChoice>({ open: null, newest: null });
  if (props.answers.length === 0 || props.hidden || (!props.embedded && maxHeight === 0)) return null;
  const openId = openAnswerId(props.answers, choice);
  // A tall open card shows from its head (with its X), not from its end. It is measured after it grows
  // (a placeholder swapped for the answer, a card that loads), so it scrolls itself into view from its own layout.
  const placeAnswer = (commandId: string, top: number) => {
    if (commandId === openId) scroll.current?.scrollTo({ y: top, animated: true });
  };
  const toggle = (commandId: string) => setChoice((current) => toggleAnswer(props.answers, current, commandId));
  const several = canCloseAll(props.answers);
  return (
    <View testID="respuestas-efimeras" className={props.embedded ? '' : 'mb-2'} style={props.embedded ? undefined : { maxHeight }}>
      {several ? (
        <Pressable testID="btn-cerrar-todas-efimeras" hitSlop={8} onPress={() => props.answers.forEach((answer) => props.onDismiss(answer.commandId))} className="min-h-[36px] justify-center self-end px-4">
          <Text className="text-[13px] font-bold text-primary">Cerrar todas</Text>
        </Pressable>
      ) : null}
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: props.embedded ? 0 : 10 }} keyboardShouldPersistTaps="handled" ref={scroll}>
        {props.answers.map((answer) => (
          <View key={answer.commandId} testID={`efimera-${answer.state}`} onLayout={(event) => placeAnswer(answer.commandId, event.nativeEvent.layout.y)} className="rounded-[26px] bg-surface px-4">
            <AnswerHead answer={answer} open={answer.commandId === openId} folds={several} onToggle={() => toggle(answer.commandId)} onDismiss={() => props.onDismiss(answer.commandId)} />
            {answer.commandId === openId ? <AnswerBody answer={answer} {...props} /> : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function AnswerMark(props: { answer: EphemeralAnswer; isLila: boolean }) {
  const colors = useColores();
  if (props.isLila) return <View className="h-10 w-10 items-center justify-center rounded-[14px] bg-on-surface"><Sparkles size={20} color={colors.background} /></View>;
  return props.answer.avatarUrl ? <AppLogo avatarUrl={props.answer.avatarUrl} size={APP_AVATAR} /> : <Avatar nombre={props.answer.appName} tamano={APP_AVATAR} bot />;
}

/** Who answers and «Solo tú lo ves»; folded, what it said. With several, the head opens or folds it; the X dismisses it. */
function AnswerHead(props: { answer: EphemeralAnswer; open: boolean; folds: boolean; onToggle: () => void; onDismiss: () => void }) {
  const colors = useColores();
  const { answer } = props;
  const { name, asked, isLila } = answerTitleOf(answer);
  const Chevron = props.open ? ChevronUp : ChevronDown;
  return (
    <View className="min-h-[68px] flex-row items-center gap-2">
      <Pressable testID={`efimera-plegar-${answer.commandId}`} disabled={!props.folds && props.open} accessibilityLabel={props.folds ? (props.open ? 'Plegar' : 'Abrir') : undefined} onPress={props.onToggle} className="min-w-0 flex-1 flex-row items-center gap-3 self-stretch">
        <AnswerMark answer={answer} isLila={isLila} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">
            {name}
            {asked ? <Text className="text-[13px] font-normal text-on-surface-variant">{`  ${asked}`}</Text> : null}
          </Text>
          {props.open ? (
            <View className="flex-row items-center" style={{ gap: 5 }}>
              <Eye size={14} color={colors['on-surface-variant']} />
              <Text className="text-[13px] text-on-surface-variant">Solo tú lo ves</Text>
            </View>
          ) : (
            <Text numberOfLines={1} className={`text-[13px] ${answer.state === 'failed' ? 'text-error' : 'text-on-surface-variant'}`}>{ephemeralSummary(answer)}</Text>
          )}
        </View>
        {props.folds ? <Chevron size={18} color={colors['on-surface-variant']} /> : null}
      </Pressable>
      <Pressable testID="btn-descartar-efimera" accessibilityLabel="Cerrar" onPress={props.onDismiss} android_ripple={{ color: colors.outline, borderless: true, radius: 22 }} className="-mr-2 h-11 w-11 items-center justify-center">
        <X size={22} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

function AnswerBody(props: Props & { answer: EphemeralAnswer }) {
  const { answer } = props;
  return (
    <View className="pb-3.5" style={{ gap: 12 }}>
      {answer.state === 'pending' ? <WaitLine testID="efimera-pensando" answer={answer} /> : null}
      {answer.state === 'failed' ? <Text className="px-0.5 text-[16px] leading-6 text-error">{answer.message}</Text> : null}
      {answer.state === 'form' && props.onOpenForm ? (
        <Pressable testID="btn-abrir-formulario" accessibilityRole="button" onPress={() => props.onOpenForm!(answer.commandId)} className={`${PILL} self-start`}>
          <Text className="text-[14px] font-bold text-on-surface">{`Abrir «${answer.response?.form?.title ?? 'formulario'}»`}</Text>
        </Pressable>
      ) : null}
      {answerTextShown(answer.response) ? (
        <Text selectable className="px-0.5 text-[16px] leading-6 text-on-surface">
          <TextoConEnlaces texto={answer.response?.text ?? ''} />
        </Text>
      ) : null}
      {answer.response?.card ? (
        // The card brings its own side room: without this its text would start further in than the answer's.
        <View className="-mx-3.5 -my-2">
          <AccionesDeTarjetaContext.Provider value={{ runLine: props.onRunAnswerLine ? (line) => props.onRunAnswerLine!(answer.commandId, line) : props.onRunLine }}>
            <BotCardView card={{ ...answer.response.card, actions: [] }} chatId={props.chatId} seq={0} answerId={answer.commandId} jwt={props.jwt} />
          </AccionesDeTarjetaContext.Provider>
        </View>
      ) : null}
      {/* shareable:false (R160): a debt or a salary is only for whoever asked. */}
      {props.onShare && answer.state === 'answered' && answer.response?.shareable !== false ? <ShareAnswer onShare={() => props.onShare!(answer.commandId)} /> : null}
    </View>
  );
}

function ShareAnswer(props: { onShare: () => Promise<string | null> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    const reason = await props.onShare();
    setBusy(false);
    setError(reason ?? '');
  };
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Pressable testID="btn-enviar-al-canal" accessibilityRole="button" disabled={busy} onPress={() => void send()} className={`${PILL} ${busy ? 'opacity-50' : ''}`}>
        <Text className="text-[14px] font-bold text-on-surface">{busy ? 'Enviando…' : 'Enviar al canal'}</Text>
      </Pressable>
      {error ? <Text className="min-w-0 flex-1 text-[13px] text-error">{error}</Text> : null}
    </View>
  );
}
