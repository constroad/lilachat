import { requestsNoticeTag } from '@lilachat/shared';

type Presented = { request: { identifier: string; content: { data?: Record<string, unknown> | null } } };

/**
 * The notices «Ana quiere unirse» on screen of spaces where nobody waits any more.
 * One that came with the app behind was drawn by Android: it has no data, and its tag travels in the identifier.
 */
export function answeredNotices(shown: readonly Presented[], answeredSpaces: readonly string[]): string[] {
  return shown.filter(({ request }) => answeredSpaces.some((id) => isOf(request, id))).map(({ request }) => request.identifier);
}

function isOf(request: Presented['request'], spaceId: string): boolean {
  const { data } = request.content;
  return (data?.tipo === 'solicitud' && data.workspaceId === spaceId) || decoded(request.identifier).includes(requestsNoticeTag(spaceId));
}

function decoded(identifier: string): string {
  try {
    return decodeURIComponent(identifier);
  } catch {
    return identifier;
  }
}
