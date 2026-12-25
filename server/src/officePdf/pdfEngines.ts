import { execFile } from 'node:child_process';
import { access, constants, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The programs that print a PDF on the server (José 25/12): the machine's Chrome, headless, for the HTML of a
 * docx, xlsx or csv; and LibreOffice when it is installed, which also opens doc, xls, ppt and the others. Nothing
 * is installed by Obrix: what is not on the machine is not used.
 */
const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const SOFFICE_CANDIDATES = ['/Applications/LibreOffice.app/Contents/MacOS/soffice', '/opt/homebrew/bin/soffice', '/usr/local/bin/soffice', '/usr/bin/soffice'];

/** One print never holds the machine longer than this. */
export const ENGINE_TIMEOUT_MS = 60_000;

const found = new Map<string, string | null>();

/** The first candidate that runs, looked up once per process. */
export async function firstExecutable(candidates: readonly string[]): Promise<string | null> {
  const key = candidates.join('|');
  if (found.has(key)) return found.get(key)!;
  let hit: string | null = null;
  for (const candidate of candidates) {
    if (await access(candidate, constants.X_OK).then(() => true, () => false)) {
      hit = candidate;
      break;
    }
  }
  found.set(key, hit);
  return hit;
}

export const findChrome = () => firstExecutable(CHROME_CANDIDATES);
export const findSoffice = () => firstExecutable(SOFFICE_CANDIDATES);

/**
 * Chrome with its own empty profile (never the person's running Chrome, which would take the job), no network
 * work of its own, no keychain prompt, and no date or address printed on the page. Scripts are stopped by the
 * page's own policy (`officeHtml.ts`): `--blink-settings=scriptEnabled=false` makes Chrome print nothing (25/12).
 */
export function chromePrintArgs(params: { htmlPath: string; pdfPath: string; profileDir: string }): string[] {
  return [
    '--headless',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--use-mock-keychain',
    '--password-store=basic',
    `--user-data-dir=${params.profileDir}`,
    '--no-pdf-header-footer',
    `--print-to-pdf=${params.pdfPath}`,
    pathToFileURL(params.htmlPath).href,
  ];
}

/** LibreOffice with a profile of its own, so a second run never waits on the first one's lock. */
export function sofficeArgs(params: { inputPath: string; outDir: string; profileDir: string }): string[] {
  return ['--headless', '--norestore', '--nolockcheck', `-env:UserInstallation=${pathToFileURL(params.profileDir).href}`, '--convert-to', 'pdf', '--outdir', params.outDir, params.inputPath];
}

/** Where LibreOffice leaves the PDF: the input's name with `.pdf`. */
export const sofficeOutputOf = (inputPath: string, outDir: string): string => path.join(outDir, `${path.parse(inputPath).name}.pdf`);

/** Runs a program to the end or kills it at the timeout. Resolves when it made a non-empty `output`. */
export function runToFile(command: string, args: readonly string[], output: string, timeoutMs = ENGINE_TIMEOUT_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 }, (error) => {
      void stat(output).then(
        (made) => (made.size > 0 ? resolve() : reject(new Error('the engine made an empty file'))),
        () => reject(new Error(error ? `the engine failed: ${error.killed ? 'timeout' : error.code ?? 'error'}` : 'the engine made no file'))
      );
    });
  });
}
