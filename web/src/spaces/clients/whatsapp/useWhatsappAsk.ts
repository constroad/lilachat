import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { WHATSAPP_UNDO_MS, withAlbumMates, type WhatsappChoice, type WhatsappForwardStatus, type WhatsappOffer } from '@lilachat/shared';
import { useFloatingNotice } from '../../../ui/FloatingNotice';
import type { MensajeEnPantalla } from '../../../chat/types';
import { answerWhatsappOffer, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * What the banner over the composer asks about and what an admin did with it (José 23/12, approved prototype): the
 * set is the server's offer, or what someone opened from the pill, the tab's card or a photo's menu. «Enviar» waits
 * `WHATSAPP_UNDO_MS` with «Deshacer» before anything is posted; «Ahora no» and «Deshacer» leave them waiting a week.
 * It lives with the conversation, so switching tabs during those 5 s does not cancel the send.
 */
export type WhatsappAskPhase = 'ask' | 'undo' | 'posting';
/** What «Enviar» froze: these go, the rest wait. */
export type WhatsappCommit = { chatId: string; target: WhatsappTarget; seqs: number[]; rest: number[]; choice: WhatsappChoice; message: string; fromOffer: boolean; key: string };

/** The chats whose pill was closed with × in this page's life: the tab's card still shows them. */
const hiddenPills = new Set<string>();
const ALREADY_GONE: readonly (WhatsappForwardStatus | undefined)[] = ['sent', 'sending'];

export function choiceOf(view: ClientWhatsappView, key: string | null): WhatsappChoice | undefined {
  return view.choices.find((one) => one.key === key) ?? view.choices.find((one) => one.key === view.default_key) ?? view.choices[0];
}

/** A photo or video of the chat that can go to the group: the server's own rule (`whatsappOffer` in shared). */
export function isWhatsappForwardable(message: MensajeEnPantalla): boolean {
  const media = message.media;
  if (message.estado || message.deletedAt || !media?.mediaId || media.animated) return false;
  if (message.kind === 'image') return Boolean(media.mime?.startsWith('image/'));
  return message.kind === 'video' && Boolean(media.mime?.startsWith('video/'));
}

/** Photos and videos among these seqs, by the chat's own messages (one not loaded counts as a photo). */
export function countsOf(seqs: readonly number[], bySeq: ReadonlyMap<number, MensajeEnPantalla>): { photos: number; videos: number } {
  const videos = seqs.filter((seq) => bySeq.get(seq)?.kind === 'video').length;
  return { photos: seqs.length - videos, videos };
}

const sortedUnique = (seqs: readonly number[]) => [...new Set(seqs)].sort((a, b) => a - b);

/** Which seqs the banner asks about: what someone opened, else the offer nobody answered here (a failed one comes back). */
function useAskSet(offer: WhatsappOffer | null, chatId: string) {
  const [manual, setManual] = useState<{ chatId: string; seqs: number[] } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const offerKey = offer ? `${chatId}:${offer.seqs.join(',')}` : '';
  const manualSeqs = manual?.chatId === chatId ? manual.seqs : null;
  const offerSeqs = offer && (offer.failed || offerKey !== dismissed) ? offer.seqs : null;
  const seqs = manualSeqs ?? offerSeqs;
  const fromOffer = !manualSeqs && Boolean(offerSeqs);
  const key = manualSeqs ? `${chatId}:${manualSeqs.join(',')}:manual` : offerSeqs ? offerKey : '';
  const open = useCallback((chosen: readonly number[]) => setManual({ chatId, seqs: sortedUnique(chosen) }), [chatId]);
  /** Answered: a set someone opened closes; the offer stays hidden until the server sends another. */
  const close = useCallback((answered: { fromOffer: boolean; key: string }) => {
    setManual(null);
    if (answered.fromOffer) setDismissed(answered.key);
  }, []);
  return { seqs, fromOffer, key, open, close };
}

type Form = { key: string; unpicked: ReadonlySet<number>; text: string; captionOpen: boolean; error: string | null };
const blankForm = (key: string): Form => ({ key, unpicked: new Set(), text: '', captionOpen: false, error: null });

/** The thumbnails left out, the optional message and the last error, for one ask set; another set starts blank. */
function useAskForm(key: string) {
  const [form, setForm] = useState<Form>(() => blankForm(''));
  const current = form.key === key ? form : blankForm(key);
  const patchFor = useCallback((at: string, change: Partial<Form>) => setForm((before) => ({ ...(before.key === at ? before : blankForm(at)), ...change })), []);
  const toggle = (seq: number) => {
    const unpicked = new Set(current.unpicked);
    if (!unpicked.delete(seq)) unpicked.add(seq);
    patchFor(key, { unpicked });
  };
  return { current, patchFor, toggle };
}

/** «Enviar» → 5 s with «Deshacer» → the POSTs. Leaving the chat (unmount) calls it off: nothing leaves. */
function useUndoSend(onDone: (commit: WhatsappCommit, failed: string | null) => void) {
  const [phase, setPhase] = useState<WhatsappAskPhase>('ask');
  const [commit, setCommit] = useState<WhatsappCommit | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (phase !== 'undo' || !commit) return undefined;
    const timer = setTimeout(() => {
      setPhase('posting');
      const { target, choice } = commit;
      const body = { seqs: commit.seqs, answer: 'send' as const, groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}), ...(commit.message ? { message: commit.message } : {}) };
      // The rest wait only once the picked ones went: a refused send keeps the whole set for «Reintentar».
      void answerWhatsappOffer(target, body).then(async (failed) => {
        if (!failed && commit.rest.length) await answerWhatsappOffer(target, { seqs: commit.rest, answer: 'later' });
        setPhase('ask');
        setCommit(null);
        done.current(commit, failed);
      });
    }, WHATSAPP_UNDO_MS);
    return () => clearTimeout(timer);
  }, [phase, commit]);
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

export function useWhatsappAsk({ view, target, chatId, messages, reload }: Params) {
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [notice, notify] = useFloatingNotice();
  const ask = useAskSet(view?.offer ?? null, chatId);
  const form = useAskForm(ask.key);
  const pill = usePillHidden(chatId);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const undoSend = useUndoSend((commit, failed) => {
    if (failed) form.patchFor(commit.key, { error: failed });
    else {
      ask.close(commit);
      notify(`Enviadas a «${commit.choice.group.name}»`);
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
    undoSend.start({ chatId, target, seqs: picked, rest: ask.seqs.filter((seq) => !picked.includes(seq)), choice, message: form.current.text.trim(), fromOffer: ask.fromOffer, key: ask.key });
  };
  const undo = () => {
    const frozen = undoSend.cancel();
    if (!frozen) return;
    ask.close(frozen);
    leaveWaiting(sortedUnique([...frozen.seqs, ...frozen.rest]), frozen.target, 'No se envió nada: quedan pendientes');
  };
  const open = useCallback((chosen: readonly number[]) => (idle && chosen.length ? ask.open(chosen) : undefined), [idle, ask.open]);
  const menu = useMenuOffer({ view, messages, open });
  const mine = undoSend.commit?.chatId === chatId ? undoSend.commit : null;
  return {
    view, choice, choices: view?.choices ?? [], notice, open, later, send, undo, offerFor: menu.offerFor, bySeq: menu.bySeq, marks: menu.marks,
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
function bannerState({ view, target, choice, ask, form, pillHidden, frozen }: BannerInputs) {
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
    pillShown: ready && !shown && !pillHidden && Boolean(view?.pending?.seqs.length),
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
        return Boolean(message && isWhatsappForwardable(message) && !ALREADY_GONE.includes(marks.get(seq)?.status));
      });
      return all.length ? () => void open(all) : undefined;
    },
    [view, messages, bySeq, marks, open]
  );
  return { offerFor, bySeq, marks };
}

export type WhatsappAsk = ReturnType<typeof useWhatsappAsk>;
