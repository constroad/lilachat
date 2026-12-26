import { describe, expect, it } from 'vitest';
import { driverContactOf, driverInitialsOf, phoneLabelOf, telUrlOf, whatsappUrlOf } from './driverContact.js';

/** José 26/12: the driver's phone and license, ready to call or write on WhatsApp (pm-02, pm-03). */
describe('whatsappUrlOf', () => {
  it('a Peruvian mobile without country code gets 51 in front, digits only', () => {
    // Arrange / Act / Assert
    expect(whatsappUrlOf('987 654 321')).toBe('https://wa.me/51987654321');
    expect(whatsappUrlOf('987-654-321')).toBe('https://wa.me/51987654321');
  });

  it('a number already written with +51, 0051 or 51 keeps its country code once', () => {
    expect(whatsappUrlOf('+51 987 654 321')).toBe('https://wa.me/51987654321');
    expect(whatsappUrlOf('0051987654321')).toBe('https://wa.me/51987654321');
    expect(whatsappUrlOf('51987654321')).toBe('https://wa.me/51987654321');
  });

  it('a foreign number written with + stays as it is', () => {
    expect(whatsappUrlOf('+58 412 1234567')).toBe('https://wa.me/584121234567');
  });

  it('a Lima landline, a short number or no digits cannot be written to', () => {
    expect(whatsappUrlOf('01 4567890')).toBeUndefined();
    expect(whatsappUrlOf('4567')).toBeUndefined();
    expect(whatsappUrlOf('sin número')).toBeUndefined();
    expect(whatsappUrlOf('')).toBeUndefined();
  });
});

describe('telUrlOf', () => {
  it('a mobile calls with its country code; a landline calls as written', () => {
    expect(telUrlOf('987654321')).toBe('tel:+51987654321');
    expect(telUrlOf('+51 987 654 321')).toBe('tel:+51987654321');
    expect(telUrlOf('01 4567890')).toBe('tel:014567890');
  });

  it('nothing to dial gives no link', () => {
    expect(telUrlOf('—')).toBeUndefined();
    expect(telUrlOf('123')).toBeUndefined();
  });
});

describe('phoneLabelOf', () => {
  it('a Peruvian mobile reads «+51 987 654 321»; anything else as Portal wrote it', () => {
    expect(phoneLabelOf('987654321')).toBe('+51 987 654 321');
    expect(phoneLabelOf('+51987654321')).toBe('+51 987 654 321');
    expect(phoneLabelOf('01 4567890')).toBe('01 4567890');
  });
});

describe('driverInitialsOf', () => {
  it('the first letters of the first two words, upper case', () => {
    expect(driverInitialsOf('Julio Quispe Huamán')).toBe('JQ');
    expect(driverInitialsOf('  rosa  ')).toBe('R');
    expect(driverInitialsOf('Ángel Ñique')).toBe('ÁÑ');
  });
});

describe('driverContactOf', () => {
  it('name, plate, phone, license and both buttons (pm-02)', () => {
    // Act
    const contact = driverContactOf({ driver: 'Julio Quispe Huamán', driverPhone: '987654321', driverLicense: 'Q12345678 · A-IIIb', plate: 'T2T-809' });
    // Assert
    expect(contact).toEqual({ name: 'Julio Quispe Huamán', initials: 'JQ', plate: 'T2T-809', phone: '+51 987 654 321', license: 'Q12345678 · A-IIIb', callUrl: 'tel:+51987654321', whatsappUrl: 'https://wa.me/51987654321' });
  });

  it('without a phone there are no buttons to fake (pm-03)', () => {
    const contact = driverContactOf({ driver: 'Rosa Mendoza Ccori', driverLicense: 'Q87654321 · A-IIIc' });
    expect(contact).toEqual({ name: 'Rosa Mendoza Ccori', initials: 'RM', license: 'Q87654321 · A-IIIc' });
  });

  it('a landline calls but has no WhatsApp; a phone with no digits counts as none', () => {
    expect(driverContactOf({ driver: 'Luis', driverPhone: '01 4567890' })).toEqual({ name: 'Luis', initials: 'L', phone: '01 4567890', callUrl: 'tel:014567890' });
    expect(driverContactOf({ driver: 'Luis', driverPhone: 'no tiene' })).toEqual({ name: 'Luis', initials: 'L' });
  });

  it('a phone with no name still shows, named «Chofer»; nothing at all gives no block', () => {
    expect(driverContactOf({ driverPhone: '987654321' })).toMatchObject({ name: 'Chofer', initials: 'C', whatsappUrl: 'https://wa.me/51987654321' });
    expect(driverContactOf({ plate: 'T2T-809' })).toBeUndefined();
  });
});
