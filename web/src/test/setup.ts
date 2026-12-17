import '@testing-library/jest-dom/vitest';
// La base local (W1) vive en IndexedDB, que jsdom no trae.
import 'fake-indexeddb/auto';
import { configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { forgetAllSpaces } from '../spaces/spaceCache';

// 17/12: with the Mac busy, 1 s was not enough for eight tests that pass alone. A waitFor still ends as soon as it holds.
configure({ asyncUtilTimeout: 8_000 });

// The spaces' cache lives at module level (22/10): each test starts without what the previous one saw.
afterEach(() => forgetAllSpaces());
