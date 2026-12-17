import { shelfOf, type ShelfEntry, type TimemarkStampAsked } from '@lilachat/shared';
import { loadPerfil } from '../../api';
import { baseDe, type BaseLocal } from '../../local/baseLocal';

type EvidenceSource = { file: File; stamp?: TimemarkStampAsked | undefined };
type EvidenceEntry = ShelfEntry<EvidenceSource>;
const PREFIX = 'dispatch-upload:';

/** In the person's own local base, which signing out deletes whole: nobody inherits a photo. */
export const shelfOfBase = (base: BaseLocal) => ({
  keep: async (entry: EvidenceEntry): Promise<void> => void (await base.meta.put({ clave: `${PREFIX}${entry.id}`, valor: entry })),
  drop: (id: string): Promise<void> => base.meta.delete(`${PREFIX}${id}`),
  async waiting(spaceId: string): Promise<EvidenceEntry[]> {
    const rows = await base.meta.where('clave').startsWith(PREFIX).toArray();
    const { waiting, expired } = shelfOf(rows.map((row) => row.valor as EvidenceEntry), spaceId, Date.now());
    await base.meta.bulkDelete(expired.map((entry) => `${PREFIX}${entry.id}`));
    return waiting;
  },
  spaces: async (): Promise<string[]> => (await base.meta.where('clave').startsWith(PREFIX).toArray()).map((row) => (row.valor as EvidenceEntry).spaceId),
});

const NOTHING_KEPT = { keep: async () => undefined, drop: async () => undefined, waiting: async (): Promise<EvidenceEntry[]> => [], spaces: async (): Promise<string[]> => [] };

export function shelfHere(): ReturnType<typeof shelfOfBase> {
  const userId = loadPerfil()?.userId;
  return userId ? shelfOfBase(baseDe(userId)) : NOTHING_KEPT;
}
