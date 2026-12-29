import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromePrintArgs, EngineError, firstExecutable, runToFile, sofficeArgs, sofficeOutputOf, stderrTailOf } from './pdfEngines.js';

describe('pdfEngines', () => {
  it('Chrome prints with its own profile and without the date and address on the page', () => {
    // Act
    const args = chromePrintArgs({ htmlPath: '/tmp/w/document.html', pdfPath: '/tmp/w/document.pdf', profileDir: '/tmp/w/profile' });
    // Assert
    expect(args).toEqual(expect.arrayContaining(['--headless', '--user-data-dir=/tmp/w/profile', '--no-pdf-header-footer', '--print-to-pdf=/tmp/w/document.pdf']));
    expect(args.at(-1)).toBe('file:///tmp/w/document.html');
    // Scripts off makes Chrome print nothing (25/12): the page's policy stops them instead.
    expect(args.some((arg) => arg.startsWith('--blink-settings'))).toBe(false);
  });

  it('LibreOffice converts with a profile of its own, and its PDF keeps the input name', () => {
    // Act
    const args = sofficeArgs({ inputPath: '/tmp/w/document.doc', outDir: '/tmp/w/out', profileDir: '/tmp/w/lo' });
    // Assert
    expect(args).toEqual(['--headless', '--norestore', '--nolockcheck', '-env:UserInstallation=file:///tmp/w/lo', '--convert-to', 'pdf', '--outdir', '/tmp/w/out', '/tmp/w/document.doc']);
    expect(sofficeOutputOf('/tmp/w/document.doc', '/tmp/w/out')).toBe('/tmp/w/out/document.pdf');
  });

  it('a program that is not there is not used', async () => {
    // Act / Assert
    expect(await firstExecutable(['/nowhere/soffice-qa'])).toBeNull();
    expect(await firstExecutable(['/nowhere/x', process.execPath])).toBe(process.execPath);
  });

  it('a program that makes no file or runs too long fails', async () => {
    // Act / Assert
    await expect(runToFile(process.execPath, ['-e', '0'], '/nowhere/out.pdf')).rejects.toThrow('the engine made no file');
    await expect(runToFile(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], '/nowhere/out.pdf', 100)).rejects.toThrow('timeout');
  });

  it('a failure carries the last lines of stderr, and megabytes of warnings do not kill the program', async () => {
    // Arrange: 2 MB of warnings (a Civil 3D DWG makes thousands), then the error, and no file.
    const script = "for (let i = 0; i < 40000; i++) console.error('Warning: unknown class AECC_' + i + ' ' + 'x'.repeat(40)); console.error('Error: broken at /Users/someone/plans/plan.dwg'); process.exitCode = 4;";
    // Act
    const failure = await runToFile(process.execPath, ['-e', script], '/nowhere/out.dxf').catch((error: unknown) => error);
    // Assert
    expect(failure).toBeInstanceOf(EngineError);
    expect((failure as EngineError).message).toBe('the engine failed: 4');
    expect((failure as EngineError).stderrTail).toHaveLength(20);
    expect((failure as EngineError).stderrTail.at(-1)).toBe('Error: broken at plan.dwg');
  });

  it('a program that made its file resolves with the end of its stderr', async () => {
    // Arrange
    const workDir = await mkdtemp(path.join(os.tmpdir(), 'engine-test-'));
    const output = path.join(workDir, 'out.txt');
    const script = `require('fs').writeFileSync(${JSON.stringify(output)}, 'ok'); console.error('obrix-cad {}');`;
    // Act
    const run = await runToFile(process.execPath, ['-e', script], output);
    // Assert
    expect(run).toEqual({ exitCode: 0, stderrTail: ['obrix-cad {}'] });
    await rm(workDir, { recursive: true, force: true });
  });
});

describe('stderrTailOf', () => {
  it('keeps the last lines, each absolute path down to its file name', () => {
    // Arrange
    const stderr = 'line 1\n\n  File "/Users/jose/.obrix-cad/lib/python3.15/site-packages/ezdxf/entities/dimension.py", line 432\r\nC:\\Proyectos\\Jose\\plano.dwg not found\n';
    // Act
    const tail = stderrTailOf(stderr, 2);
    // Assert
    expect(tail).toEqual(['File "dimension.py", line 432', 'plano.dwg not found']);
  });

  it('cuts long lines and drops empty ones', () => {
    // Act
    const tail = stderrTailOf(`${'w'.repeat(500)}\n\n\n`);
    // Assert
    expect(tail).toEqual(['w'.repeat(200)]);
  });
});
