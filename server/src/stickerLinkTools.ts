import { spawn } from 'node:child_process';

/**
 * How the server runs yt-dlp, ffmpeg and ffprobe for a sticker from a link:
 * `spawn` with an argument array (never a shell), a hard timeout that kills
 * the process, and bounded output. Tests pass a fake runner.
 */
export type ToolRun = { code: number | null; stdout: string; stderr: string; timedOut: boolean; missing: boolean };
export type ToolRunner = (bin: string, args: readonly string[], options: { timeoutMs: number; signal?: AbortSignal; onLine?: (line: string) => void }) => Promise<ToolRun>;

/** A probe's JSON of a long YouTube video is a few MB; more than this is not read. */
const MAX_OUTPUT_CHARS = 8 * 1024 * 1024;
/** stderr is only read to classify the error: its tail is enough. */
const STDERR_TAIL_CHARS = 16 * 1024;
const KILL_GRACE_MS = 2_000;

export const ytDlpBin = (): string => process.env.YTDLP_BIN || 'yt-dlp';
export const ffmpegBin = (): string => process.env.FFMPEG_BIN || 'ffmpeg';
export const ffprobeBin = (): string => process.env.FFPROBE_BIN || 'ffprobe';

/** Passes each whole line to `onLine` as it arrives. */
function lineReader(onLine: ((line: string) => void) | undefined): (chunk: string) => void {
  let rest = '';
  return (chunk) => {
    if (!onLine) return;
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop() ?? '';
    for (const line of lines) onLine(line);
  };
}

export const runTool: ToolRunner = (bin, args, options) =>
  new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const child = spawn(bin, [...args], { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    const stop = () => {
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS).unref();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, options.timeoutMs);
    options.signal?.addEventListener('abort', stop, { once: true });
    const readLine = lineReader(options.onLine);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (stdout.length < MAX_OUTPUT_CHARS) stdout += chunk;
      readLine(chunk);
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL_CHARS);
    });
    const finish = (run: Omit<ToolRun, 'stdout' | 'stderr' | 'timedOut'>) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', stop);
      resolve({ ...run, stdout, stderr, timedOut });
    };
    child.on('error', (error: NodeJS.ErrnoException) => finish({ code: null, missing: error.code === 'ENOENT' }));
    child.on('close', (code) => finish({ code, missing: false }));
  });

/** «2026.10.26», or null when yt-dlp is not installed. Logged with each failure: an old one breaks on YouTube's changes. */
export async function ytDlpVersion(run: ToolRunner): Promise<string | null> {
  const answer = await run(ytDlpBin(), ['--version'], { timeoutMs: 10_000 });
  return answer.missing || answer.code !== 0 ? null : answer.stdout.trim().slice(0, 40) || null;
}
