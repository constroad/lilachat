import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRail } from './AppRail';

/** The desk's rail (One UI batch 3, prototype `out_o9/v5`): the phone bar's tabs, no spaces, me at the foot. */
const me = { name: 'José', phone: '902049935' };

describe('AppRail', () => {
  it('personal: Chats, Llamadas, Pendientes and Encuestas, each picked by its tab', async () => {
    const onPick = vi.fn();
    render(<AppRail place="personal" active="chats" me={me} onPick={onPick} onHome={vi.fn()} onSettings={vi.fn()} />);
    for (const tab of ['chats', 'calls', 'agenda', 'encuestas'] as const) {
      await userEvent.click(screen.getByTestId(`riel-${tab}`));
      expect(onPick).toHaveBeenLastCalledWith(tab);
    }
    expect(screen.getByTestId('riel-chats')).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByTestId('riel-personal')).toBeNull();
  });

  it('in a space: Chats, Llamadas, Directorio and Menciones, with the mentions count', () => {
    render(<AppRail place="prospects" active="mentions" counts={{ mentions: 3 }} me={me} onPick={vi.fn()} onHome={vi.fn()} onSettings={vi.fn()} />);
    expect(screen.getByTestId('riel-directory')).toHaveAccessibleName('Directorio');
    expect(screen.getByTestId('riel-contador-mentions')).toHaveTextContent('3');
    expect(screen.queryByTestId('riel-agenda')).toBeNull();
  });

  it('the logo goes home and my avatar opens Ajustes', async () => {
    const onHome = vi.fn();
    const onSettings = vi.fn();
    render(<AppRail place="personal" active="chats" me={me} onPick={vi.fn()} onHome={onHome} onSettings={onSettings} />);
    await userEvent.click(screen.getByTestId('logo-inicio'));
    await userEvent.click(screen.getByTestId('riel-perfil'));
    expect(onHome).toHaveBeenCalled();
    expect(onSettings).toHaveBeenCalled();
  });
});
