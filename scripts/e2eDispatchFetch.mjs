/** Loaded only into the E2E's local server: a stamped photo for the made-up Portal comes back to this machine, never to the real one. */
const QA_PORTAL = 'https://qa-portal.constroad.com';
const real = globalThis.fetch;
globalThis.fetch = (input, init) => (typeof input === 'string' && input.startsWith(QA_PORTAL) ? real(`${process.env.E2E_HOOK_URL}${input.slice(QA_PORTAL.length)}`, init) : real(input, init));
