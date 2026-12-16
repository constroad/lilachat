import { describe, expect, it } from 'vitest';
import { APP_ORIGIN_PATTERN, APP_WEB_URL } from './appHosts.js';
import { callLinkTokenOf, callLinkUrl } from './scheduledCall.js';
import { spaceJoinLink } from './spaceSections.js';

describe('app hosts (José 15/12/2026: Obrix lives at obrix.constroad.com)', () => {
  it('links are generated on the new address', () => {
    expect(APP_WEB_URL).toBe('https://obrix.constroad.com');
    expect(spaceJoinLink('ABC')).toBe('https://obrix.constroad.com/unirse/ABC');
    expect(callLinkUrl('t0k')).toBe('https://obrix.constroad.com/llamada/t0k');
  });

  it('links shared before the rename still parse', () => {
    const origin = new RegExp(`^${APP_ORIGIN_PATTERN}$`);
    expect(origin.test('https://lilachat.constroad.com')).toBe(true);
    expect(origin.test('https://obrix.constroad.com')).toBe(true);
    expect(origin.test('https://evil.com')).toBe(false);
    expect(callLinkTokenOf('https://lilachat.constroad.com/llamada/old')).toBe('old');
    expect(callLinkTokenOf('https://obrix.constroad.com/llamada/new')).toBe('new');
  });
});
