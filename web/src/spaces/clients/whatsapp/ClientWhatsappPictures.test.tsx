import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MensajeEnPantalla } from '../../../chat/types';
import { crearColaDeArchivos } from '../../../chat/colaDeArchivos';
import { ClientWhatsappTab } from './ClientWhatsappWeb';
import type { ClientWhatsappView } from './clientWhatsappStore';

/**
 * José 29/12, CORPORACION COPSAC · OBRA AUCALLAMA: the photos Obrix sent showed as a 110 px thumbnail under a caption
 * bigger than the picture, and a tap did nothing. Now they are the chat's photo bubble and open its viewer.
 */
afterEach(() => vi.unstubAllGlobals());

const GROUP = { id: '120363000000000001@g.us', name: 'OBRA AUCALLAMA' };
const AT = '2026-12-29T15:00:00.000Z';
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-copsac' };
const photo = (seq: number): MensajeEnPantalla => ({ chatId: 'c1', seq, senderId: 'jose', clientKey: `k${seq}`, kind: 'image', media: { mediaId: `m${seq}`, url: `https://storage.test/${seq}.jpg`, thumbUrl: `https://storage.test/${seq}-t.jpg`, mime: 'image/jpeg', width: 1200, height: 1600 }, at: AT });
const bySeq = new Map([photo(1), photo(2), photo(3)].map((one) => [one.seq, one] as const));
const entry = (id: string, seqs: number[], text: string, at: string) => ({ id, kind: 'files' as const, text, files: seqs.map((seq) => ({ seq, kind: 'image' })), group: GROUP.name, by: 'J zamora', status: 'sent' as const, at });
const view = (over: Partial<ClientWhatsappView>): ClientWhatsappView => ({ choices: [{ key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }], default_key: GROUP.id, can_write: true, offer: null, pending: null, marks: [], log: [], ...over });
const queue = () => crearColaDeArchivos({ subir: async () => ({ ok: true }), preparar: async (file) => ({ archivo: file, nombre: file.name, mime: file.type }), crearVista: () => null, revocarVista: () => undefined, uuid: () => 'u1', ahora: () => AT });
const tab = (over: Partial<ClientWhatsappView>) => <ClientWhatsappTab view={view(over)} target={target} chatId="c1" queue={queue()} bySeq={bySeq} onChanged={vi.fn()} onSendPending={vi.fn()} />;

describe('ClientWhatsappTab · photos as the chat draws them (José 29/12)', () => {
  it('a sent photo is the chat’s photo bubble, its caption at the chat’s size, its ✓ kept', () => {
    // Act
    render(tab({ log: [entry('e1', [1], 'Unidad 2: Final', '2026-12-29T15:00:00.000Z')] }));
    // Assert
    const bubble = screen.getByTestId('whatsapp-abrir-e1-0');
    expect(bubble.style.width).toBe('300px');
    expect(bubble.querySelector('img')).toHaveAttribute('src', 'https://storage.test/1-t.jpg');
    expect(screen.getByTestId('whatsapp-texto-e1').className).toContain('var(--chat-font');
    expect(screen.getByTestId('whatsapp-texto-e1').className).not.toContain('text-[15px]');
    expect(screen.getByLabelText('Enviado')).toBeInTheDocument();
  });

  it('a tap opens the chat’s viewer on it, swiping across every photo of the tab', async () => {
    // Arrange
    const group = { people: [], messages: [{ id: 'g1', group: GROUP.name, at: '2026-12-29T16:00:00.000Z', author: 'Rosa', kind: 'image', media: { url: 'https://storage.test/g1.jpg', mime: 'image/jpeg' } }] };
    render(tab({ log: [entry('e1', [1], 'Unidad 2: Final', '2026-12-29T15:00:00.000Z'), entry('e2', [2, 3], 'Inicio volquete 3', '2026-12-29T15:30:00.000Z')], group }));
    // Act
    await userEvent.click(screen.getByTestId('whatsapp-album-foto-3'));
    // Assert: the album's second photo is the tab's third of four.
    expect(screen.getByTestId('visor-fotos')).toBeInTheDocument();
    expect(screen.getByTestId('visor-posicion').textContent).toMatch(/3\D+4/);
  });

  it('the group’s own photo is drawn whole too, and opens in the same gallery', async () => {
    // Arrange
    const group = { people: [], messages: [{ id: 'g1', group: GROUP.name, at: '2026-12-29T16:00:00.000Z', author: 'Rosa', kind: 'image', text: 'Llegó', media: { url: 'https://storage.test/g1.jpg', mime: 'image/jpeg', width: 800, height: 600 } }] };
    render(tab({ log: [entry('e1', [1], 'Unidad 2: Final', '2026-12-29T15:00:00.000Z')], group }));
    // Act
    await userEvent.click(screen.getByTestId('whatsapp-abrir-g1'));
    // Assert
    expect(screen.getByTestId('whatsapp-abrir-g1').style.width).toBe('300px');
    expect(screen.getByTestId('visor-posicion').textContent).toMatch(/2\D+2/);
  });

  it('a document that went keeps its small tile, and a line without photos stays as it was', () => {
    // Arrange
    const pdf = { id: 'e3', kind: 'files' as const, files: [{ seq: 60, kind: 'file' }], group: GROUP.name, by: 'J zamora', status: 'sent' as const, at: AT };
    // Act
    render(tab({ log: [pdf] }));
    // Assert
    expect(screen.queryByTestId('whatsapp-abrir-e3-0')).toBeNull();
    expect(screen.getByTestId('whatsapp-entrada-e3').textContent).toContain('Archivo');
  });
});
