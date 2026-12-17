import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTATION_TEXT } from '@lilachat/shared';
import { useState } from 'react';
import type { EstadoDeGrabadora, NotaDeVozGrabada } from '../useGrabadoraDeVoz';

const note: NotaDeVozGrabada = { file: new File(['sound'], 'nota.webm', { type: 'audio/webm' }), ms: 4000, onda: [1] };
vi.mock('../useGrabadoraDeVoz', () => ({
  useGrabadoraDeVoz: () => {
    const [estado, setEstado] = useState<EstadoDeGrabadora>({ fase: 'quieta' });
    return { estado, empezar: async () => setEstado({ fase: 'grabando', ms: 4000 }), terminar: async (cancelar: boolean) => (setEstado({ fase: 'quieta' }), cancelar ? null : note), limpiarError: () => undefined };
  },
}));
import { Composer } from '../Composer';
import { dictations, recordingKinds } from './dictate';
import { feedVoice, liveVoice } from './liveVoice';

const onNote = vi.fn();
const bar = (jwt: string | undefined = 'jwt') => <Composer chatId="planta" onSend={() => undefined} onCreateEvent={() => undefined} onCreatePoll={() => undefined} onElegirArchivos={() => undefined} onNotaDeVoz={onNote} jwtParaEnlaces={jwt} />;
const tap = async (id: string) => act(async () => void fireEvent.click(screen.getByTestId(id)));
const answers = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

describe('«Audio | Texto» while recording (José 17/12)', () => {
  beforeEach(() => {
    localStorage.clear();
    onNote.mockReset();
    dictations.forget();
    recordingKinds.forget();
    return recordingKinds.refresh(async () => ({ kinds: ['audio', 'text'] }));
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('audio goes as always, and the light is on only while it records', async () => {
    render(bar());
    await tap('btn-microfono');
    act(() => feedVoice(-12));
    expect(liveVoice()).toMatchObject({ on: true, level: 1, bars: [1] });
    await tap('btn-enviar-grabacion');
    expect([onNote.mock.calls, liveVoice().on]).toEqual([[[note]], false]);
  });

  it('text stays in the field after what was written, and nothing is sent', async () => {
    localStorage.clear();
    answers(200, { text: 'Ya terminamos la base.' });
    render(bar());
    await tap('btn-microfono');
    await tap('grabar-como-text');
    await tap('btn-enviar-grabacion');
    await waitFor(() => expect((screen.getByTestId('input-mensaje') as HTMLTextAreaElement).value).toBe('Ya terminamos la base.'));
    expect(onNote).not.toHaveBeenCalled();
  });

  it('what could not be written can still go as audio', async () => {
    answers(503, { message: 'Ahora no.' });
    render(bar());
    await tap('btn-microfono');
    await tap('grabar-como-text');
    await tap('btn-enviar-grabacion');
    expect(await screen.findByText('Ahora no.')).toBeInTheDocument();
    await tap('btn-enviar-como-audio');
    expect(onNote).toHaveBeenCalledWith(expect.objectContaining(note));
    expect(screen.getByTestId('input-mensaje')).toBeInTheDocument();
  });

  it('without signal it says so and keeps the audio', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('network'))));
    render(bar());
    await tap('btn-microfono');
    await tap('grabar-como-text');
    await tap('btn-enviar-grabacion');
    expect(await screen.findByText(DICTATION_TEXT.noSignal)).toBeInTheDocument();
    expect(screen.getByTestId('btn-enviar-como-audio')).toBeInTheDocument();
  });

  it('while nobody can write notes, recording is the same with only audio', async () => {
    recordingKinds.forget();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ kinds: ['audio'] }), { status: 200 })));
    render(bar());
    await tap('btn-microfono');
    expect([screen.queryByTestId('grabar-como-audio'), screen.queryByTestId('onda-en-vivo') === null]).toEqual([null, false]);
  });

  it('where nothing may leave the chat, there is no choice', async () => {
    render(bar(''));
    await tap('btn-microfono');
    expect(screen.queryByTestId('grabar-como-text')).toBeNull();
  });
});
