import { describe, expect, it } from 'vitest';
import { whatsappGroupWithMentionNames, whatsappMentionNames, whatsappMentionedPhones, whatsappPhoneNames } from './whatsappMentions.js';
import type { WhatsappGroupMessage, WhatsappGroupView } from './clientWhatsapp.js';

/** CORPORACION COPSAC · OBRA AUCALLAMA, 28/12 5:40 p.m.: what the group wrote, as agentes mirrored it. */
const AUCALLAMA = '@+51940288742 @Jr porfavor su apoyo a @+51903440371 ya estan por llegar a esa zona';
const NAMES = new Map([['51940288742', 'Ing. Pérez'], ['51903440371', 'Rosa Quispe']]);

describe('whatsappMentionNames', () => {
  it('names both known phones of the OBRA AUCALLAMA message and keeps «@Jr» as it came', () => {
    // Arrange / Act
    const shown = whatsappMentionNames(AUCALLAMA, NAMES);
    // Assert
    expect(shown).toBe('@Ing. Pérez @Jr porfavor su apoyo a @Rosa Quispe ya estan por llegar a esa zona');
  });

  it('an unknown phone stays as it is, next to a known one', () => {
    // Arrange
    const names = new Map([['51940288742', 'Ing. Pérez']]);
    // Act / Assert
    expect(whatsappMentionNames(AUCALLAMA, names)).toBe('@Ing. Pérez @Jr porfavor su apoyo a @+51903440371 ya estan por llegar a esa zona');
  });

  it('matches the number with spaces, without «+» and with «+»', () => {
    // Arrange / Act / Assert
    expect(whatsappMentionNames('Avisa a @+51 940 288 742 por favor', NAMES)).toBe('Avisa a @Ing. Pérez por favor');
    expect(whatsappMentionNames('Avisa a @51940288742.', NAMES)).toBe('Avisa a @Ing. Pérez.');
    expect(whatsappMentionNames('@+51940288742', NAMES)).toBe('@Ing. Pérez');
  });

  it('a number right after a spaced mention is not part of it', () => {
    // Arrange / Act / Assert
    expect(whatsappMentionNames('@+51 940 288 742 3 volquetes', NAMES)).toBe('@Ing. Pérez 3 volquetes');
  });

  it('never guesses: a local number, a longer or shorter one, or one inside an email stays', () => {
    // Arrange
    const texts = ['@940288742 ven', '@+519402887421', '@+5194028874', 'escribe a ana@51940288742'];
    // Act / Assert
    for (const text of texts) expect(whatsappMentionNames(text, NAMES)).toBe(text);
  });

  it('a text with no mention, or no known phone at all, comes back the same', () => {
    // Arrange / Act / Assert
    expect(whatsappMentionNames('Llegó el volquete a las 5', NAMES)).toBe('Llegó el volquete a las 5');
    expect(whatsappMentionNames(AUCALLAMA, new Map())).toBe(AUCALLAMA);
    expect(whatsappMentionNames('', NAMES)).toBe('');
  });
});

describe('whatsappMentionedPhones', () => {
  it('lists the digits of each mention once, with or without «+»', () => {
    // Arrange / Act / Assert
    expect(whatsappMentionedPhones(AUCALLAMA)).toEqual(['51940288742', '51903440371']);
    expect(whatsappMentionedPhones('@+51940288742 y @51940288742')).toEqual(['51940288742']);
    expect(whatsappMentionedPhones('sin menciones @Jr')).toEqual([]);
  });

  it('a spaced mention followed by a number also offers its shorter readings', () => {
    // Arrange / Act / Assert
    expect(whatsappMentionedPhones('@+51 940 288 742 3')).toEqual(['519402887423', '51940288742', '51940288', '51940', '51']);
  });
});

describe('whatsappPhoneNames', () => {
  it('the first source wins: the group\'s own people before the space members; no phone or no name is left out', () => {
    // Arrange
    const group = [{ name: 'Ing. Pérez', phone: '51940288742' }, { name: 'Rosa' }];
    const members = [{ name: 'José Zamora', phone: '51940288742' }, { name: 'Ana Ríos', phone: '+51 903 440 371' }, { name: '  ', phone: '51911111111' }];
    // Act
    const names = whatsappPhoneNames([group, members]);
    // Assert
    expect([...names]).toEqual([['51940288742', 'Ing. Pérez'], ['51903440371', 'Ana Ríos']]);
  });
});

describe('whatsappGroupWithMentionNames', () => {
  it('only the shown text changes: the rest of each message and the people stay', () => {
    // Arrange
    const said: WhatsappGroupMessage = { id: 'm1', group: 'OBRA AUCALLAMA', at: '2026-12-28T22:40:00.000Z', author: 'Jr', phone: '51900000001', kind: 'text', text: AUCALLAMA };
    const photo: WhatsappGroupMessage = { id: 'm2', group: 'OBRA AUCALLAMA', at: '2026-12-28T22:41:00.000Z', author: 'Jr', kind: 'image', media: { url: '/media/g/1.jpg' } };
    const group: WhatsappGroupView = { messages: [said, photo], people: [{ name: 'Jr', phone: '51900000001' }] };
    // Act
    const shown = whatsappGroupWithMentionNames(group, NAMES);
    // Assert
    expect(shown.messages[0]).toEqual({ ...said, text: '@Ing. Pérez @Jr porfavor su apoyo a @Rosa Quispe ya estan por llegar a esa zona' });
    expect(shown.messages[1]).toBe(photo);
    expect(shown.people).toBe(group.people);
    expect(group.messages[0]!.text).toBe(AUCALLAMA);
  });
});
