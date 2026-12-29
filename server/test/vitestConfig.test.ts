import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { workerCap } from '../vitest.config.js';
import { SERIAL_TEST_FILES } from '../vitest.workspace.js';

const SERVER_ROOT = path.resolve(import.meta.dirname, '..');

describe('workerCap', () => {
  it('takes CONSTROAD_GATES_WORKER_CAP when it is a positive whole number', () => {
    expect(workerCap('2')).toBe(2);
  });

  it('falls back to three when the variable is missing, empty, zero or not a number', () => {
    for (const raw of [undefined, '', '0', '-1', 'two']) expect(workerCap(raw)).toBe(3);
  });
});

describe('the serial group', () => {
  it('names files that exist, so a rename never sends one back to the parallel group in silence', () => {
    for (const file of SERIAL_TEST_FILES) expect(existsSync(path.join(SERVER_ROOT, file)), file).toBe(true);
  });
});
