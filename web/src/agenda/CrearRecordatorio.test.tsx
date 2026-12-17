import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CrearRecordatorio, aValorLocal, validarRecordatorio } from './CrearRecordatorio';
import { deleteReminderText } from './formularioDeRecordatorio';

/**
 * W3c (20/10): el recordatorio del chat también se crea y se edita desde la
 * web, con el MISMO cuerpo que manda la app (`CreateReminderScreen`).
 */
let llamadas: { url: string; method: string; body: unknown }[] = [];

beforeEach(() => {
  llamadas = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body });
      if (init?.method === 'DELETE') return new Response(null, { status: 204 });
      return new Response(JSON.stringify({ id: 'r-nuevo' }), { status: 201 });
    })
  );
});

/** The shortcuts come out when the row is opened (16/12). */
const pickTomorrow = async () => {
  await userEvent.click(screen.getByTestId('fila-cuando'));
  await userEvent.click(screen.getByTestId('atajo-manana'));
};

describe('validarRecordatorio', () => {
  const ahora = new Date('2026-10-20T15:00:00Z');
  it('pide un nombre', () => {
    expect(validarRecordatorio({ titulo: '  ', cuando: new Date('2026-10-21T15:00:00Z'), repetir: 'once', ahora })).toBe('Ponle un nombre al recordatorio.');
  });
  it('una vez y en el pasado no se puede; repetido sí (sigue sonando)', () => {
    const ayer = new Date('2026-10-19T15:00:00Z');
    expect(validarRecordatorio({ titulo: 'Pagar', cuando: ayer, repetir: 'once', ahora })).toBe('Esa hora ya pasó. Elige una que venga.');
    expect(validarRecordatorio({ titulo: 'Pagar', cuando: ayer, repetir: 'daily', ahora })).toBeNull();
  });
  it('una fecha inválida se dice', () => {
    expect(validarRecordatorio({ titulo: 'Pagar', cuando: new Date('nada'), repetir: 'once', ahora })).toBe('Elige el día y la hora.');
  });
});

describe('aValorLocal', () => {
  it('arma el valor de un input datetime-local en la hora local', () => {
    expect(aValorLocal(new Date(2026, 9, 24, 10, 5))).toBe('2026-10-24T10:05');
  });
});

describe('CrearRecordatorio', () => {
  it('crea en el chat con el cuerpo de la app y dice a quién le suena', async () => {
    const alGuardar = vi.fn();
    render(<CrearRecordatorio jwt="j" chat={{ id: 'c1', name: 'Wilson', kind: 'direct' }} onClose={() => {}} onGuardado={alGuardar} />);
    expect(screen.getByText('Con «Wilson»: les suena a los dos.')).toBeTruthy();
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Hacer ejercicios');
    await userEvent.type(screen.getByTestId('nota-recordatorio'), 'Rutina: https://youtu.be/x');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('fila-repetir'));
    await userEvent.click(screen.getByTestId('repetir-daily'));
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(alGuardar).toHaveBeenCalled());
    const cuerpo = llamadas.find((l) => l.url.endsWith('/api/agenda/reminders') && l.method === 'POST')?.body as Record<string, unknown>;
    expect(cuerpo).toMatchObject({ title: 'Hacer ejercicios', note: 'Rutina: https://youtu.be/x', recurrence: 'daily', chatId: 'c1' });
    expect(new Date(String(cuerpo.startsAt)).getHours()).toBe(9);
  });

  it('sin nombre el botón está apagado y no manda nada; una hora que ya pasó se dice', async () => {
    render(<CrearRecordatorio jwt="j" chat={{ id: 'c1', name: 'Obra', kind: 'group' }} onClose={() => {}} onGuardado={() => {}} />);
    expect(screen.getByTestId('btn-guardar-recordatorio')).toBeDisabled();
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Pagar');
    await userEvent.click(screen.getByTestId('fila-cuando'));
    fireEvent.change(screen.getByTestId('fecha-recordatorio'), { target: { value: '2020-01-01T10:00' } });
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    expect(screen.getByTestId('error-formulario')).toHaveTextContent('Esa hora ya pasó. Elige una que venga.');
    expect(llamadas.filter((l) => l.method === 'POST')).toHaveLength(0);
  });

  it('editar manda PATCH al recordatorio y eliminar pide confirmar', async () => {
    const alGuardar = vi.fn();
    const browserConfirm = vi.fn(() => true);
    vi.stubGlobal('confirm', browserConfirm);
    const editando = { _id: 'r9', title: 'Pagar la luz', startsAt: '2030-10-21T14:00:00.000Z', recurrence: 'once' as const, active: true, chatId: 'c1' };
    render(<CrearRecordatorio jwt="j" chat={{ id: 'c1', name: 'Obra', kind: 'group' }} editando={editando} onClose={() => {}} onGuardado={alGuardar} />);
    const titulo = screen.getByTestId('titulo-recordatorio') as HTMLInputElement;
    expect(titulo.value).toBe('Pagar la luz');
    await userEvent.clear(titulo);
    await userEvent.type(titulo, 'Pagar el agua');
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(llamadas.find((l) => l.url.endsWith('/api/agenda/reminders/r9') && l.method === 'PATCH')?.body).toMatchObject({ title: 'Pagar el agua', recurrence: 'once' }));
    // José 27/11: the app's own question, never the browser's (it froze the tab).
    await userEvent.click(screen.getByTestId('btn-eliminar-recordatorio'));
    expect(screen.getByRole('alertdialog').textContent).toContain('Obra');
    expect(llamadas.some((l) => l.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/api/agenda/reminders/r9') && l.method === 'DELETE')).toBe(true));
    expect(browserConfirm).not.toHaveBeenCalled();
  });

  it('cancelling the question keeps the reminder and the form', async () => {
    const editando = { _id: 'r9', title: 'Pagar la luz', startsAt: '2030-10-21T14:00:00.000Z', recurrence: 'once' as const, active: true };
    render(<CrearRecordatorio jwt="j" chat={null} editando={editando} onClose={() => {}} onGuardado={vi.fn()} />);
    await userEvent.click(screen.getByTestId('btn-eliminar-recordatorio'));
    await userEvent.click(screen.getByTestId('btn-cancelar-confirmacion'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByTestId('titulo-recordatorio')).toBeTruthy();
    expect(llamadas.some((l) => l.method === 'DELETE')).toBe(false);
  });
});

/** José 25/10: «avisar» before (15 min, configurable, several) and a location. */
describe('CrearRecordatorio: avisos previos y ubicación', () => {
  const openForm = (onSaved = vi.fn()) => render(<CrearRecordatorio jwt="j" chat={null} onClose={() => {}} onGuardado={onSaved} />);
  const cuerpoEnviado = () => llamadas.find((l) => l.url.endsWith('/api/agenda/reminders') && l.method === 'POST')?.body as Record<string, unknown>;

  it('un recordatorio nuevo ya trae «15 min» marcado', async () => {
    openForm();
    expect(screen.getByTestId('aviso-15').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('aviso-5').getAttribute('aria-pressed')).toBe('false');
  });

  it('se pueden marcar varios y se mandan, el más largo primero', async () => {
    const onSaved = vi.fn();
    openForm(onSaved);
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Reunión');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('aviso-60'));
    await userEvent.click(screen.getByTestId('aviso-5'));
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(cuerpoEnviado()).toMatchObject({ advance: [60, 15, 5] });
  });

  it('desmarcar todos manda la lista vacía: sin aviso previo', async () => {
    const onSaved = vi.fn();
    openForm(onSaved);
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Reunión');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('aviso-15'));
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(cuerpoEnviado()).toMatchObject({ advance: [] });
  });

  it('«Otro» agrega un aviso a medida, en minutos, horas o días', async () => {
    const onSaved = vi.fn();
    openForm(onSaved);
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Reunión');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('aviso-otro'));
    await userEvent.type(screen.getByTestId('aviso-otro-cantidad'), '2');
    await userEvent.selectOptions(screen.getByTestId('aviso-otro-unidad'), 'h');
    await userEvent.click(screen.getByTestId('aviso-otro-agregar'));
    expect(screen.getByTestId('aviso-120').getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(cuerpoEnviado()).toMatchObject({ advance: [120, 15] });
  });

  it('una cantidad que no sirve se dice y no se agrega', async () => {
    openForm();
    await userEvent.click(screen.getByTestId('aviso-otro'));
    await userEvent.type(screen.getByTestId('aviso-otro-cantidad'), '0');
    await userEvent.click(screen.getByTestId('aviso-otro-agregar'));
    expect(await screen.findByText('Escribe una cantidad entera, de 1 minuto a 7 días.')).toBeTruthy();
  });

  it('la ubicación se manda recortada', async () => {
    const onSaved = vi.fn();
    openForm(onSaved);
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Reunión');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('fila-ubicacion'));
    await userEvent.type(screen.getByTestId('ubicacion-recordatorio'), '  Av. Javier Prado 123 ');
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(cuerpoEnviado()).toMatchObject({ location: 'Av. Javier Prado 123' });
  });

  it('al editar trae lo guardado, sin sumarle el aviso por defecto', async () => {
    render(
      <CrearRecordatorio
        jwt="j"
        chat={null}
        editando={{ _id: 'r1', title: 'Reunión', startsAt: new Date(Date.now() + 86_400_000).toISOString(), recurrence: 'once', active: true, location: 'Planta Lurín', advance: [60] }}
        onClose={() => {}}
        onGuardado={() => {}}
      />
    );
    expect(screen.getByTestId('aviso-60').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('aviso-15').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('fila-ubicacion')).toHaveTextContent('Planta Lurín');
  });
});

/** José 17/12: «crear de una sola vez: ocurre y eliminarse». */
describe('CrearRecordatorio: eliminar después de sonar', () => {
  const SWITCH = 'recordatorio-eliminar-despues';
  const sent = (method: string) => llamadas.find((one) => one.url.includes('/api/agenda/reminders') && one.method === method)?.body;

  it('a new one has it on; with a repetition the switch goes away and it is sent off', async () => {
    const onSaved = vi.fn();
    render(<CrearRecordatorio jwt="j" chat={null} onClose={() => {}} onGuardado={onSaved} />);
    expect(screen.getByTestId(SWITCH)).toBeChecked();
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Pagar');
    await pickTomorrow();
    await userEvent.click(screen.getByTestId('fila-repetir'));
    await userEvent.click(screen.getByTestId('repetir-daily'));
    expect(screen.queryByTestId(SWITCH)).toBeNull();
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent('POST')).toMatchObject({ recurrence: 'daily', deleteAfter: false });
  });

  it('one from before has it off, and turning it on is saved', async () => {
    const editando = { _id: 'r9', title: 'Pagar la luz', startsAt: '2030-10-21T14:00:00.000Z', recurrence: 'once' as const, active: true };
    render(<CrearRecordatorio jwt="j" chat={null} editando={editando} onClose={() => {}} onGuardado={() => {}} />);
    expect(screen.getByTestId(SWITCH)).not.toBeChecked();
    await userEvent.click(screen.getByTestId(SWITCH));
    await userEvent.click(screen.getByTestId('btn-guardar-recordatorio'));
    await waitFor(() => expect(sent('PATCH')).toMatchObject({ deleteAfter: true }));
  });
});

describe('CrearRecordatorio: salir', () => {
  it('con algo escrito, la X y Escape preguntan antes; «Cancelar» deja el formulario', async () => {
    const onClose = vi.fn();
    render(<CrearRecordatorio jwt="j" chat={null} onClose={onClose} onGuardado={() => {}} />);
    await userEvent.type(screen.getByTestId('titulo-recordatorio'), 'Pagar');
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('¿Descartar lo que escribiste?');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('btn-cerrar-overlay'));
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('sin nada escrito, cierra de una', async () => {
    const onClose = vi.fn();
    render(<CrearRecordatorio jwt="j" chat={null} onClose={onClose} onGuardado={() => {}} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('deleteReminderText', () => {
  it('says who stops hearing it', () => {
    expect(deleteReminderText(null)).toBe('Deja de sonar y sale de tu agenda.');
    expect(deleteReminderText({ name: 'Tú', kind: 'notas' })).toBe('Deja de sonar y sale de tu agenda.');
    expect(deleteReminderText({ name: 'Alonso', kind: 'direct' })).toBe('Deja de sonar para ti y para Alonso.');
    expect(deleteReminderText({ name: 'Obra', kind: 'group' })).toBe('Deja de sonar para todos en Obra.');
    expect(deleteReminderText({ kind: 'group' })).toBe('Deja de sonar para todos en el grupo.');
  });
});
