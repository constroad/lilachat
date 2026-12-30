import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { borrarBaseDe } from '../../local/baseLocal';
import { dropKeptServiceAnswer, keepServiceAnswer, KEPT_SERVICE_KINDS, readKeptServiceAnswer } from './keptServiceAnswers';

/**
 * José 30/12: the PWA's Drive did not open without a connection, the APK's did. The service's answer is kept in the
 * person's own base (the one logout deletes whole), like the clients of a space.
 */
const PERSON = { userId: 'u-kept', phone: '', deviceId: 'd-1' };
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const files = { files: [{ name: 't1.jpg', mime: 'image/jpeg', url: 'https://lila.constroad.com/files/companies/x/t1.jpg' }], driveUrl: null };

beforeEach(() => localStorage.setItem('lilachat.perfil', JSON.stringify(PERSON)));
afterEach(async () => {
  localStorage.removeItem('lilachat.perfil');
  await borrarBaseDe(PERSON.userId);
});

describe('the kept answers of a service', () => {
  it('keeps the Drive list and the detail, never the money', () => {
    expect([...KEPT_SERVICE_KINDS].sort()).toEqual(['detail', 'files']);
  });

  it('reads back what was kept, with when', async () => {
    // Act
    await keepServiceAnswer(target, 'files', 'srv-318', { value: files, savedAt: 1_000 });
    // Assert
    expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toEqual({ value: files, savedAt: 1_000 });
    expect(await readKeptServiceAnswer(target, 'files', 'srv-other')).toBeNull();
  });

  it('a refusal drops the copy', async () => {
    await keepServiceAnswer(target, 'files', 'srv-318', { value: files, savedAt: 1_000 });
    await dropKeptServiceAnswer(target, 'files', 'srv-318');
    expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toBeNull();
  });

  it('logout deletes the person base, and the copy with it', async () => {
    await keepServiceAnswer(target, 'files', 'srv-318', { value: files, savedAt: 1_000 });
    await borrarBaseDe(PERSON.userId);
    expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toBeNull();
  });

  it('another person in the same browser does not see it', async () => {
    await keepServiceAnswer(target, 'files', 'srv-318', { value: files, savedAt: 1_000 });
    localStorage.setItem('lilachat.perfil', JSON.stringify({ ...PERSON, userId: 'u-other' }));
    expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toBeNull();
    await borrarBaseDe('u-other');
  });

  it('without a profile nothing is kept nor read', async () => {
    localStorage.removeItem('lilachat.perfil');
    await keepServiceAnswer(target, 'files', 'srv-318', { value: files, savedAt: 1_000 });
    expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toBeNull();
  });

  it('the money asks are never written', async () => {
    await keepServiceAnswer(target, 'billing', 'srv-318', { value: files, savedAt: 1_000 });
    expect(await readKeptServiceAnswer(target, 'billing', 'srv-318')).toBeNull();
  });
});
