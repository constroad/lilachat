import { describe, expect, it } from 'vitest';
import { chatPlans, whatsappGroupPlan } from './planSource';

/** José 29/12: which files open in the plan viewer, with the session and the way back to the original and its PDF. */
const chat = { chatId: 'c1', jwt: 'jwt-1', baseUrl: 'https://obrix.test' };
const file = (seq: number, fileName: string, extra: object = {}) => ({ seq, at: '2026-12-29T13:40:00Z', media: { url: `https://obrix.test/media/${seq}`, mime: 'application/octet-stream', fileName, sizeBytes: 20154 }, ...extra });

describe('chatPlans', () => {
  it('a DWG or DXF opens as its plan model, with the session, its meta line and its PDF', () => {
    // Act
    const [plan, ...rest] = chatPlans([file(4, 'Planta típica.dwg'), file(5, 'Informe.docx'), file(6, 'Cortes.dxf', { deletedAt: '2026-12-29' })], chat);
    // Assert
    expect(rest).toEqual([]);
    expect(plan).toEqual(expect.objectContaining({ seq: 4, name: 'Planta típica.dwg', url: 'https://obrix.test/api/chats/c1/files/4/plan', headers: { Authorization: 'Bearer jwt-1' } }));
    expect(plan?.meta).toMatch(/^Plano CAD · \S+ KB · /);
    expect(plan?.original).toEqual({ url: 'https://obrix.test/media/4', mime: 'application/octet-stream', name: 'Planta típica.dwg' });
    expect(plan?.pdf.url).toBe('https://obrix.test/api/chats/c1/files/4/pdf');
  });

  it('a secret chat\'s file (on the phone) never goes to the server', () => {
    // Act
    const plans = chatPlans([{ ...file(4, 'Planta.dwg'), media: { url: 'file:///data/planta.dwg', fileName: 'Planta.dwg' } }], chat);
    // Assert
    expect(plans).toEqual([]);
  });
});

describe('whatsappGroupPlan', () => {
  const target = { jwt: 'jwt-2', spaceId: 's1', clientId: 'cli-1' };

  it('a plan the group sent opens in the tab\'s viewer; a Word or a photo does not', () => {
    // Arrange
    const plan = { id: 'm1', at: '2026-12-29T13:40:00Z', kind: 'file', media: { url: 'https://x/cortes.dxf', fileName: 'Cortes.dxf' } };
    // Act
    const opened = whatsappGroupPlan(plan, target, 'https://obrix.test');
    // Assert
    expect(opened?.url).toBe('https://obrix.test/api/workspaces/s1/clients/cli-1/whatsapp/files/m1/plan');
    expect(opened?.pdf.url).toBe('https://obrix.test/api/workspaces/s1/clients/cli-1/whatsapp/files/m1/pdf');
    expect(whatsappGroupPlan({ ...plan, media: { url: 'https://x/a.docx', fileName: 'Informe.docx' } }, target, 'https://obrix.test')).toBeNull();
    expect(whatsappGroupPlan({ ...plan, kind: 'image', media: { url: 'https://x/a.jpg', mime: 'image/jpeg' } }, target, 'https://obrix.test')).toBeNull();
  });
});
