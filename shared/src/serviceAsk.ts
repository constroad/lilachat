import type { ClientAccount } from './clientAccount.js';
import type { ServiceDetail } from './serviceDetail.js';
import type { ServiceFile, ServiceFiles } from './serviceFiles.js';

/**
 * Asking about one of a client's services from the app or the web (pending
 * 121 Drive; José 30/10 detail): the path and how to read the answer. The
 * server answers 200 with a message and Portal's link when agentes fails, so
 * the person always has somewhere to go. PURE.
 */
export type ServiceAskKind = 'files' | 'detail' | 'account' | 'billing';
export type ServiceAskResult<T> = { ok: true; value: T } | { ok: false; message: string; portalUrl: string | null; /** It never reached the server: a field report can still be filled. */ offline?: true };
export type ServiceAskBody = { files?: ServiceFile[]; drive_url?: string | null; /** Every folder of the service, empty ones too (22/12). */ folders?: string[]; detail?: ServiceDetail; account?: ClientAccount; error?: string; message?: string; portal_url?: string | null };
type ValueOf = { files: ServiceFiles; detail: ServiceDetail; account: ClientAccount; billing: ServiceDetail };
export type ServiceAskValue<K extends ServiceAskKind> = ValueOf[K];

const FAILED: Record<ServiceAskKind, string> = { files: 'No se pudo traer el Drive', detail: 'No se pudo traer el detalle del servicio', account: 'No se pudo traer la cuenta del cliente', billing: 'No se pudo traer la cobranza del servicio' };

/** Everything asked about one service hangs from here: its detail, its Drive, its billing and its field reports. */
export const clientServicePath = (spaceId: string, clientId: string, serviceId: string): string => `/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/services/${encodeURIComponent(serviceId)}`;

/** The account is the whole client's (design f-08): its path has no service. */
export const serviceAskPath = (spaceId: string, clientId: string, serviceId: string, kind: ServiceAskKind): string =>
  kind === 'account' ? `/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/account` : `${clientServicePath(spaceId, clientId, serviceId)}/${kind}`;

/** `null` body = no network or a refusal: the generic failure, without a link. */
export function readServiceAsk<K extends ServiceAskKind>(kind: K, body: ServiceAskBody | null): ServiceAskResult<ValueOf[K]> {
  const failed = { ok: false as const, message: body?.message ?? FAILED[kind], portalUrl: body?.portal_url ?? body?.drive_url ?? null };
  if (kind === 'files') return (body?.files ? { ok: true, value: { files: body.files, driveUrl: body.drive_url ?? null, ...(body.folders?.length ? { folders: body.folders } : {}) } } : failed) as ServiceAskResult<ValueOf[K]>;
  if (kind === 'account') return (body?.account ? { ok: true, value: body.account } : failed) as ServiceAskResult<ValueOf[K]>;
  return (body?.detail ? { ok: true, value: body.detail } : failed) as ServiceAskResult<ValueOf[K]>;
}
