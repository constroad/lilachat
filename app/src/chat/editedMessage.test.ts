import { describe, expect, it } from 'vitest';
import { editedMessageOf } from './editedMessage';

/** A bot's edit as it reaches the phone (`msg.edited`); an old visit card gains its refs (agentes 14/11). */
describe('an edited message', () => {
  const message = { seq: 7, body: 'Visita técnica', card: { title: 'Antes', fields: [] } };

  it('takes the new text, card and the visit it points to', () => {
    // Act
    const edited = editedMessageOf(message, { body: 'Visita técnica · 1 punto', card: { title: 'Después', fields: [] }, clientRef: { visitId: '65f0000000000000000000a2' } });
    // Assert
    expect(edited).toMatchObject({ body: 'Visita técnica · 1 punto', card: { title: 'Después' }, clientRef: { visitId: '65f0000000000000000000a2' } });
  });

  it('keeps what the edit does not bring', () => {
    const withRef = { ...message, clientRef: { visitId: '65f0000000000000000000a1' } };
    expect(editedMessageOf(withRef, { body: 'x' })).toMatchObject({ card: { title: 'Antes' }, clientRef: { visitId: '65f0000000000000000000a1' } });
  });

  it('a notes chat link card (`msg.link`, José 18/11) changes only the card, never the text', () => {
    // Arrange
    const saved = { ...message, link: { url: 'https://www.instagram.com/reel/DQx1aBcD2eF/', platform: 'instagram' as const, format: 'reel' as const, status: 'pending' as const } };
    // Act
    const sorted = editedMessageOf(saved, { link: { ...saved.link, status: 'ready', categoryId: '673b1f0e9d2c4a0012ab34c1', categoryBy: 'lila' } });
    // Assert
    expect(sorted).toMatchObject({ body: 'Visita técnica', card: { title: 'Antes' }, link: { status: 'ready', categoryId: '673b1f0e9d2c4a0012ab34c1' } });
    expect(sorted).not.toHaveProperty('editedAt');
  });

  it('a Drive copy (`msg.driveCopy`, José 22/12) changes only where the photo went; null takes it away', () => {
    // Arrange
    const copy = { serviceId: 'srv-318', folder: ['Fotos de obra'], name: 'Riego', status: 'done' as const, by: 'u1', at: '2026-12-22T14:00:00.000Z' };
    // Act
    const kept = editedMessageOf(message, { driveCopy: copy });
    // Assert
    expect(kept).toMatchObject({ body: 'Visita técnica', driveCopy: copy });
    expect(editedMessageOf(kept, { driveCopy: null })).toMatchObject({ driveCopy: undefined });
  });

  it('the reports a photo is in (`msg.reportCopy`, José 23/12) replace the whole list; an empty one takes it away', () => {
    const copy = { serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', label: 'Control de imprimación › Tramo 1', status: 'done' as const, by: 'u1', at: '2026-12-22T14:00:00.000Z' };
    const kept = editedMessageOf(message, { reportCopies: [copy] });
    expect(kept).toMatchObject({ body: 'Visita técnica', reportCopies: [copy] });
    expect(editedMessageOf(kept, { reportCopies: [] })).toMatchObject({ reportCopies: undefined });
  });

  it('a bot\'s marks (`msg.botMarks`, José 25/12) replace the whole map and keep the text; null takes them away', () => {
    // Arrange
    const botMarks = { 'b1:portal-record': { botId: 'b1', key: 'portal-record', status: 'ok' as const, label: 'Registrado en Portal', at: '2026-12-25T10:00:00.000Z' } };
    // Act
    const marked = editedMessageOf(message, { botMarks });
    const cleared = editedMessageOf(marked, { botMarks: null });
    // Assert
    expect(marked).toMatchObject({ body: 'Visita técnica', card: { title: 'Antes' }, botMarks });
    expect(marked).not.toHaveProperty('editedAt');
    expect(cleared).toMatchObject({ body: 'Visita técnica', botMarks: undefined });
  });
});
