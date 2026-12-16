import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChoicePills, Cta, FillSegments } from './FormActions';
import { FormCard, FormRow, FormSwitch, FormText } from './FormCard';

afterEach(cleanup);

/** The pieces every form of batch 6 shares (José 16/12, prototype `out_o9/v9`). */
describe('form pieces', () => {
  it('the whole row of a switch turns it, once per tap', async () => {
    const onChange = vi.fn();
    render(<FormCard><FormSwitch testId="sw" title="Pagar cada mes" value={false} onChange={onChange} /></FormCard>);
    await userEvent.click(screen.getByText('Pagar cada mes'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('a field says what it asks to a screen reader, without a label over it', () => {
    render(<FormCard><FormText testId="name" big placeholder="Nombre del evento" defaultValue="" /></FormCard>);
    expect(screen.getByRole('textbox', { name: 'Nombre del evento' })).toBe(screen.getByTestId('name'));
  });

  it('a row with its own control at the right is not a button inside a button', () => {
    render(<FormCard><FormRow title="¿Cuándo?" right={<button type="button">Hoy</button>} /></FormCard>);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('a button that is off or busy does nothing', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Cta testId="go" disabled onClick={onClick}>Guardar</Cta>);
    await userEvent.click(screen.getByTestId('go'));
    rerender(<Cta testId="go" busy onClick={onClick}>Guardar</Cta>);
    await userEvent.click(screen.getByTestId('go'));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId('go')).toHaveAttribute('aria-busy', 'true');
  });

  it('segments have one chosen; pills can have several', async () => {
    const pick = vi.fn();
    render(
      <>
        <FillSegments choices={[{ key: 'a', label: 'Debo', testId: 'a' }, { key: 'b', label: 'Me deben', testId: 'b' }]} value="a" onChange={pick} />
        <ChoicePills choices={[{ key: 5, label: '5 min', testId: 'p5' }, { key: 15, label: '15 min', testId: 'p15' }]} selected={[5, 15]} onPress={pick} />
      </>
    );
    expect(screen.getByTestId('a')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('p5')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('p15')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByTestId('b'));
    expect(pick).toHaveBeenCalledWith('b');
  });
});
