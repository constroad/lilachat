import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { agendaPorTelefono, suscribirAgenda } from '../contacts/agendaEnMemoria';
import { getSocket } from './socketClient';
import { getCurrentSpaceId, useCurrentSpaceId } from '../spaces/currentSpace';
import type { MentionableMember } from './useMenciones';
import { fotosPorMiembro, membresiaPorRespuesta, nombresPorMiembro, type MiembroConNombre } from './nombresDelGrupo';
import type { SpaceMemberFields } from './nombresDelGrupo';
import { pillOf } from './nombresDelGrupo';
import { BLOCKED_BY_ME_COMPOSER, chatDetailPath, memberMay, type ContactNote, memberPermissionDenied, type MemberPermission, type MemberPill } from '@lilachat/shared';
import { INCOGNITO_COMPOSER } from '@lilachat/shared';
import { readDetailCopySync, saveDetailCopy } from './chatDetailCopy';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://lilachat.constroad.com';
const PLAZO_MS = 10_000;

/** Los miembros por chat, en memoria: reabrir el grupo no vuelve a pedirlos. */
type Member = MiembroConNombre & SpaceMemberFields;
const cache = new Map<string, Member[]>();
/** Whether an admin switched nudges and winks on, read with the same detail. */
const funCache = new Map<string, boolean>();
/** What the members may do (pending 8), read with the detail. */
const permissionsCache = new Map<string, unknown>();
/** Pending 9: in a 1:1, whether I blocked the other one. */
const blockedCache = new Map<string, boolean>();
/** José 13/11: hidden in this chat's space, he only reads (`INCOGNITO_COMPOSER`). */
const incognitoCache = new Map<string, boolean>();
/** Pending 17: my note for the next time I talk to this person. */
const noteCache = new Map<string, ContactNote | undefined>();

type ChatDetail = { members?: Member[]; funAllowed?: boolean; memberPermissions?: unknown; blockedByMe?: boolean; incognito?: boolean; routines?: { contactNote?: ContactNote } };
type DetailAnswer = { status: number | null; detail: ChatDetail | null };
/** One request per chat and space at a time: the warm-up and the open chat share it. */
const detailInFlight = new Map<string, Promise<DetailAnswer>>();
/** Details the server answered in this session; the rest of the cache may be the copy on the phone. */
const answered = new Set<string>();

/** Fills the caches from the copy on the phone when this session has nothing (José 14/12). True when the detail is in hand. */
function seedFromCopy(chatId: string, membersKey: string): boolean {
  if (cache.has(membersKey)) return true;
  const copy = readDetailCopySync<ChatDetail>(membersKey);
  if (copy) storeDetail(chatId, membersKey, copy);
  return copy !== null;
}

function storeDetail(chatId: string, membersKey: string, detail: ChatDetail): void {
  cache.set(membersKey, detail.members ?? []);
  funCache.set(chatId, detail.funAllowed === true);
  permissionsCache.set(chatId, detail.memberPermissions);
  blockedCache.set(chatId, detail.blockedByMe === true);
  incognitoCache.set(chatId, detail.incognito === true);
  noteCache.set(chatId, detail.routines?.contactNote);
}

/** Asks `/detail` and fills the caches; `status` null without signal. */
function loadChatDetail(chatId: string, jwt: string, viewing: string | null | undefined): Promise<DetailAnswer> {
  const membersKey = `${chatId}@${viewing ?? ''}`;
  const pending = detailInFlight.get(membersKey);
  if (pending) return pending;
  const request = (async (): Promise<DetailAnswer> => {
    try {
      const response = await fetch(`${BASE_URL}/api${chatDetailPath(chatId, viewing ?? undefined)}`, { headers: { Authorization: `Bearer ${jwt}` }, signal: AbortSignal.timeout(PLAZO_MS) });
      if (!response.ok) return { status: response.status, detail: null };
      const detail = (await response.json()) as ChatDetail;
      storeDetail(chatId, membersKey, detail);
      answered.add(membersKey);
      saveDetailCopy(membersKey, detail);
      return { status: response.status, detail };
    } catch {
      // No signal: bubbles go without names and the membership stays as it was.
      return { status: null, detail: null };
    } finally {
      detailInFlight.delete(membersKey);
    }
  })();
  detailInFlight.set(membersKey, request);
  return request;
}

/**
 * The detail before the chat opens (José 12/12): the names, faces and the app
 * label above a bot's card arrived ~300 ms after the chat and moved every card.
 */
export function warmChatDetail(chatId: string, jwt: string): void {
  const viewing = getCurrentSpaceId();
  if (answered.has(`${chatId}@${viewing ?? ''}`)) return;
  void loadChatDetail(chatId, jwt, viewing);
}

/**
 * What the conversation needs from its members (FL3, FL9d): each member's
 * name and photo, for the author of each bubble, and whether I am still in the
 * group. ONE request per chat and session (`/api/chats/:id/detail`), and
 * another each time the server sends `chat.changed` for that group (someone
 * was added or removed, or I was). In a 1:1 it asks once too (backlog 18: the
 * thread and its chip named the other person «Alguien» and showed «?» faces);
 * membership and mentions stay group-only.
 */
export function useGrupo(
  chatId: string,
  jwt: string,
  esGrupo: boolean
): {
  nombres: Map<string, string>;
  fotos: Map<string, string>;
  soyMiembro: boolean | null;
  mencionables: (yo: string) => MentionableMember[];
  /** ¿Soy admin? Para lo que solo ellos crean (el recordatorio del grupo, 19/10). */
  soyAdmin: (yo: string) => boolean;
  /** Each member's pill: in a space, its job title and space role (design s-01). */
  roles: ReadonlyMap<string, MemberPill>;
  /** An admin switched nudges and winks on; unknown until the detail arrives. */
  funAllowed: boolean | undefined;
  /** Everyone in the chat as the detail sent them: a person's card reads their phone and photo here. */
  members: readonly MiembroConNombre[];
  /** The installed apps among the members: not people to restrict nor to assign a task. */
  appIds: ReadonlySet<string>;
  /** Pending 8: may I do it in this group? An admin always may; unknown permissions count as the defaults. */
  may: (yo: string, permission: MemberPermission) => boolean;
  /** Why I cannot write here (admins only, or I blocked this contact), or `null`. */
  sendLock: (yo: string) => string | null;
  /** Pending 17: my note for the next time I talk to this person, shown when the 1:1 opens. */
  contactNote: ContactNote | undefined;
  /** False while the first detail of this chat is on its way. */
  detailReady: boolean;
} {
  const agenda = useSyncExternalStore(suscribirAgenda, agendaPorTelefono, agendaPorTelefono);
  // A shared channel's roles and pills depend on the space it is looked from (local E2E 11/11).
  const viewing = useCurrentSpaceId();
  const membersKey = `${chatId}@${viewing ?? ''}`;
  // The copy on the phone seeds every cache below before they are read.
  const [seeded] = useState(() => seedFromCopy(chatId, membersKey));
  const [miembros, setMiembros] = useState<Member[]>(() => cache.get(membersKey) ?? []);
  const [funAllowed, setFunAllowed] = useState<boolean | undefined>(() => funCache.get(chatId));
  const [permissions, setPermissions] = useState<unknown>(() => permissionsCache.get(chatId));
  const [blockedByMe, setBlockedByMe] = useState(() => blockedCache.get(chatId) === true);
  const [incognito, setIncognito] = useState(() => incognitoCache.get(chatId) === true);
  const [contactNote, setContactNote] = useState<ContactNote | undefined>(() => noteCache.get(chatId));
  const [soyMiembro, setSoyMiembro] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);
  /** The detail is here (cached or answered, even with an error): the chat may show without it moving later. */
  const [detailReady, setDetailReady] = useState(seeded);

  // El server avisa cambios del chat: se vuelve a preguntar.
  useEffect(() => {
    const socket = getSocket();
    const alCambiar = (frame: { chatId?: string }) => {
      if (frame?.chatId !== chatId) return;
      for (const key of [...cache.keys()]) if (key.startsWith(`${chatId}@`)) cache.delete(key);
      for (const key of [...answered]) if (key.startsWith(`${chatId}@`)) answered.delete(key);
      funCache.delete(chatId);
      permissionsCache.delete(chatId);
      blockedCache.delete(chatId);
      incognitoCache.delete(chatId);
      noteCache.delete(chatId);
      setVersion((actual) => actual + 1);
    };
    socket?.on('chat.changed', alCambiar);
    return () => {
      socket?.off('chat.changed', alCambiar);
    };
  }, [chatId]);

  useEffect(() => {
    if (answered.has(membersKey)) return setDetailReady(true);
    let vigente = true;
    // A copy on the phone shows at once; the server refreshes it behind.
    setDetailReady(seedFromCopy(chatId, membersKey));
    void loadChatDetail(chatId, jwt, viewing).then(({ status, detail }) => {
      if (!vigente) return;
      setDetailReady(true);
      const membresia = status === null ? null : membresiaPorRespuesta(status);
      if (esGrupo && membresia !== null) setSoyMiembro(membresia);
      if (!detail) return;
      setMiembros(detail.members ?? []);
      setFunAllowed(detail.funAllowed === true);
      setPermissions(detail.memberPermissions);
      setBlockedByMe(detail.blockedByMe === true);
      setIncognito(detail.incognito === true);
      setContactNote(detail.routines?.contactNote);
    });
    return () => {
      vigente = false;
    };
  }, [chatId, membersKey, viewing, jwt, esGrupo, version]);

  const nombres = useMemo(() => nombresPorMiembro(miembros, agenda), [miembros, agenda]);
  const fotos = useMemo(() => fotosPorMiembro(miembros), [miembros]);
  /** A quiénes se puede mencionar con «@» (18/10): los del grupo, sin mí. */
  const lista = useMemo(() => [...nombres].map(([id, nombre]) => ({ id, nombre, foto: fotos.get(id) })), [nombres, fotos]);
  const mencionables = useCallback((yo: string) => lista.filter((uno) => uno.id !== yo), [lista]);
  const soyAdmin = useCallback((yo: string) => miembros.some((uno) => uno.id === yo && uno.role === 'admin'), [miembros]);
  /** Each member's role, for the pill next to their name in the Slack format (design `s-01`). */
  const appIds = useMemo(() => new Set(miembros.filter((member) => member.app).map((member) => member.id)), [miembros]);
  const roleById = useMemo(() => new Map<string, MemberPill>(miembros.map((member) => [member.id, pillOf(member)])), [miembros]);
  const may = useCallback((yo: string, permission: MemberPermission) => !esGrupo || memberMay({ permission, role: soyAdmin(yo) ? 'admin' : 'member', permissions }), [esGrupo, soyAdmin, permissions]);
  // Only once the members arrived: an admin must not see the lock flash while the detail loads.
  const sendLock = useCallback((yo: string) => (incognito ? INCOGNITO_COMPOSER : blockedByMe ? BLOCKED_BY_ME_COMPOSER : miembros.length && !may(yo, 'sendMessages') ? memberPermissionDenied('sendMessages') : null), [incognito, blockedByMe, miembros.length, may]);
  return { nombres, fotos, soyMiembro, mencionables, soyAdmin, roles: roleById, funAllowed, members: miembros, appIds, may, sendLock, contactNote, detailReady };
}
