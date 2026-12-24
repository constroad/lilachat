/**
 * The field reports of a client's channel in the local E2E (José 17/12, the day before a prime coat is controlled on
 * site). The client and its service are put through the real bots API; every report event goes to a bridge that runs
 * Portal's own tools over reports kept in memory (`E2E_REPORTS_URL`: nothing is stored nor sent to WhatsApp).
 */
const BRIDGE = process.env.E2E_REPORTS_URL ?? '';
export const REPORTS_ON = Boolean(BRIDGE);
export const REPORT_CLIENT = '64b7f0c2a1b2c3d4e5f60701';
export const REPORT_SERVICE = '64b7f0c2a1b2c3d4e5f60718';
const SERVICE_NAME = 'Imprimación de base QA-ZT';
const ASK_TIMEOUT_MS = 10_000;
const TOOLS: readonly string[] = ['guardar_seccion_de_informe', 'agregar_foto_de_informe', 'quitar_foto_de_informe', 'publicar_informe'];

type Raw = Record<string, unknown>;
type ToolAnswer = { isError?: boolean; content?: { text?: string }[]; structuredContent?: Raw };
type Post = (path: string, body: unknown, method?: string) => Promise<unknown>;

async function ask(body: Raw): Promise<unknown> {
  const response = await fetch(BRIDGE, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(ASK_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`bridge ${response.status}: ${await response.text()}`);
  return response.json();
}

const textOf = (answer: ToolAnswer): string => answer.content?.map((part) => part.text ?? '').join('\n') || 'Listo.';

/** What agentes makes of a tool's answer: an error lands on its field, anything else is said to who sent it. */
function replyOf(answer: ToolAnswer): Raw {
  const field = answer.structuredContent?.campo;
  if (answer.isError) return { errors: { [typeof field === 'string' ? field : '_']: textOf(answer) } };
  // As agentes 4183291 (24/12): the tool's structuredContent rides as `data`, so «Agregar al informe» learns its fotoId.
  return { response_type: 'ephemeral', text: textOf(answer), shareable: false, ...(answer.structuredContent ? { data: answer.structuredContent } : {}) };
}

async function submitted(data: Raw, post: Post): Promise<Raw> {
  const values = data.values as Raw;
  const reply = replyOf((await ask({ op: data.form_id, values, user: data.user, pending: `${String(data.command_id)}:${JSON.stringify(values).length}` })) as ToolAnswer);
  // As Portal does: the published report reaches the client's channel as a card with its PDF.
  if (data.form_id === 'publicar_informe' && !reply.errors) await post('/bots/messages', { client: REPORT_CLIENT, idempotency_key: `qa-report-${String(data.command_id)}`, card: { title: 'Control publicado', fields: [{ label: 'Servicio', value: SERVICE_NAME }] } });
  return reply;
}

/** The answer to a report's event, or null when the event is not one of them. */
export async function reportAnswer(type: string | undefined, data: Raw, post: Post, pdfUrl: string): Promise<Raw | null> {
  if (!REPORTS_ON) return null;
  if (type === 'form.submitted' && TOOLS.includes(String(data.form_id))) return submitted(data, post);
  if (type === 'client.report.draft.requested') return (((await ask({ op: 'draft', ...data })) as ToolAnswer).structuredContent?.document ?? {}) as Raw;
  if (type === 'client.report.requested') return { status: 'ready', pdf_url: pdfUrl };
  if (type !== 'client.service.requested') return null;
  const reports = await ask({ op: 'list', service_id: data.service_id });
  return { service: { id: REPORT_SERVICE, name: SERVICE_NAME, status: 'in_progress' }, orders: [], dispatches: [], reports };
}

/** The client's channel as Portal opens it: its admins inside, and the field member who will fill the report. */
export async function seedReportClient(post: Post): Promise<void> {
  if (!REPORTS_ON) return;
  await post(`/bots/clients/${REPORT_CLIENT}`, { name: 'CLIENTE QA-ZT', last_activity_at: new Date().toISOString(), last_order_at: null, services: [{ id: REPORT_SERVICE, name: SERVICE_NAME, status: 'in_progress' }] }, 'PUT');
}
