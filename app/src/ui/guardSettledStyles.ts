import { guardCollector, type StyleCollector } from './settledStyles';

// The same file Metro resolves for `react-native-reanimated` (its `react-native` field is `src/index`), so it is the
// library's own object. `require`: the package does not export it, and its source is not for our type check.
const { PropsRegistryGarbageCollector } = require('react-native-reanimated/src/PropsRegistryGarbageCollector') as {
  PropsRegistryGarbageCollector: StyleCollector;
};

guardCollector(PropsRegistryGarbageCollector, Date.now);
