import { useEffect, useRef, useState } from 'react';
import { CircleCheck, ClipboardPaste, Clock, Lock, ShieldCheck, Zap } from 'lucide-react';
import { formatClock, normalizeJoinCode, spaceSubtitle, type WorkspacePreview } from '@lilachat/shared';
import { EntryHero } from '../auth/EntryPage';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormHint, FormRow } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { SpaceLogo } from './SpaceLogo';
import { SpacePair } from './SpacePair';
import { joinSpace, leaveSpace, previewSpace } from './spacesApi';

/** A pause after the last key before asking for the preview. */
const PREVIEW_DELAY_MS = 350;
const MARK = 72;

/**
 * «Únete con un código» (José 16/12, prototype `unirse` and `enviada`): the code, or the whole link, shows the space
 * before joining; an open space lets in at once, otherwise the request waits
 * for an admin and can be withdrawn. Personal chats are never shared.
 */
export function JoinSpaceDialog(props: { jwt: string; onJoined: (spaceId: string) => void; onClose: () => void; /** From a join link (pending 47): already written. */ initialCode?: string }) {
  const [text, setText] = useState(props.initialCode ?? '');
  const [preview, setPreview] = useState<WorkspacePreview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState<{ space: WorkspacePreview; at: string } | null>(null);
  const code = normalizeJoinCode(text);

  useEffect(() => {
    setPreview(null);
    if (!code) return;
    let current = true;
    const timer = setTimeout(() => {
      void previewSpace(props.jwt, code).then((response) => {
        if (!current) return;
        if (response.ok) {
          setPreview(response.data);
          setError('');
        } else setError(response.status === 404 ? 'No encontramos un espacio con ese código.' : response.message);
      });
    }, PREVIEW_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [code, props.jwt]);

  const write = (value: string) => {
    setText(value);
    setError('');
  };
  const join = async () => {
    if (!code || !preview || busy) return;
    setBusy(true);
    const response = await joinSpace(props.jwt, code);
    setBusy(false);
    if (!response.ok) return setError(response.message);
    if (response.data.status === 'active') return props.onJoined(response.data.workspaceId);
    setRequested({ space: preview, at: new Date().toISOString() });
  };
  const withdraw = async () => {
    if (!requested) return;
    const response = await leaveSpace(props.jwt, requested.space.id);
    if (!response.ok) return setError(response.message);
    props.onClose();
  };

  if (requested) return <RequestSent request={requested} error={error} onWithdraw={() => void withdraw()} onClose={props.onClose} />;

  const enters = preview?.joinPolicy === 'open';
  const checking = Boolean(code) && !preview && !error;
  return (
    <Overlay look="page" title="Únete con un código" heading="" onClose={props.onClose} footer={<Cta testId="btn-unirse" disabled={!preview} busy={busy} onClick={() => void join()}>{enters ? 'Entrar' : 'Pedir acceso'}</Cta>}>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-3 pt-2">
        <EntryHero as="h2" size={MARK} mark={<SpacePair space={preview} answer={{ busy: checking || busy, failed: Boolean(error) }} />} title={preview ? 'Encontramos tu empresa' : 'Únete con un código'}>
          {preview ? `Revisa que sea la correcta antes de ${enters ? 'entrar' : 'pedir acceso'}.` : 'Te lo manda un admin por WhatsApp. También sirve pegar el enlace.'}
        </EntryHero>
        <CodeField text={text} valid={Boolean(preview)} refused={Boolean(error)} onChange={write} />
        <FormError testId="error-codigo" centered text={error} />
        {preview ? <Found space={preview} /> : null}
        <FormHint Icon={Lock}>Tus chats personales no se comparten con la empresa</FormHint>
      </div>
    </Overlay>
  );
}

function CodeField(props: { text: string; valid: boolean; refused: boolean; onChange: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const ring = props.refused ? 'ring-2 ring-error' : props.valid ? 'ring-2 ring-primary' : 'focus-within:ring-2 focus-within:ring-primary';
  const paste = async () => {
    // Without the permission the person still pastes by hand: the field takes the focus.
    const copied = await navigator.clipboard?.readText().catch(() => '');
    if (copied?.trim()) props.onChange(copied.trim());
    else inputRef.current?.focus();
  };
  return (
    <div className={`flex min-h-[68px] items-center gap-3 rounded-3xl bg-surface px-5 ${props.text ? 'text-[22px] font-extrabold tracking-[.06em]' : 'text-[17px] font-medium'} ${ring}`}>
      <input ref={inputRef} data-testid="input-codigo-espacio" aria-label="Código o enlace" value={props.text} onChange={(event) => props.onChange(event.target.value)} autoFocus autoComplete="off" spellCheck={false} placeholder="Código o enlace" className="figure-field min-h-[60px] min-w-0 flex-1 bg-transparent uppercase outline-none placeholder:normal-case placeholder:text-on-surface-variant" />
      {props.valid ? <CircleCheck size={26} aria-label="Código válido" className="shrink-0 fill-primary text-surface" /> : props.text ? null : (
        <button type="button" data-testid="btn-pegar-codigo" aria-label="Pegar" onClick={() => void paste()} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10"><ClipboardPaste size={22} /></button>
      )}
    </div>
  );
}

function Found({ space }: { space: WorkspacePreview }) {
  return (
    <FormCard testId="vista-previa-espacio">
      <div className="px-5 py-4">
        <p className="break-words text-[19px] font-bold leading-snug">{space.name}</p>
        <p className="text-sm text-on-surface-variant">{spaceSubtitle(space)}</p>
      </div>
      {space.joinPolicy === 'approval' ? <FormRow Icon={ShieldCheck} title="Un admin aprueba tu ingreso" /> : <FormRow Icon={Zap} title="Entras de inmediato" />}
    </FormCard>
  );
}

function RequestSent(props: { request: { space: WorkspacePreview; at: string }; error: string; onWithdraw: () => void; onClose: () => void }) {
  const { space, at } = props.request;
  return (
    <Overlay look="page" title="Solicitud enviada" heading="" onClose={props.onClose} footer={
      <div className="flex flex-col gap-1">
        <Cta testId="solicitud-ir-a-chats" onClick={props.onClose}>Ir a mis chats</Cta>
        <TextLink testId="solicitud-cancelar" tone="danger" onClick={props.onWithdraw}>Cancelar solicitud</TextLink>
      </div>
    }>
      <div data-testid="solicitud-enviada" className="mx-auto flex w-full max-w-sm flex-col items-center px-3 pb-4 pt-6 text-center">
        <span className="relative">
          <SpaceLogo space={space} size={92} />
          <span aria-hidden className="absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-badge text-on-badge ring-4 ring-list"><Clock size={20} /></span>
        </span>
        <h2 className="mt-6 text-balance text-[27px] font-extrabold leading-[1.15] tracking-[-0.02em]">{`Pediste entrar a ${space.name}`}</h2>
        <p className="mt-2 text-balance text-[15px] leading-[1.45] text-on-surface-variant">Te avisamos cuando un admin apruebe tu ingreso. Mientras tanto puedes usar tus chats personales.</p>
        <p className="mt-4 text-sm text-on-surface-variant">{`Enviada hoy, ${formatClock(at)}`}</p>
        <FormError centered text={props.error} />
      </div>
    </Overlay>
  );
}
