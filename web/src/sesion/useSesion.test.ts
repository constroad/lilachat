import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSesion } from './useSesion';

/**
 * El arranque con sesión guardada (W3a, 19/10): hasta que la cookie se canjea
 * no hay token, y lo que se pida en ese rato vuelve 401. Esos 401 NO son una
 * sesión vencida: esperan la misma renovación. Antes, el segundo cerraba la
 * sesión —y en una web vinculada, la desvinculaba—.
 */
const PERFIL = { userId: 'u1', phone: '902049935', name: 'José', deviceId: 'vinculado-1' };

let salidas = 0;
let renovaciones = 0;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('lilachat.perfil', JSON.stringify(PERFIL));
  salidas = 0;
  renovaciones = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/auth/salir')) {
        salidas += 1;
        return new Response(null, { status: 204 });
      }
      if (String(url).includes('/auth/session')) {
        renovaciones += 1;
        await new Promise((listo) => setTimeout(listo, 50));
        return new Response(JSON.stringify({ jwt: `jwt-${renovaciones}` }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    })
  );
});

afterEach(() => vi.unstubAllGlobals());

describe('useSesion: los 401 del arranque', () => {
  it('dos 401 sin token todavía esperan la MISMA renovación y no cierran la sesión', async () => {
    const { result } = renderHook(() => useSesion());
    let tokens: (string | null)[] = [];
    await act(async () => {
      tokens = await Promise.all([result.current.manejar401(), result.current.manejar401()]);
    });
    expect(tokens).toEqual(['jwt-1', 'jwt-1']);
    expect(renovaciones).toBe(1);
    expect(salidas).toBe(0);
    expect(localStorage.getItem('lilachat.perfil')).not.toBeNull();
  });

  it('con token: un 401 renueva; otro con el MISMO token solo corta ese pedido, sin desvincular', async () => {
    const { result } = renderHook(() => useSesion());
    await waitFor(() => expect(result.current.credential?.jwt).toBe('jwt-1'));
    const conElTokenUno = result.current.manejar401;
    await act(async () => {
      expect(await conElTokenUno()).toBe('jwt-2');
    });
    await act(async () => {
      expect(await conElTokenUno()).toBeNull();
    });
    expect(salidas).toBe(0);
    expect(localStorage.getItem('lilachat.perfil')).not.toBeNull();
  });

  it('la renovación rechazada (401) olvida la sesión en este navegador SIN pedir al server que la desvincule', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/auth/salir')) {
          salidas += 1;
          return new Response(null, { status: 204 });
        }
        if (String(url).includes('/auth/session')) return new Response(JSON.stringify({ message: 'x' }), { status: 401 });
        return new Response('{}', { status: 200 });
      })
    );
    const { result } = renderHook(() => useSesion());
    await waitFor(() => expect(result.current.credential).toBeNull());
    expect(salidas).toBe(0);
    expect(localStorage.getItem('lilachat.perfil')).toBeNull();
  });
});

describe('useSesion: cerrar sesión', () => {
  it('borra los borradores de los chats: eran de quien se fue', async () => {
    localStorage.setItem('lilachat.draft.general', 'sin enviar');
    const { result } = renderHook(() => useSesion());
    await waitFor(() => expect(result.current.credential?.jwt).toBe('jwt-1'));
    act(() => result.current.logout());
    expect(localStorage.getItem('lilachat.draft.general')).toBeNull();
    expect(localStorage.getItem('lilachat.perfil')).toBeNull();
  });

  it('«Cerrar sesión» sí le pide al server desvincular este navegador', async () => {
    const { result } = renderHook(() => useSesion());
    await waitFor(() => expect(result.current.credential?.jwt).toBe('jwt-1'));
    act(() => result.current.logout());
    await waitFor(() => expect(salidas).toBe(1));
  });
});

describe('useSesion: a renewal that fails or never answers (José 17/12: the PWA stayed loading over 20 s)', () => {
  const answerSession = (answer: (attempt: number, signal?: AbortSignal | null) => Promise<Response>) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (!String(url).includes('/auth/session')) return new Response('{}', { status: 200 });
      renovaciones += 1;
      return answer(renovaciones, init?.signal);
    }));
  const signedIn = () => new Response(JSON.stringify({ jwt: 'jwt-ok' }), { status: 200 });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('a 503 is asked again in about a second, not in 15', async () => {
    answerSession(async (attempt) => (attempt === 1 ? new Response('{}', { status: 503 }) : signedIn()));
    const { result } = renderHook(() => useSesion());
    await act(async () => { await vi.advanceTimersByTimeAsync(1_500); });
    expect(result.current.credential?.jwt).toBe('jwt-ok');
    expect(renovaciones).toBe(2);
  });

  it('one that never answers is cut at 20 s and a fresh one goes out', async () => {
    answerSession((attempt, signal) =>
      attempt === 1
        ? new Promise((_, refuse) => signal?.addEventListener('abort', () => refuse(new Error('aborted'))))
        : Promise.resolve(signedIn()));
    const { result } = renderHook(() => useSesion());
    await act(async () => { await vi.advanceTimersByTimeAsync(19_900); });
    expect(renovaciones).toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1_600); });
    expect(result.current.credential?.jwt).toBe('jwt-ok');
    expect(localStorage.getItem('lilachat.perfil')).not.toBeNull();
  });

  it('a server that stays down is not hammered: the retries space out', async () => {
    answerSession(async () => new Response('{}', { status: 503 }));
    renderHook(() => useSesion());
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(renovaciones).toBeGreaterThanOrEqual(5);
    expect(renovaciones).toBeLessThanOrEqual(8);
  });

  it('with the token in hand it stops asking', async () => {
    answerSession(async () => signedIn());
    renderHook(() => useSesion());
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(renovaciones).toBe(1);
  });
});
