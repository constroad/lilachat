import { describe, expect, it } from 'vitest';
import { ESTADO_INICIAL } from '../respaldo/estadoDeRespaldo';
import { backupValue, versionValue } from './rowValues';

/** What the rows of «Ajustes» say at the right, before the arrow (José 16/12, option B). */
describe('backupValue', () => {
  const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);

  it('says when the last backup went up', () => {
    expect(backupValue({ ...ESTADO_INICIAL, ultimoRespaldoEn: NOW - 9 * 3_600_000 }, NOW)).toBe('hace 9 h');
  });

  it('without a key there is no backup; with one and nothing up yet, it is pending', () => {
    expect(backupValue({ ...ESTADO_INICIAL, decision: 'sin_passphrase' }, NOW)).toBe('Sin copia');
    expect(backupValue({ ...ESTADO_INICIAL, decision: 'armar' }, NOW)).toBe('Pendiente');
  });
});

describe('versionValue', () => {
  it('says the version that waits, or the one installed', () => {
    expect(versionValue({ estado: 'hay-nueva', version: '0.1.196' }, '0.1.195')).toBe('Nueva 0.1.196');
    expect(versionValue({ estado: 'al-dia' }, '0.1.195')).toBe('APK 0.1.195');
    expect(versionValue(null, '0.1.195')).toBe('APK 0.1.195');
  });
});
