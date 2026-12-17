import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { TALK_TEXT } from '@lilachat/shared';
import type { EstadoDeGrabadora, NotaDeVozGrabada } from '../useGrabadoraDeVoz';
import type { ChatCommands } from '../commands/useChatCommands';

const recorder = { started: 0, stopped: [] as boolean[] };
vi.mock('../useGrabadoraDeVoz', () => ({
  useGrabadoraDeVoz: () => {
    const [estado, setEstado] = useState<EstadoDeGrabadora>({ fase: 'quieta' });
    return {
      estado,
      empezar: async () => (recorder.started += 1, setEstado({ fase: 'grabando', ms: 0 })),
      terminar: async (cancelar: boolean): Promise<NotaDeVozGrabada | null> => (recorder.stopped.push(cancelar), setEstado({ fase: 'quieta' }), cancelar ? null : { file: new File(['s'], 'n.webm', { type: 'audio/webm' }), ms: 3000, onda: [] }),
      limpiarError: () => undefined,
    };
  },
}));
import { TalkBar } from './TalkBar';
import { feedVoice } from './liveVoice';

const asked: Record<string, unknown>[] = [];
const shared: string[] = [];
function commandsFake(): ChatCommands {
  return {
    jwt: 'jwt',
    chatId: 'c1',
    appAnswers: { track: async (_start: unknown, call: () => Promise<unknown>) => (await call(), true) },
    share: async (commandId: string) => (shared.push(commandId), null),
  } as unknown as ChatCommands;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
/** One phrase said: a second of voice and the quiet after it. */
async function speak() {
  vi.useFakeTimers({ toFake: ['Date'] });
  for (let tick = 0; tick < 30; tick += 1) {
    vi.setSystemTime(Date.now() + 100);
    act(() => feedVoice(tick < 10 ? -15 : -80));
  }
  vi.useRealTimers();
}

describe('talking with Lila (José 17/12)', () => {
  let voice = true;
  beforeEach(() => {
    [asked.length, shared.length, recorder.started, recorder.stopped.length, voice] = [0, 0, 0, 0, true];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      setTimeout(() => this.onended?.(new Event('ended')), 0);
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/voice/transcribe')) return json(200, { text: heard.shift() ?? '' });
      if (url.endsWith('/voice/say')) return voice ? new Response('m4a', { status: 200 }) : json(503, {});
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      asked.push(body);
      const proposal = String(body.text).includes('enlaces');
      return json(200, { commandId: proposal ? 'p1' : 'a1', appId: 'lila', appName: 'Lila', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: proposal ? 'Armé los enlaces.' : 'Hoy 84 m³.', ...(proposal ? { proposal: { line: '¿Lo envío al canal?' } } : {}) } });
    }));
  });
  afterEach(() => void vi.unstubAllGlobals());
  let heard: string[] = [];

  it('listens, asks as /lila said aloud, plays her voice and listens again; closing says how long', async () => {
    heard = ['¿Cuántos cubos salieron?'];
    const onEnd = vi.fn();
    render(<TalkBar commands={commandsFake()} appId="lila" onEnd={onEnd} />);
    await waitFor(() => expect(recorder.started).toBe(1));
    expect(screen.getByTestId('lo-dicho')).toHaveTextContent(TALK_TEXT.listening);
    await speak();
    await waitFor(() => expect(recorder.started).toBe(2));
    expect(asked).toEqual([{ app_id: 'lila', command: 'lila', text: '¿Cuántos cubos salieron?', forms: expect.any(Number), spoken: true }]);
    fireEvent.click(screen.getByTestId('btn-terminar-conversacion'));
    expect(onEnd).toHaveBeenCalledWith(expect.stringMatching(/^Conversación de voz · \d+ s$/));
  });

  it('what she builds goes to the channel only with a yes', async () => {
    heard = ['Crea los enlaces del pedido de mañana', 'Sí, envíalos'];
    render(<TalkBar commands={commandsFake()} appId="lila" onEnd={() => undefined} />);
    await waitFor(() => expect(recorder.started).toBe(1));
    await speak();
    await waitFor(() => expect(screen.getByTestId('btn-enviar-propuesta')).toBeInTheDocument());
    expect(shared).toEqual([]);
    await waitFor(() => expect(recorder.started).toBe(2));
    await speak();
    await waitFor(() => expect(shared).toEqual(['p1']));
    expect(asked).toHaveLength(1);
  });

  it("in one's own chat with her, what one says stays there as one's message before she answers", async () => {
    heard = ['¿Qué falta despachar?'];
    const said: string[] = [];
    render(<TalkBar commands={commandsFake()} appId="lila" onEnd={() => undefined} onSaid={(text) => said.push(`${text}|${asked.length}`)} />);
    await waitFor(() => expect(recorder.started).toBe(1));
    await speak();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(said).toEqual(['¿Qué falta despachar?|0']);
  });

  it('without her voice she answers written and keeps listening', async () => {
    voice = false;
    heard = ['hola'];
    render(<TalkBar commands={commandsFake()} appId="lila" onEnd={() => undefined} />);
    await waitFor(() => expect(recorder.started).toBe(1));
    await speak();
    await waitFor(() => expect(recorder.started).toBe(2));
    expect(screen.getByTestId('btn-voz-de-lila')).toHaveAttribute('aria-pressed', 'false');
  });
});
