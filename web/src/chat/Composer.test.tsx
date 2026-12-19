import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer } from './Composer';
import type { ContextoDelComposer } from './Composer';

vi.mock('./voice/dictate', async (importOriginal) => ({ ...(await importOriginal<typeof import('./voice/dictate')>()), useTalks: (jwt?: string) => Boolean(jwt) }));
vi.mock('./voice/TalkBar', () => ({ TalkBar: ({ appId }: { appId: string }) => <div data-testid="barra-de-conversacion">{appId}</div> }));

const ANA = { id: 'u-ana', nombre: 'Ana' };
const EDITING: ContextoDelComposer = { tipo: 'edicion', titulo: 'Editando', texto: 'mensaje viejo', clave: 'k1' };

type ComposerProps = Partial<Parameters<typeof Composer>[0]> & { chatId: string };

const composer = ({ chatId, ...rest }: ComposerProps, onSend = vi.fn()) => (
  <Composer chatId={chatId} onSend={onSend} onCreateEvent={() => undefined} onCreatePoll={() => undefined} onElegirArchivos={() => undefined} {...rest} />
);

const field = () => screen.getByTestId('input-mensaje') as HTMLTextAreaElement;

describe('Composer: the text is per chat (José, 25/10)', () => {
  beforeEach(() => localStorage.clear());

  it('the field is empty in a chat without a draft, and each chat gets its own text back', async () => {
    const user = userEvent.setup();
    const { rerender } = render(composer({ chatId: 'general' }));
    await user.type(field(), 'hola equipo');

    rerender(composer({ chatId: 'administracion' }));
    expect(field().value).toBe('');
    await user.type(field(), 'factura pendiente');

    rerender(composer({ chatId: 'general' }));
    expect(field().value).toBe('hola equipo');
    rerender(composer({ chatId: 'administracion' }));
    expect(field().value).toBe('factura pendiente');
  });

  it('the draft survives reopening the page: it is saved as it is typed', async () => {
    const user = userEvent.setup();
    const first = render(composer({ chatId: 'general' }));
    await user.type(field(), 'sin enviar');
    first.unmount();

    render(composer({ chatId: 'general' }));
    expect(field().value).toBe('sin enviar');
  });

  it('sending clears the draft', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const first = render(composer({ chatId: 'general' }, onSend));
    await user.type(field(), 'listo{Enter}');
    expect(onSend).toHaveBeenCalledWith('listo', undefined);
    expect(field().value).toBe('');
    first.unmount();

    render(composer({ chatId: 'general' }));
    expect(field().value).toBe('');
  });

  it('blank text is not a draft', async () => {
    const user = userEvent.setup();
    const first = render(composer({ chatId: 'general' }));
    await user.type(field(), '   ');
    first.unmount();
    expect(localStorage.length).toBe(0);
  });

  it('the «@» of one channel does not open the field of the next one', async () => {
    const user = userEvent.setup();
    const { rerender } = render(composer({ chatId: 'general', mencionables: [ANA] }));
    await user.type(field(), '@');
    expect(screen.getByTestId('sugerencias-mencion')).toBeInTheDocument();

    rerender(composer({ chatId: 'administracion', mencionables: [ANA] }));
    expect(field().value).toBe('');
    expect(screen.queryByTestId('sugerencias-mencion')).not.toBeInTheDocument();
  });

  it('a mention chosen in one chat is not sent as a mention in the next', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const { rerender } = render(composer({ chatId: 'general', mencionables: [ANA] }, onSend));
    await user.type(field(), '@An{Enter}');
    expect(field().value).toBe('@Ana ');

    rerender(composer({ chatId: 'administracion', mencionables: [ANA] }, onSend));
    fireEvent.change(field(), { target: { value: '@Ana hola' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('@Ana hola', undefined);
  });

  it('in the same chat the chosen mention does travel', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(composer({ chatId: 'general', mencionables: [ANA] }, onSend));
    await user.type(field(), '@An{Enter}hola{Enter}');
    expect(onSend).toHaveBeenCalledWith('@Ana hola', [{ userId: 'u-ana', desde: 0, largo: 4 }]);
  });

  it('the text of a message being edited is not saved as a draft', async () => {
    const user = userEvent.setup();
    const first = render(composer({ chatId: 'general' }));
    await user.type(field(), 'borrador');
    first.rerender(composer({ chatId: 'general', contexto: EDITING }));
    expect(field().value).toBe('mensaje viejo');
    first.unmount();

    render(composer({ chatId: 'general' }));
    expect(field().value).toBe('borrador');
  });
});

describe('Composer: «:hug» and the focus (José, 30/10)', () => {
  beforeEach(() => localStorage.clear());

  it('typing «:hug» offers the hug emoji; Enter puts it in place of the word, without sending', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(composer({ chatId: 'general' }, onSend));
    // Act
    await user.type(field(), 'hola :hug');
    // Assert
    expect(await screen.findByTestId('emoji-sugerido-🤗')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(field().value).toBe('hola 🤗 ');
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sugerencias-emoji')).toBeNull();
  });

  it('a click on a suggestion also puts it; «10:30» offers nothing', async () => {
    const user = userEvent.setup();
    render(composer({ chatId: 'general' }));
    await user.type(field(), ':abrazo');
    fireEvent.mouseDown(await screen.findByTestId('emoji-sugerido-🤗'));
    expect(field().value).toBe('🤗 ');
    await user.type(field(), 'a las 10:30');
    expect(screen.queryByTestId('sugerencias-emoji')).toBeNull();
  });

  it('opening a chat on a computer leaves the cursor in the field', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    render(composer({ chatId: 'general' }));
    expect(document.activeElement).toBe(field());
  });
});

describe('Composer: pasting a picture takes what was typed (José 11/11)', () => {
  beforeEach(() => localStorage.clear());

  const paste = (file: File) => fireEvent.paste(field(), { clipboardData: { files: [file], getData: () => '' } });

  it('hands the typed text to the preview, and empties the field only once it is used', async () => {
    const user = userEvent.setup();
    const onFiles = vi.fn();
    render(composer({ chatId: 'general', onElegirArchivos: onFiles }));
    await user.type(field(), 'comprobante de hoy');
    const shot = new File(['png'], 'captura.png', { type: 'image/png' });

    paste(shot);

    expect(onFiles).toHaveBeenCalledWith([shot], expect.objectContaining({ text: 'comprobante de hoy' }));
    expect(field().value).toBe('comprobante de hoy');
    const typed = onFiles.mock.calls[0]![1] as { consume: () => void };
    act(() => typed.consume());
    expect(field().value).toBe('');
  });

  it('with an empty field there is no text to hand over', () => {
    const onFiles = vi.fn();
    render(composer({ chatId: 'general', onElegirArchivos: onFiles }));
    const shot = new File(['png'], 'captura.png', { type: 'image/png' });

    paste(shot);

    expect(onFiles).toHaveBeenCalledWith([shot], undefined);
  });
});

// José 13/11 E2E: with a photo waiting and no text the composer offered the mic, and the photo sat outside the field.
describe('Composer: photos waiting in the field', () => {
  it('a waiting photo turns the mic into «Enviar», and the thumbnail is inside the field border', () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:qa', revokeObjectURL: () => undefined }));
    const file = new File(['x'], 'foto.png', { type: 'image/png' });
    const staged = { files: [file], onRemove: () => undefined, onPreview: () => undefined, onSend: () => undefined };
    render(composer({ chatId: 'general', onNotaDeVoz: () => undefined, staged }));
    expect(screen.queryByTestId('btn-microfono')).toBeNull();
    expect(screen.getByTestId('btn-enviar')).toBeEnabled();
    expect(screen.getByTestId('adjuntos-en-espera').parentElement).toContainElement(screen.getByTestId('input-mensaje'));
  });
});

describe("Composer: one's own chat with Lila (José 17/12)", () => {
  beforeEach(() => localStorage.clear());
  const commandsOf = (runIfCommand: (line: string) => Promise<boolean | 'not-command'>) =>
    ({ enabled: true, jwt: '', chatId: 'lila-dm', answers: [], dismiss: () => undefined, appAnswers: { showForm: () => undefined }, suggestions: [], activeCommand: null, prompt: null, onType: () => undefined, onKey: () => false, runIfCommand, actions: [], buttons: [], loadActions: () => undefined }) as unknown as NonNullable<Parameters<typeof Composer>[0]['commands']>;

  it('a plain line goes to her only as one /lila (the server keeps it as mine); a «/» line is only its command', async () => {
    const user = userEvent.setup();
    const run = vi.fn(async () => true as const);
    const onSend = vi.fn();
    render(composer({ chatId: 'lila-dm', commands: commandsOf(run), ownLila: 'agentes' }, onSend));
    await user.type(field(), 'cuánto cemento queda{Enter}');
    expect(run).toHaveBeenCalledWith('/obrix cuánto cemento queda');
    await user.type(field(), '/despacho 4{Enter}');
    expect(run).toHaveBeenLastCalledWith('/despacho 4');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('without signal the line goes back to the field', async () => {
    const user = userEvent.setup();
    render(composer({ chatId: 'lila-dm', commands: commandsOf(vi.fn(async () => false as const)), ownLila: 'agentes' }));
    await user.type(field(), 'hola{Enter}');
    await vi.waitFor(() => expect(field().value).toBe('hola'));
  });

  it('the pill «Hablar con Obrix» shows in the own chat while the field is empty, and opens the talk (José 18/12)', async () => {
    const user = userEvent.setup();
    render(composer({ chatId: 'lila-dm', commands: commandsOf(vi.fn(async () => true as const)), ownLila: 'agentes', jwtParaEnlaces: 'jwt' }));
    expect(screen.getByTestId('hablar-con-obrix')).toHaveTextContent('Hablar con Obrix');
    await user.type(field(), 'hola');
    expect(screen.queryByTestId('hablar-con-obrix')).toBeNull();
    await user.clear(field());
    await user.click(screen.getByTestId('hablar-con-obrix'));
    expect(screen.getByTestId('barra-de-conversacion')).toHaveTextContent('agentes');
    expect(screen.queryByTestId('hablar-con-obrix')).toBeNull();
  });

  it('no pill elsewhere, nor in the own chat when the talk is not available', () => {
    render(composer({ chatId: 'general', commands: commandsOf(vi.fn(async () => true as const)), jwtParaEnlaces: 'jwt' }));
    expect(screen.queryByTestId('hablar-con-obrix')).toBeNull();
    cleanup();
    render(composer({ chatId: 'lila-dm', commands: commandsOf(vi.fn(async () => true as const)), ownLila: 'agentes' }));
    expect(screen.queryByTestId('hablar-con-obrix')).toBeNull();
  });

  it('elsewhere a plain line is only a message', async () => {
    const user = userEvent.setup();
    const run = vi.fn(async () => 'not-command' as const);
    const onSend = vi.fn();
    render(composer({ chatId: 'general', commands: commandsOf(run) }, onSend));
    await user.type(field(), 'hola{Enter}');
    expect(run).toHaveBeenCalledWith('hola');
  });
});
