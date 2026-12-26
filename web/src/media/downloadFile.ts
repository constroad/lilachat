import type { MouseEvent } from 'react';
import { downloadUrlOf } from '@lilachat/shared';

/**
 * «Descargar» on the web and the installed PWA saves the file with its own name and never leaves the page
 * (José 25/12). A `<a download target="_blank">` to another origin ignores `download`: the browser navigated to the
 * file and showed it (a photo, a video, a PDF) in its own viewer instead of saving it.
 *
 * - Our files (`/media/`): the server answers `?download=<name>` with `Content-Disposition: attachment`, which
 *   downloads from any origin without navigating.
 * - A file already in the page (`blob:`, `data:`): saved as it is.
 * - Anything else: fetched into the page and saved from there; only a host that refuses to be read opens in a tab.
 */
export async function downloadFile(url: string, name: string): Promise<void> {
  if (/[?&]download=/.test(url) || /^(blob|data):/.test(url)) return clickToSave(url, name);
  const own = downloadUrlOf(url, name);
  if (own !== url) return clickToSave(own, name);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const local = URL.createObjectURL(await response.blob());
    clickToSave(local, name);
    // The browser starts the download on the click; the address is let go once it has.
    setTimeout(() => URL.revokeObjectURL(local), 60_000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

function clickToSave(href: string, name: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** For a «Descargar» link: its `href` stays for «Copiar enlace», the click saves the file. */
export function saveOnClick(url: string, name: string) {
  return (event: MouseEvent) => {
    event.preventDefault();
    void downloadFile(url, name);
  };
}
