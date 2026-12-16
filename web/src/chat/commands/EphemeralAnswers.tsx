import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, Sparkles, X } from 'lucide-react';
import { answerTextShown, answerTitleOf, canCloseAll, ephemeralSummary, openAnswerId, toggleAnswer, type EphemeralAnswer, type StackChoice } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { useTappedFile } from './useTappedFile';
import { AppLogo } from '../../spaces/apps/AppLogo';
import { BotCardView } from '../BotCardView';
import { CardCommandContext } from '../botBlocks/cardCommand';
import { LinkedText } from '../LinkedText';

type Props = { answers: readonly EphemeralAnswer[]; onDismiss: (commandId: string) => void; onShare?: (commandId: string) => Promise<string | null>; onOpenForm?: (commandId: string) => void; /** A row of an answer runs as that app's row (José 15/11). */ onRunAnswerLine?: (commandId: string, line: string) => void; chatId: string; jwt: string };

/**
 * What an app answered only to me (§c-bis), like Slack's «Only visible to
 * you»: never stored, gone on reload. Since pending 104 (José, 28/10, design
 * c-01) the newest open and the rest folded, each with its X and «Cerrar
 * todas» on top; one floating card each, signed and marked «Solo tú lo ves»
 * (José, 16/12, prototype `comandos`). A card here has no actions: there is no
 * message behind it. In a channel, «Enviar al canal» has the app post it there.
 */
const PILL = 'min-h-[44px] rounded-full bg-background px-4 text-sm font-bold hover:bg-surface-variant disabled:opacity-50';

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
  const [choice, setChoice] = useState<StackChoice>({ open: null, newest: null });
  if (props.answers.length === 0) return null;
  const openId = openAnswerId(props.answers, choice);
  const several = canCloseAll(props.answers);
  return (
    <div data-testid="respuestas-efimeras" className="mb-2 flex max-h-[45vh] flex-col gap-2">
      {several ? (
        <button type="button" data-testid="btn-cerrar-todas-efimeras" onClick={() => props.answers.forEach((answer) => props.onDismiss(answer.commandId))} className="min-h-[32px] shrink-0 self-end px-2 text-[13px] font-bold text-primary hover:underline">
          Cerrar todas
        </button>
      ) : null}
      <div className="flex flex-col gap-2 overflow-y-auto">
        {props.answers.map((answer) => (
          <div key={answer.commandId} data-testid={`efimera-${answer.state}`} className="shrink-0 rounded-[26px] bg-surface px-4 shadow-lg">
            <AnswerHead answer={answer} open={answer.commandId === openId} folds={several} onToggle={() => setChoice((current) => toggleAnswer(props.answers, current, answer.commandId))} onDismiss={() => props.onDismiss(answer.commandId)} />
            {answer.commandId === openId ? <AnswerBody answer={answer} {...props} /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function AnswerMark(props: { answer: EphemeralAnswer; isLila: boolean }) {
  if (props.isLila) return <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-on-surface text-background"><Sparkles size={20} /></span>;
  return props.answer.avatarUrl ? <AppLogo avatarUrl={props.answer.avatarUrl} size={40} rounded="rounded-[14px]" /> : <Avatar name={props.answer.appName} size={40} bot />;
}

/** Who answers and «Solo tú lo ves»; folded, what it said. With several, the head opens or folds it; the X dismisses it. */
function AnswerHead(props: { answer: EphemeralAnswer; open: boolean; folds: boolean; onToggle: () => void; onDismiss: () => void }) {
  const { answer } = props;
  const { name, asked, isLila } = answerTitleOf(answer);
  const Chevron = props.open ? ChevronUp : ChevronDown;
  return (
    <div className="flex min-h-[68px] items-center gap-2">
      <button type="button" data-testid={`efimera-plegar-${answer.commandId}`} aria-expanded={props.open} disabled={!props.folds && props.open} onClick={props.onToggle} className="flex min-w-0 flex-1 items-center gap-3 self-stretch text-left">
        <AnswerMark answer={answer} isLila={isLila} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-1.5"><b className="shrink-0 text-base">{name}</b>{asked ? <span className="truncate text-[13px] text-on-surface-variant">{asked}</span> : null}</span>
          {props.open ? (
            <span className="flex items-center gap-1.5 text-[13px] text-on-surface-variant"><Eye size={14} aria-hidden />Solo tú lo ves</span>
          ) : (
            <span className={`block truncate text-[13px] ${answer.state === 'failed' ? 'text-error' : 'text-on-surface-variant'}`}>{ephemeralSummary(answer)}</span>
          )}
        </span>
        {props.folds ? <Chevron size={18} className="shrink-0 text-on-surface-variant" /> : null}
      </button>
      <button type="button" data-testid="btn-descartar-efimera" aria-label="Cerrar" onClick={props.onDismiss} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-background">
        <X size={22} />
      </button>
    </div>
  );
}

function AnswerBody(props: Props & { answer: EphemeralAnswer }) {
  const { answer } = props;
  return (
    <div className="space-y-3 pb-3.5">
      {answer.state === 'pending' ? (
        <p data-testid="efimera-pensando" role="status" aria-label={ephemeralSummary(answer)} className="flex gap-1.5 px-1 pb-1 pt-2">
          {[0, 1, 2].map((dot) => <span key={dot} aria-hidden className="h-2 w-2 animate-bounce rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: `${dot * 0.15}s` }} />)}
        </p>
      ) : null}
      {answer.state === 'failed' ? <p role="alert" className="px-0.5 text-base leading-6 text-error">{answer.message}</p> : null}
      {answer.state === 'form' && props.onOpenForm ? (
        <button type="button" data-testid="btn-abrir-formulario" onClick={() => props.onOpenForm!(answer.commandId)} className={PILL}>
          Abrir «{answer.response?.form?.title}»
        </button>
      ) : null}
      {answerTextShown(answer.response) ? <p className="whitespace-pre-wrap break-words px-0.5 text-base leading-6 text-on-surface"><LinkedText text={answer.response?.text ?? ''} own={false} /></p> : null}
      {answer.response?.card ? (
        // The card brings its own side room: without this its text would start further in than the answer's.
        <div className="-mx-3.5 -my-2">
          {props.onRunAnswerLine ? (
            <CardCommandContext.Provider value={(line) => props.onRunAnswerLine!(answer.commandId, line)}>
              <BotCardView card={{ ...answer.response.card, actions: [] }} chatId={props.chatId} seq={0} jwt={props.jwt} />
            </CardCommandContext.Provider>
          ) : (
            <BotCardView card={{ ...answer.response.card, actions: [] }} chatId={props.chatId} seq={0} jwt={props.jwt} />
          )}
        </div>
      ) : null}
      {/* shareable:false (R160): a debt or a salary is only for whoever asked. */}
      {props.onShare && answer.state === 'answered' && answer.response?.shareable !== false ? <ShareAnswer onShare={() => props.onShare!(answer.commandId)} /> : null}
    </div>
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
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" data-testid="btn-enviar-al-canal" disabled={busy} onClick={() => void send()} className={PILL}>{busy ? 'Enviando…' : 'Enviar al canal'}</button>
      {error ? <p role="alert" className="min-w-0 flex-1 text-[13px] text-error">{error}</p> : null}
    </div>
  );
}
