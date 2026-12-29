import { spawn } from 'node:child_process';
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

/** What a program said on stderr, its last lines kept (a dwg2dxf of a Civil 3D plan writes thousands of warnings). */
export type EngineRun = { exitCode: number | null; stderrTail: string[] };
export class EngineError extends Error {
  constructor(message: string, readonly stderrTail: string[]) {
    super(message);
  }
}

const STDERR_KEEP_BYTES = 16 * 1024;
const STDERR_TAIL_LINES = 20;
const STDERR_LINE_CHARS = 200;
const ABSOLUTE_PATH = /(?:[A-Za-z]:)?(?:[\\/][^\s'"\\/]+)+[\\/]([^\s'"\\/]*)/g;

/**
 * The last lines of a program's stderr, fit for the log: every absolute path down to its file name (no user folder,
 * no work folder), each line cut short.
 */
export function stderrTailOf(stderr: string, maxLines = STDERR_TAIL_LINES): string[] {
  return stderr
    .split(/\r?\n/)
    .map((line) => line.replace(ABSOLUTE_PATH, '$1').trim().slice(0, STDERR_LINE_CHARS))
    .filter((line) => line.length > 0)
    .slice(-maxLines);
}

/** Keeps only the end of a stream that can be megabytes long, so no buffer limit kills the program. */
function stderrKeeper(): { add: (chunk: Buffer) => void; text: () => string } {
  let kept = Buffer.alloc(0);
  return {
    add: (chunk) => {
      kept = Buffer.concat([kept, chunk]);
      if (kept.length > STDERR_KEEP_BYTES) kept = kept.subarray(kept.length - STDERR_KEEP_BYTES);
    },
    text: () => kept.toString('utf8'),
  };
}

const failureOf = (code: number | null, timedOut: boolean, spawnError: NodeJS.ErrnoException | null): string | null => {
  if (timedOut) return 'the engine failed: timeout';
  if (spawnError) return `the engine failed: ${spawnError.code ?? 'error'}`;
  return code === 0 ? null : `the engine failed: ${code ?? 'error'}`;
};

/**
 * Runs a program to the end or kills it at the timeout. Resolves when it made a non-empty `output` (even with an
 * error code: a partial file is still worth reading), with the end of its stderr for the log.
 */
export function runToFile(command: string, args: readonly string[], output: string, timeoutMs = ENGINE_TIMEOUT_MS): Promise<EngineRun> {
  return new Promise((resolve, reject) => {
    const stderr = stderrKeeper();
    let timedOut = false;
    let spawnError: NodeJS.ErrnoException | null = null;
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stderr.on('data', stderr.add);
    child.on('error', (error) => {
      spawnError = error;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const stderrTail = stderrTailOf(stderr.text());
      const failure = failureOf(code, timedOut, spawnError);
      void stat(output).then(
        (made) => (made.size > 0 ? resolve({ exitCode: code, stderrTail }) : reject(new EngineError('the engine made an empty file', stderrTail))),
        () => reject(new EngineError(failure ?? 'the engine made no file', stderrTail))
      );
    });
  });
}
