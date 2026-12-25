import { describe, expect, it } from 'vitest';
import { chromePrintArgs, firstExecutable, runToFile, sofficeArgs, sofficeOutputOf } from './pdfEngines.js';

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
});
