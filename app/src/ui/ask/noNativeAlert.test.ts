import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');
const sources = (readdirSync(SRC, { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'));

describe('the app\'s questions', () => {
  it('no screen opens Android\'s own dialog (José 16/12): they use `ui/ask/alert`', () => {
    const native = sources.filter((file) => /import \{[^}]*\bAlert\b[^}]*\} from 'react-native'/.test(readFileSync(join(SRC, file), 'utf8')));
    expect(native).toEqual([]);
  });
});
