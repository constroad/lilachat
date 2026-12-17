import { haceCuanto } from '@lilachat/shared';
import type { EstadoDeRespaldo } from '../respaldo/estadoDeRespaldo';
import type { ResultadoDelChequeo } from './actualizacion';

/** «Copia de seguridad» at a glance: when the last one went up. What went wrong is said under the title. */
export function backupValue(state: EstadoDeRespaldo, now: number): string {
  if (state.decision === 'sin_passphrase') return 'Sin copia';
  return state.ultimoRespaldoEn === null ? 'Pendiente' : haceCuanto(state.ultimoRespaldoEn, now);
}

/** «Ayuda y versión»: the version waiting to be installed, or the one running. «APK»: the PWA looks the same and says «PWA» (José 17/12). */
export function versionValue(check: ResultadoDelChequeo | null, installed: string): string {
  return check?.estado === 'hay-nueva' ? `Nueva ${check.version}` : `APK ${installed}`;
}
