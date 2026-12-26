/** Loaded only into the E2E's local server: a stamped photo for the made-up Portal comes back to this machine, never to the real one. */
const QA_PORTAL = 'https://qa-portal.constroad.com';
/** The store's minimum build is production's: the QA dev client is older and would be turned away (`minimumVersion.ts`). */
const STORE_MIN = 'https://lilastore.constroad.com/api/v1/apps/lilachat/min-version';
/** The made-up work map of `e2ePlanta.ts` (José 26/12): only Portal's public client-portal path comes back here. */
const CLIENT_PORTAL = 'https://constroad.com/api/public/client-portal/';
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (typeof input === 'string' && input.startsWith(STORE_MIN)) return Promise.resolve(Response.json({ minVersionCode: 0 }));
  if (typeof input === 'string' && input.startsWith(CLIENT_PORTAL)) return real(`${process.env.E2E_HOOK_URL}${input.slice('https://constroad.com'.length)}`, init);
  return typeof input === 'string' && input.startsWith(QA_PORTAL) ? real(`${process.env.E2E_HOOK_URL}${input.slice(QA_PORTAL.length)}`, init) : real(input, init);
};
