import { configDefaults, defineWorkspace } from 'vitest/config';

/**
 * Files that run one at a time, after the rest, in one process (29/12). Each
 * converts real plans and documents with Python (ezdxf), LibreDWG's dwg2dxf
 * and a headless Chrome: three of them at once next to the emulator is what
 * makes this shared Mac page. None of them uses MongoDB.
 */
export const SERIAL_TEST_FILES = [
  'src/officePdf/cadPdf.test.ts',
  'src/officePdf/cadPdfEdgeCases.test.ts',
  'src/officePdf/cadPlan.test.ts',
  'src/officePdf/officePdfService.test.ts',
];

const shared = {
  // The socket tests start real servers and are slower than the default.
  testTimeout: 20_000,
  hookTimeout: 90_000,
  // supertest calls the app where nothing else of the tests listens (01/11); a file's
  // `mongoose.disconnect()` waits for its own background queries (29/12). See each file.
  setupFiles: ['./test/setup/supertestOnLoopback.ts', './test/setup/settleMongoose.ts'],
};

export default defineWorkspace([
  {
    test: {
      ...shared,
      name: 'server',
      exclude: [...configDefaults.exclude, ...SERIAL_TEST_FILES],
      // One mongod for the run; each file gets its own databases on it.
      globalSetup: ['./test/setup/mongoGlobalSetup.ts'],
    },
  },
  {
    test: {
      ...shared,
      name: 'server-serial',
      include: SERIAL_TEST_FILES,
      poolOptions: { forks: { singleFork: true } },
    },
  },
]);
