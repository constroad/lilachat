import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ServiceBilling } from '@lilachat/shared';
import { ServiceBillingWeb } from './ServiceBillingWeb';

/** José 18/12: the expenses of a service are listed in its «Cobranza», under the payments (prototype `GASTOS · S/`). */
const billing: ServiceBilling = { isCredit: false, collected: 0, items: [], payments: [] };
const fuel = { date: '2020-03-04', amount: 180, description: 'Combustible de la camioneta', reimbursable: true, by: 'Rosa Díaz', voucherUrl: 'https://lila.constroad.com/boleta.jpg' };
const toll = { date: '2020-03-05', amount: 20.5, description: 'Peaje', reimbursable: false };
const show = (expenses?: ServiceBilling['expenses']) => render(<ServiceBillingWeb billing={{ ...billing, ...(expenses ? { expenses } : {}) }} />);

describe('Expenses in the «Cobranza» of a service', () => {
  it('lists them after the payments, with the total in the header', () => {
    // Act
    show([fuel, toll]);
    // Assert
    const section = screen.getByTestId('gastos');
    expect(section).toHaveTextContent('Gastos · S/ 200.50');
    const rows = within(section).getAllByTestId('gasto');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Combustible de la camioneta');
    expect(rows[0]).toHaveTextContent('4 mar 2020 · Registró Rosa Díaz');
    expect(rows[0]).toHaveTextContent('S/ 180.00');
    expect(rows[1]).toHaveTextContent('5 mar 2020 · Pagado por la empresa');
    expect(rows[1]).toHaveTextContent('S/ 20.50');
    expect(screen.getByTestId('pagos').compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks «Por devolver» under the amount only on the one the person paid', () => {
    // Act
    show([fuel, toll]);
    // Assert
    const paidByPerson = screen.getByText('Combustible de la camioneta').closest('li')!;
    const paidByCompany = screen.getByText('Peaje').closest('li')!;
    expect(within(paidByPerson).getByText('Por devolver')).toBeInTheDocument();
    expect(within(paidByCompany).queryByText('Por devolver')).toBeNull();
  });

  it('opens the voucher like a payment does', () => {
    // Act
    show([fuel, toll]);
    // Assert
    const link = screen.getByTestId('comprobante-gasto-0');
    expect(link).toHaveAttribute('href', 'https://lila.constroad.com/boleta.jpg');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.queryByTestId('comprobante-gasto-1')).toBeNull();
  });

  it('says there are none when the list is empty', () => {
    // Act
    show([]);
    // Assert
    expect(screen.getByTestId('gastos')).toHaveTextContent('Gastos · S/ 0.00');
    expect(screen.getByTestId('gastos')).toHaveTextContent('Todavía no hay gastos registrados.');
  });

  it('draws nothing when Portal does not send the expenses', () => {
    // Act
    show(undefined);
    // Assert
    expect(screen.queryByTestId('gastos')).toBeNull();
    expect(screen.getByTestId('pagos')).toBeInTheDocument();
  });
});
