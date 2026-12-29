import { settleBeforeDisconnect } from '../../src/testMongo.js';

// A test file's `mongoose.disconnect()` waits for its own background queries: see the function.
settleBeforeDisconnect();
