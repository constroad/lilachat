import { describe, expect, it } from 'vitest';
import { dispatchAnswerOf, dispatchDoorPath, dispatchFailureOf, dispatchUploadOf, isDispatchTool, isDispatchWrite, ownRefusalOf, resendWaitMs, writtenDispatchOf } from './dispatchTools.js';
import { rawDispatch } from './plantDispatch.fixture.js';

describe('Portal\'s dispatch tools', () => {
  it('only the known ones pass, and reads are told from writes', () => {
    expect([isDispatchTool('cola_de_despachos'), isDispatchTool('terminar_despacho'), isDispatchTool('borrar_pedido'), isDispatchTool(null)]).toEqual([true, true, false, false]);
    expect([isDispatchWrite('cola_de_despachos'), isDispatchWrite('terminar_despacho')]).toEqual([false, true]);
    expect(dispatchDoorPath('s1', 'c1')).toBe('/workspaces/s1/dispatch/door?chat_id=c1');
  });

  it('a write answers the dispatch as it stands, with its code when it repeats', () => {
    expect(dispatchAnswerOf({ data: { despacho: rawDispatch({ estado: 'despachado' }) }, code: 'ya_terminado' }, writtenDispatchOf)).toMatchObject({ ok: true, code: 'ya_terminado', value: { state: 'dispatched' } });
  });

  it.each([
    ['dispatch_access_required', 'stop', 'Ya no tienes acceso a Despachos aquí. Pídeselo a un admin del espacio.'],
    ['tool_unavailable', 'stop', 'Esta acción todavía no está disponible.'],
    ['submit_in_progress', 'same', 'Se está guardando. Espera un momento.'],
    ['product_failed', 'same', 'Todavía no sabemos si se guardó. Lo estamos comprobando.'],
    ['no_answer', 'same', 'Todavía no sabemos si se guardó. Lo estamos comprobando.'],
    ['rate_limited', 'same', 'Vas muy rápido. Seguimos en unos segundos.'],
    ['unfinished', 'read', 'No sabemos si se guardó. Revisa cómo quedó antes de repetir.'],
    ['request_id_reused', 'read', 'Los datos cambiaron mientras se enviaban. Revisa cómo quedó.'],
    ['already_refused', 'new', 'Texto que vino.'],
    ['sin_informe', 'stop', 'Este pedido no tiene un informe de planta que cerrar. Puedes omitirlo.'],
    ['invalid-input', 'new', 'Hay un dato que no es válido. Revísalo.'],
    ['invalid_arguments', 'new', 'Hay un dato que no es válido. Revísalo.'],
    ['ya_despachado', 'read', 'Texto que vino.'],
    ['en_curso', 'read', 'Texto que vino.'],
    ['dato_invalido', 'new', 'Texto que vino.'],
    ['sin_permiso', 'stop', 'Texto que vino.'],
  ])('%s: what comes next is «%s», in plain words', (code, next, message) => {
    expect(dispatchAnswerOf({ error: 'refused', code, message: 'Texto que vino.' }, writtenDispatchOf)).toEqual({ ok: false, code, next, message });
  });

  it('our own server saying no is told apart from silence', () => {
    expect(dispatchAnswerOf(ownRefusalOf(404, 'No están encendidos aquí.'), writtenDispatchOf)).toMatchObject({ code: 'not_found', next: 'stop', message: 'No están encendidos aquí.' });
    expect([ownRefusalOf(503, 'x'), ownRefusalOf(undefined, undefined)]).toEqual([null, null]);
  });

  it('what is missing to leave and the field that is wrong come with it', () => {
    expect(dispatchAnswerOf({ error: 'refused', code: 'falta_para_salir', message: 'Falta la temperatura.', falta: rawDispatch().falta }, writtenDispatchOf)).toMatchObject({ missing: [{ field: 'temperatura' }, { field: 'evidencia' }] });
    expect(dispatchAnswerOf({ error: 'refused', code: 'dato_invalido', message: 'Esa placa no es de esta empresa.', campo: 'unidadId' }, writtenDispatchOf)).toMatchObject({ field: 'unidadId', message: 'Esa placa no es de esta empresa.' });
  });

  it('already saved: it comes without its row and the queue is read; a broken answer too', () => {
    expect(dispatchAnswerOf({ data: null, repeated: true }, writtenDispatchOf)).toEqual({ ok: true, repeated: true });
    expect(dispatchAnswerOf({ data: {} }, writtenDispatchOf)).toMatchObject({ ok: false, code: 'unreadable', next: 'read' });
  });

  it('the same request goes again by itself a few times, waiting what it was told', () => {
    const busy = dispatchFailureOf('submit_in_progress', { retry_after_s: 2 });
    expect([resendWaitMs(busy, 1), resendWaitMs(dispatchFailureOf('product_failed'), 2), resendWaitMs(busy, 4), resendWaitMs(dispatchFailureOf('already_refused'), 1)]).toEqual([2000, 6000, null, null]);
  });

  it('an upload permission to somebody else\'s address is not used', () => {
    const upload = { url: 'https://evil.example.com/x', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-12-16T13:00:00.000Z', maxBytes: 10, maxSeconds: 60, mimeTypes: ['image/jpeg'] };
    expect(dispatchUploadOf({ upload })).toBeNull();
    expect(dispatchUploadOf({ upload: { ...upload, url: 'https://portal.constroad.com/api/x' } })).toMatchObject({ fileField: 'file' });
    expect(dispatchUploadOf({})).toBeNull();
  });
});
