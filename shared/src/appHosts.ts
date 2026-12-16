/**
 * Where Obrix lives (José 15/12/2026): obrix.constroad.com. The old address, lilachat.constroad.com,
 * stays as an alias: installed APKs before 0.1.195, the OTA and bots still call it, and every link
 * shared before the rename points there. Links are generated with the new host and parsed with both.
 */
export const APP_HOST = 'obrix.constroad.com';
export const APP_WEB_URL = `https://${APP_HOST}`;
export const LEGACY_APP_HOSTS = ['lilachat.constroad.com'] as const;

/** `https://(obrix|lilachat).constroad.com`, for parsers of links shared before or after the rename. */
export const APP_ORIGIN_PATTERN = `https:\\/\\/(?:${[APP_HOST, ...LEGACY_APP_HOSTS].map((host) => host.replace(/\./g, '\\.')).join('|')})`;
