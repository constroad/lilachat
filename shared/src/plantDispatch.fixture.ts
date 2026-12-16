/** Made-up answers with the shape of Portal's spec §3.3: nobody real. */
export const companyA = { id: 'a', nombre: 'Empresa A', siglas: 'EA', color: '#111113' };
export const companyB = { id: 'b', nombre: 'Empresa B', siglas: 'EB', color: '#0f7a5c' };
const production = { estado: 'en_marcha', desde: '2026-12-16T11:40:00.000Z', por: 'Operador de prueba' };
export const rawDispatch = (over: Record<string, unknown> = {}) => ({
  id: 'd1', pedidoId: 'p1', empresa: companyA, cliente: 'Cliente de prueba', obra: 'Av. Ejemplo', diseno: 'MAC-2', unidad: 4, estado: 'progreso', m3: 15,
  planta: { id: 'pl', nombre: 'Planta de prueba' }, volquete: { id: 't1', placa: 'ABC-123', m3: 15.42, cubicado: true },
  chofer: { nombre: 'Chofer de prueba', licenciaFinal: '3766', completo: true }, temperatura: null, temperaturaOrigen: null, evidencias: 0,
  instruccion: 'menos 0.42 bachadas', salida: null, vale: null,
  falta: [{ campo: 'temperatura', texto: 'Falta la temperatura de salida' }, { campo: 'evidencia', texto: 'Falta al menos una foto' }],
  alTerminar: { vale: true, ultimaUnidad: true }, ...over,
});
export const rawQueue = (over: Record<string, unknown> = {}) => ({
  fecha: '2026-12-16',
  empresas: [{ ...companyA, produccion: production, tanques: true, puedeEscribir: true }, { ...companyB, produccion: { estado: 'sin_iniciar' }, tanques: false, puedeEscribir: false }],
  resumen: { viajes: 5, enCola: 2, enCurso: 1, despachados: 2 },
  pedidos: [{ id: 'p1', empresaId: 'a', cliente: 'Cliente de prueba', obra: 'Av. Ejemplo', diseno: 'MAC-2', programadoM3: 100, despachadoM3: 60 }, { id: 'p2', empresaId: 'b', cliente: 'Otro cliente', obra: 'Jr. Ejemplo', diseno: 'MAC-1', programadoM3: 60, despachadoM3: 50 }],
  despachos: [
    rawDispatch({ id: 'd0', estado: 'pendiente', volquete: null, chofer: null }),
    rawDispatch(),
    rawDispatch({ id: 'd2', estado: 'despachado', salida: '2026-12-16T12:15:00.000Z', vale: '20261216-0715', falta: [] }),
    rawDispatch({ id: 'd3', estado: 'despachado', salida: '2026-12-16T13:02:00.000Z', vale: '20261216-0802', falta: [] }),
    rawDispatch({ id: 'd4', pedidoId: 'p2', empresa: companyB, diseno: 'MAC-1', m3: 25, estado: 'pendiente' }),
  ],
  ...over,
});
