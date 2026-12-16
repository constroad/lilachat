import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientWorkspace } from '@lilachat/shared';
import { SettingsPanel, type SettingsPanelProps } from './SettingsPanel';

const space = (over: Partial<ClientWorkspace> = {}) => ({ id: 's1', name: 'Test', role: 'admin', members: 12, pendingRequests: 2, joinCode: 'TEST-8355', status: 'active', ...over }) as ClientWorkspace;
const spaceOn = () => ({ members: vi.fn(), requests: vi.fn(), settings: vi.fn(), channels: vi.fn(), apps: vi.fn(), invite: vi.fn(), switch: vi.fn() });

const panel = (over: Partial<SettingsPanelProps> = {}) => {
  const props: SettingsPanelProps = { jwt: 'jwt', userId: 'u1', me: { name: 'Ana Torres', phone: '999000111' }, phone: false, width: 370, space: null, superadmin: false, onNotice: vi.fn(), onSignOut: vi.fn(), onClose: vi.fn(), onEnterIncognito: vi.fn(), onStarred: vi.fn(), onMedia: vi.fn(), ...over };
  render(<SettingsPanel {...props} />);
  return props;
};

/** «Ajustes», option B of `out_o9/v7` (José 16/12): nothing of the old panel is lost, it only changes place. */
describe('SettingsPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ on: true, mode: 'auto', lastSeenHidden: false, spaces: [] }), { status: 200 })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('my profile goes first, then the space with its shortcuts, and the rows say what they are set to', () => {
    // Arrange / Act
    localStorage.setItem('lilachat.tema', 'dark');
    panel({ space: { space: space(), apps: ['Inframaq'], on: spaceOn() } });
    // Assert
    const profile = screen.getByTestId('ajustes-perfil');
    const card = screen.getByTestId('ajustes-del-espacio');
    expect(profile).toHaveTextContent('Ana Torres');
    expect(profile.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card).toHaveTextContent('Admin · 12 miembros');
    expect(screen.getByTestId('ajustes-apariencia')).toHaveTextContent('Oscuro');
    expect(screen.getByTestId('ajustes-letra')).toHaveTextContent('Mediana');
  });

  it('without a space there is no space card', () => {
    panel();
    expect(screen.queryByTestId('ajustes-del-espacio')).toBeNull();
  });

  it('each row opens its page and the arrow brings the list back', async () => {
    // Arrange
    panel({ superadmin: true });
    const pages: [string, string[]][] = [
      ['ajustes-perfil', ['btn-estado']],
      ['ajustes-notificaciones', ['interruptor-vista-previa', 'btn-notificaciones']],
      ['ajustes-apariencia', ['tema-light', 'tema-dark', 'tema-system']],
      ['ajustes-letra', ['letra-medium']],
      ['ajustes-privacidad', ['btn-bloqueo-pantalla', 'interruptor-confirmaciones-lectura', 'btn-contactos-bloqueados']],
      ['ajustes-chats', ['sw-grupos-como-lista', 'ajustes-medios']],
      ['ajustes-ayuda', ['version-web', 'btn-incognitos', 'btn-usuarios-lilachat']],
    ];
    for (const [row, inside] of pages) {
      // Act
      await userEvent.click(screen.getByTestId(row));
      // Assert
      for (const testId of inside) expect(screen.getByTestId(testId)).toBeInTheDocument();
      await userEvent.click(screen.getByTestId('ajustes-volver'));
      expect(screen.getByTestId('btn-salir')).toBeInTheDocument();
    }
    for (const testId of ['btn-fondo-del-chat', 'btn-almacenamiento', 'ajustes-destacados', 'btn-borrar-cuenta']) expect(screen.getByTestId(testId)).toBeInTheDocument();
  });

  it('the shortcuts and the space page lead to their windows, requests included', async () => {
    // Arrange
    const on = spaceOn();
    panel({ space: { space: space(), apps: [], on } });
    // Act
    for (const key of ['members', 'channels', 'apps', 'invite']) await userEvent.click(screen.getByTestId(`atajo-espacio-${key}`));
    await userEvent.click(screen.getByTestId('ajustes-espacio-cabecera'));
    await userEvent.click(screen.getByTestId('ajustes-espacio-requests'));
    await userEvent.click(screen.getByTestId('ajustes-espacio-settings'));
    await userEvent.click(screen.getByTestId('ajustes-espacio-switch'));
    // Assert
    for (const key of ['members', 'channels', 'apps', 'invite', 'requests', 'settings', 'switch'] as const) expect(on[key]).toHaveBeenCalledTimes(1);
  });

  it('a member has no settings, requests or invite without a code', async () => {
    panel({ space: { space: space({ role: 'member', joinCode: undefined }), apps: [], on: spaceOn() } });
    expect(screen.queryByTestId('atajo-espacio-invite')).toBeNull();
    await userEvent.click(screen.getByTestId('ajustes-espacio-cabecera'));
    expect(screen.queryByTestId('ajustes-espacio-settings')).toBeNull();
    expect(screen.queryByTestId('ajustes-espacio-requests')).toBeNull();
  });

  it('Escape on a page goes back to the list; on the list it closes', async () => {
    const props = panel();
    await userEvent.click(screen.getByTestId('ajustes-privacidad'));
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('btn-salir')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
