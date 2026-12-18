/**
 * The ⚡ and the «/» of the local E2E (José 16/12): `E2E_QUICK_ACTIONS=1 npx tsx scripts/e2e-dali.ts` installs these
 * actions and commands and answers them as agentes does: a page (`x-link`), a form, a text, late ones included.
 */
const shortcut = (key: string, name: string) => ({ key, name, description: name });
export const QA_SHORTCUTS = [
  { ...shortcut('cubicar_volquete', 'Cubicar volquete'), link: true },
  shortcut('registrar_asistencia', 'Asistencia'),
  shortcut('registrar_medida_tanque', 'Medir tanque'),
  shortcut('registrar_recepcion_material', 'Ingreso de material'),
  shortcut('registrar_consumo', 'Registrar consumo'),
  shortcut('registrar_pago', 'Registrar pago'),
  shortcut('registrar_horometro', 'Registrar horómetro'),
];
export const QA_COMMANDS = [
  { command: 'lila', description: 'Pregúntale por pedidos, tanques, material o lo que se habló aquí' },
  { command: 'tanques', description: 'Nivel de los tanques ahora' },
  { command: 'asistencia', description: 'Cuántos entraron y quién falta marcar' },
  { command: 'kardex', description: 'Stock de materiales y qué reponer' },
  { command: 'clima', description: 'Clima de la planta', usageHint: '[mañana]' },
  { command: 'planilla', description: 'Pago estimado de la semana' },
];

/** A page with nothing private: the action only has to open it. */
const PAGE = 'https://example.com/';
const TANK_FORM = { id: 'medida', title: 'Medida de tanque', schema: { type: 'object', required: ['nivel'], properties: { nivel: { type: 'number', title: 'Nivel en cm' } } } };

type Invoked = { shortcut?: string; command?: string };

const QA_TANKS = [
  { name: 'Aceite térmico', value: '12 cm', sub: '23,7 gl disponibles', level: 0.16, tone: 'info', status: 'Sin umbral' },
  { name: 'Cummins nuevo', value: '36 cm', sub: '23,9 gl disponibles', level: 0.39, tone: 'info', status: 'Sin umbral' },
  { name: 'Cummins prod.', value: '11,5 cm', sub: '65,8 gl disponibles', level: 0.12, tone: 'warn', min: 0.2, status: 'Bajo el mínimo' },
  { name: 'Infra Pen #1', value: '74,5 cm', sub: '1.900,2 gl', level: 0.27, tone: 'ok', min: 0.2, status: 'Saludable' },
  { name: 'Infra Pen #3', value: '76 cm', sub: '1.041,1 gl', level: 0.36, tone: 'warn', min: 0.4, status: 'Bajo el mínimo' },
  { name: 'Infra Highway', value: '112 cm', sub: '253 gl disponibles', level: 0.94, tone: 'info', status: 'Sin umbral' },
];

/** Null when the event is not one of these. */
export function quickActionAnswer(type: string | undefined, data: Invoked | undefined): Record<string, unknown> | null {
  const own = (reply: Record<string, unknown>) => ({ response_type: 'ephemeral', ...reply });
  if (type === 'shortcut.invoked' && data?.shortcut === 'cubicar_volquete') return own({ card: { kicker: 'Portal', title: 'Cubicar volquete', fields: [], link: { label: 'Abrir', url: PAGE } }, open: { url: PAGE, expires_at: null }, shareable: false });
  if (type === 'shortcut.invoked' && data?.shortcut === 'registrar_medida_tanque') return { response_type: 'form', form: TANK_FORM };
  if (type === 'shortcut.invoked') return own({ text: 'Esta acción es de prueba.' });
  if (type !== 'command.invoked') return null;
  if (data?.command === 'lila') return own({ text: 'Hoy hay 7 viajes: 4 ya salieron y 3 están en cola. El siguiente es BXI-843, 15 m³ para Constructora Andina.' });
  // Like Inframaq's /tanques (José 18/12): six tanks that fill on appearing, the verdict after the fill.
  if (data?.command === 'tanques') return own({ card: { kicker: 'Líquidos y tanques', title: 'Tanques ahora', blocks: [{ type: 'tank', items: QA_TANKS }] } });
  if (data?.command === 'planilla') return own({ text: 'Solo un administrador puede ver la planilla.', shareable: false });
  return QA_COMMANDS.some((entry) => entry.command === data?.command) ? own({ text: `Respuesta de prueba de /${data?.command}` }) : null;
}
