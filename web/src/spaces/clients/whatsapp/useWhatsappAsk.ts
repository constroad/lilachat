import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { botFileKind, isWhatsappForwardable, whatsappCaptionOfSeqs, WHATSAPP_UNDO_MS, whatsappCounts, withAlbumMates, withWhatsappThumbs, type WhatsappChoice, type WhatsappCounts, type WhatsappForwardStatus, type WhatsappOffer } from '@lilachat/shared';
import { useFloatingNotice } from '../../../ui/FloatingNotice';
import type { MensajeEnPantalla } from '../../../chat/types';
import { answerWhatsappOffer, type BotFilePick, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * What the banner over the composer asks about and what an admin did with it (José 23/12, approved prototype): the
 * set is the server's offer, or what someone opened from the pill, the tab's card or a photo's menu. «Enviar» waits
 * `WHATSAPP_UNDO_MS` with «Deshacer» before anything is posted; «Ahora no» and «Deshacer» leave them waiting a week.
 * It lives with the conversation, so switching tabs during those 5 s does not cancel the send.
 */
export type WhatsappAskPhase = 'ask' | 'undo' | 'posting';
/** What «Enviar» froze: these go, the rest wait. */
export type WhatsappCommit = { chatId: string; target: WhatsappTarget; seqs: number[]; rest: number[]; choice: WhatsappChoice; message: string; fromOffer: boolean; key: string; /** A bot photo's place in its message's files (José 25/12). */ file?: number };

/** The chats whose pill was closed with × in this page's life: the tab's card still shows them. */
const hiddenPills = new Set<string>();
const ALREADY_GONE: readonly (WhatsappForwardStatus | undefined)[] = ['sent', 'sending'];

export function choiceOf(view: ClientWhatsappView, key: string | null): WhatsappChoice | undefined {
  return view.choices.find((one) => one.key === key) ?? view.choices.find((one) => one.key === view.default_key) ?? view.choices[0];
}

/** Already on the server, and what the server's own rule lets go: photos, videos and documents. */
const canGo = (message: MensajeEnPantalla): boolean => !message.estado && isWhatsappForwardable(message);

/** How many of each kind among these seqs, by the chat's own messages (one not loaded counts as a photo). */
export const countsOf = (seqs: readonly number[], bySeq: ReadonlyMap<number, MensajeEnPantalla>): WhatsappCounts => whatsappCounts(seqs.map((seq) => bySeq.get(seq)?.kind));

const sortedUnique = (seqs: readonly number[]) => [...new Set(seqs)].sort((a, b) => a - b);

/**
 * Which seqs the send dialog asks about: only what an admin opened from a photo's menu or the tab's card. The
 * server's offer no longer opens anything by itself (José 23/12: «quita el banner», the send is by hand).
 */
function useAskSet(chatId: string) {
  const [manual, setManual] = useState<{ chatId: string; seqs: number[]; file?: BotFilePick; caption?: string } | null>(null);
  const mine = manual?.chatId === chatId ? manual : null;
  const seqs = mine?.seqs ?? null;
  const file = mine?.file ?? null;
  // A retry's message, already written (José 26/12: the dialog opened empty and only the video went).
  const caption = file?.caption ?? mine?.caption;
  const key = seqs ? `${chatId}:${seqs.join(',')}:${file ? `file${file.place}` : caption ? 'retry' : 'manual'}` : '';
  const open = useCallback((chosen: readonly number[], message?: string) => setManual({ chatId, seqs: sortedUnique(chosen), ...(message ? { caption: message } : {}) }), [chatId]);
  // One bot photo or video with its message to edit (José 25/12).
  const openFile = useCallback((pick: BotFilePick) => setManual({ chatId, seqs: [pick.seq], file: pick }), [chatId]);
  const close = useCallback((_answered?: unknown) => setManual(null), []);
  return { seqs, file, caption, fromOffer: false, key, open, openFile, close };
}

/** The banner draws a bot photo from the file itself, over its message (which has no photo of its own). */
function withBotFileThumb(bySeq: ReadonlyMap<number, MensajeEnPantalla>, pick: BotFilePick | null): ReadonlyMap<number, MensajeEnPantalla> {
  const message = pick ? bySeq.get(pick.seq) : undefined;
  if (!pick || !message) return bySeq;
  const media = { url: pick.file.url, mime: pick.file.mime, ...(pick.file.thumbUrl ? { thumbUrl: pick.file.thumbUrl } : {}), ...(pick.file.name ? { fileName: pick.file.name } : {}) };
  return new Map([...bySeq, [pick.seq, { ...message, kind: botFileKind(pick.file), media }]]);
}

type Form = { key: string; unpicked: ReadonlySet<number>; text: string; captionOpen: boolean; error: string | null };
/** A bot photo starts with its observation written and open, for the admin to edit (José 25/12). */
const blankForm = (key: string, caption = ''): Form => ({ key, unpicked: new Set(), text: caption, captionOpen: Boolean(caption), error: null });

/** The thumbnails left out, the optional message and the last error, for one ask set; another set starts blank. */
function useAskForm(key: string, caption?: string) {
  const [form, setForm] = useState<Form>(() => blankForm(''));
  const current = form.key === key ? form : blankForm(key, caption);
  const patchFor = useCallback((at: string, change: Partial<Form>) => setForm((before) => ({ ...(before.key === at ? before : blankForm(at, caption)), ...change })), [caption]);
  const toggle = (seq: number) => {
    const unpicked = new Set(current.unpicked);
    if (!unpicked.delete(seq)) unpicked.add(seq);
    patchFor(key, { unpicked });
  };
  return { current, patchFor, toggle };
}

/** The POSTs of a frozen send: the picked ones; the rest wait only once those went. The refusal, or null. */
async function postCommit(commit: WhatsappCommit): Promise<string | null> {
  const { target, choice } = commit;
  const body = { seqs: commit.seqs, answer: 'send' as const, groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}), ...(commit.message ? { message: commit.message } : {}), ...(commit.file !== undefined ? { file: commit.file } : {}) };
  // A refused send keeps the whole set for «Reintentar».
  const failed = await answerWhatsappOffer(target, body);
  if (!failed && commit.rest.length) await answerWhatsappOffer(target, { seqs: commit.rest, answer: 'later' });
  return failed;
}

/**
 * «Enviar» → 5 s with «Deshacer» → the POSTs. Only «Deshacer» calls it off: leaving the chat (unmount) inside those
 * 5 s sends right away (José 25/12: a send that looked done was lost without a word).
 */
function useUndoSend(onDone: (commit: WhatsappCommit, failed: string | null) => void) {
  const [phase, setPhase] = useState<WhatsappAskPhase>('ask');
  const [commit, setCommit] = useState<WhatsappCommit | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const waiting = useRef<WhatsappCommit | null>(null);
  waiting.current = phase === 'undo' ? commit : null;
  useEffect(() => {
    if (phase !== 'undo' || !commit) return undefined;
    const timer = setTimeout(() => {
      waiting.current = null;
      setPhase('posting');
      void postCommit(commit).then((failed) => {
        setPhase('ask');
        setCommit(null);
        done.current(commit, failed);
      });
    }, WHATSAPP_UNDO_MS);
    return () => clearTimeout(timer);
  }, [phase, commit]);
  useEffect(() => () => {
    const left = waiting.current;
    if (left) void postCommit(left).then((failed) => done.current(left, failed));
  }, []);
  const start = useCallback((next: WhatsappCommit) => {
    setCommit(next);
    setPhase('undo');
  }, []);
  /** «Deshacer»: what was frozen, so it can wait; null when there is nothing to undo. */
  const cancel = (): WhatsappCommit | null => {
    if (phase !== 'undo' || !commit) return null;
    setPhase('ask');
    setCommit(null);
    return commit;
  };
  return { phase, commit, start, cancel };
}

/** The pill's × for this page's life; «Ahora no» and «Deshacer» bring it back. */
function usePillHidden(chatId: string) {
  const [, repaint] = useReducer((count: number) => count + 1, 0);
  const set = useCallback(
    (hidden: boolean) => {
      if (hidden) hiddenPills.add(chatId);
      else hiddenPills.delete(chatId);
      repaint();
    },
    [chatId]
  );
  return { hidden: hiddenPills.has(chatId), set };
}

type Params = { view: ClientWhatsappView | null; target: WhatsappTarget | null; chatId: string; messages: readonly MensajeEnPantalla[] | null; reload: () => void };

export function useWhatsappAsk({ view, target, chatId, messages: loaded, reload }: Params) {
  // The chat's page plus the photos of what waits and what went that it has not loaded (José 24/12: empty squares).
  const messages = useMemo(() => (loaded ? (withWhatsappThumbs(loaded, view?.thumbs) as readonly MensajeEnPantalla[]) : null), [loaded, view?.thumbs]);
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [notice, notify] = useFloatingNotice();
  const ask = useAskSet(chatId);
  const form = useAskForm(ask.key, ask.caption);
  const pill = usePillHidden(chatId);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const undoSend = useUndoSend((commit, failed) => {
    if (failed) form.patchFor(commit.key, { error: failed });
    else {
      ask.close(commit);
      notify(`Enviado a «${commit.choice.group.name}»`);
    }
    reloadRef.current();
  });
  const choice = view ? choiceOf(view, groupKey) : undefined;
  const picked = (ask.seqs ?? []).filter((seq) => !form.current.unpicked.has(seq));
  const idle = undoSend.phase === 'ask';
  const leaveWaiting = (seqs: readonly number[], to: WhatsappTarget, line: string) => {
    pill.set(false);
    notify(line);
    void answerWhatsappOffer(to, { seqs: [...seqs], answer: 'later' }).then((failed) => {
      if (failed) notify(failed);
      reloadRef.current();
    });
  };
  const later = () => {
    if (!ask.seqs || !target || !idle) return;
    ask.close(ask);
    leaveWaiting(ask.seqs, target, 'Quedan pendientes: decide cuando quieras');
  };
  const send = () => {
    if (!ask.seqs || !target || !choice || !picked.length || !idle) return;
    const rest = ask.file ? [] : ask.seqs.filter((seq) => !picked.includes(seq));
    undoSend.start({ chatId, target, seqs: picked, rest, choice, message: form.current.text.trim(), fromOffer: ask.fromOffer, key: ask.key, ...(ask.file ? { file: ask.file.place } : {}) });
  };
  /** «Cancelar»: the dialog closes and nothing is recorded; the photos stay as they were. */
  const dismiss = () => {
    if (idle) ask.close();
  };
  const undo = () => {
    const frozen = undoSend.cancel();
    if (!frozen) return;
    ask.close(frozen);
    // A bot photo has no «Ahora no» of its own: nothing went, nothing waits.
    if (frozen.file !== undefined) return notify('No se envió nada');
    leaveWaiting(sortedUnique([...frozen.seqs, ...frozen.rest]), frozen.target, 'No se envió nada: quedan pendientes');
  };
  // Every way in opens with the photos' own texts, or a retry's message, for the admin to edit (José 26/12).
  const open = useCallback((chosen: readonly number[], message?: string) => (idle && chosen.length ? ask.open(chosen, message || whatsappCaptionOfSeqs(chosen, messages ?? []) || undefined) : undefined), [idle, ask.open, messages]);
  const menu = useMenuOffer({ view, messages, open });
  const openBotFile = useCallback((pick: BotFilePick) => (idle && view?.choices.length ? ask.openFile(pick) : undefined), [idle, view, ask.openFile]);
  const bySeq = useMemo(() => withBotFileThumb(menu.bySeq, ask.file), [menu.bySeq, ask.file]);
  const mine = undoSend.commit?.chatId === chatId ? undoSend.commit : null;
  return {
    view, choice, choices: view?.choices ?? [], notice, open, openBotFile, later, send, undo, dismiss, offerFor: menu.offerFor, bySeq, marks: menu.marks,
    ...shownSet(mine, ask.seqs, picked, undoSend.phase),
    ...bannerState({ view, target, choice, ask, form: form.current, pillHidden: pill.hidden, frozen: Boolean(mine) }),
    toggle: (seq: number) => (idle ? form.toggle(seq) : undefined),
    hidePill: () => {
      pill.set(true);
      notify('Siguen en la pestaña WhatsApp');
    },
    setGroup: setGroupKey,
    setText: (text: string) => form.patchFor(ask.key, { text }),
    openCaption: () => form.patchFor(ask.key, { captionOpen: true }),
  };
}

type BannerInputs = { view: ClientWhatsappView | null; target: WhatsappTarget | null; choice: WhatsappChoice | undefined; ask: { seqs: number[] | null; fromOffer: boolean }; form: Form; pillHidden: boolean; frozen: boolean };

/** Whether the banner or the pill shows, and the server's own state of the offer (being sent, or why it failed). */
function bannerState({ view, target, choice, ask, form, frozen }: BannerInputs) {
  const ready = Boolean(view && choice && target);
  const shown = ready && (frozen || Boolean(ask.seqs));
  const offer = ask.fromOffer ? (view?.offer ?? null) : null;
  return {
    shown,
    serverSending: Boolean(offer?.sending),
    problem: form.error ?? offer?.failed ?? null,
    text: form.text,
    captionOpen: form.captionOpen,
    pending: view?.pending ?? null,
    pillShown: false,
  };
}

/** While «Deshacer» runs, the banner shows what was frozen; otherwise the set being asked about. */
function shownSet(mine: WhatsappCommit | null, seqs: number[] | null, picked: number[], phase: WhatsappAskPhase) {
  if (mine) return { seqs: sortedUnique([...mine.seqs, ...mine.rest]), picked: mine.seqs, phase, commit: mine };
  return { seqs: seqs ?? [], picked, phase: 'ask' as WhatsappAskPhase, commit: null };
}

/** The photo's menu: those not already in the group, the whole album; nothing when all went. */
function useMenuOffer({ view, messages, open }: { view: ClientWhatsappView | null; messages: readonly MensajeEnPantalla[] | null; open: (seqs: readonly number[]) => unknown }) {
  const bySeq = useMemo(() => new Map((messages ?? []).map((one) => [one.seq, one] as const)), [messages]);
  const marks = useMemo(() => new Map((view?.marks ?? []).map((one) => [one.seq, one] as const)), [view?.marks]);
  const offerFor = useCallback(
    (chosen: readonly MensajeEnPantalla[]) => {
      if (!view?.choices.length || !messages) return undefined;
      const all = withAlbumMates(chosen.map((one) => one.seq), messages).filter((seq) => {
        const message = bySeq.get(seq);
        return Boolean(message && canGo(message) && !ALREADY_GONE.includes(marks.get(seq)?.status));
      });
      return all.length ? () => void open(all) : undefined;
    },
    [view, messages, bySeq, marks, open]
  );
  return { offerFor, bySeq, marks };
}

export type WhatsappAsk = ReturnType<typeof useWhatsappAsk>;
