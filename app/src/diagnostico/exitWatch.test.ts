import { describe, expect, it } from 'vitest';
import { heartbeatOf, reportVersion, stallMessage, uncleanExitMessage } from './exitWatch';

/** José 31/12: the freeze in «Recorrer obra» left nothing in LilaStore. */
const NOW = Date.parse('2026-12-31T11:30:00Z');

describe('a run that died in front of her', () => {
  it('is reported at the next launch from its last heartbeat', () => {
    expect(uncleanExitMessage({ at: NOW - 12 * 60_000, clean: false }, NOW)).toBe('La app se cerró estando al frente (traba o cierre del sistema). Último latido: hace 12 min.');
  });

  it('says nothing after a clean exit, a missing or old heartbeat, or a clock that went back', () => {
    expect(uncleanExitMessage({ at: NOW - 60_000, clean: true }, NOW)).toBeNull();
    expect(uncleanExitMessage(null, NOW)).toBeNull();
    expect(uncleanExitMessage({ at: NOW - 8 * 24 * 60 * 60_000, clean: false }, NOW)).toBeNull();
    expect(uncleanExitMessage({ at: NOW + 60_000, clean: false }, NOW)).toBeNull();
  });

  it('reads only a well-formed heartbeat', () => {
    expect(heartbeatOf(JSON.stringify({ at: NOW, clean: false }))).toEqual({ at: NOW, clean: false });
    expect(heartbeatOf('{"at":"ayer"}')).toBeNull();
    expect(heartbeatOf('no es json')).toBeNull();
    expect(heartbeatOf(null)).toBeNull();
  });
});

describe('what each report says', () => {
  it('names the OTA that ran', () => {
    expect(reportVersion('0.1.199', '754d897d-cb0f-4599-97ab-9bd8e667a542')).toBe('0.1.199 · ota 754d897d');
    expect(reportVersion('0.1.199', null)).toBe('0.1.199');
  });

  it('a long stall reads as a freeze', () => {
    expect(stallMessage(12_400)).toBe('El hilo de JS estuvo bloqueado 12 s (la app se sintió congelada).');
  });
});
