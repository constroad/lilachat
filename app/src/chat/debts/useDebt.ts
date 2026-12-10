import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { suscribirTarjeta, type Debt } from '@lilachat/shared';
import { listDebts, readDebt } from './debtsApi';
import { debtEntry, keepListedDebts, listedDebts, reloadDebt, watchDebt, type DebtEntry } from './debtStore';

const NO_WATCH = () => undefined;
const NO_DEBT: DebtEntry = { debt: undefined, failed: false };

/** A debt, live: shared by its summary, its movement cards and «Movimientos» (`debtStore`). Without `debtId` it asks nothing. */
export function useDebt(debtId: string | undefined, jwt: string): DebtEntry & { retry: () => void } {
  const subscribe = useCallback((listener: () => void) => (debtId ? watchDebt(debtId, () => readDebt(jwt, debtId), listener) : NO_WATCH), [debtId, jwt]);
  const snapshot = useCallback(() => (debtId ? debtEntry(debtId) : NO_DEBT), [debtId]);
  const entry = useSyncExternalStore(subscribe, snapshot, snapshot);
  const retry = useCallback(() => {
    if (debtId) void reloadDebt(debtId, () => readDebt(jwt, debtId));
  }, [debtId, jwt]);
  return { ...entry, retry };
}

/** My debts, live: read on opening «Deudas», when one appears or goes away (`version`) and with every payment. The last ones seen show at once. */
export function useDebts(jwt: string, version = ''): { debts: readonly Debt[] | null; failed: boolean; refreshing: boolean; reload: () => Promise<void> } {
  const [debts, setDebts] = useState(listedDebts);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const reload = useCallback(async () => {
    setRefreshing(true);
    const reply = await listDebts(jwt);
    setRefreshing(false);
    setFailed(!reply.ok);
    if (!reply.ok) return;
    keepListedDebts(reply.data.debts);
    setDebts(reply.data.debts);
  }, [jwt]);
  useEffect(() => {
    void reload();
  }, [reload, version]);
  const ids = (debts ?? []).map((debt) => debt.id).join(' ');
  useEffect(() => {
    const stops = ids.split(' ').filter(Boolean).map((id) => suscribirTarjeta('deuda', id, () => void reload()));
    return () => stops.forEach((stop) => stop());
  }, [ids, reload]);
  return { debts, failed, refreshing, reload };
}
