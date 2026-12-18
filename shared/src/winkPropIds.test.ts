import { describe, expect, it } from 'vitest';
import { WINK_PROPS } from './winkArt.js';
import { WINK_PROP_IDS } from './winkPropIds.js';

/** 17/12: the names live apart from the art so the web's main script does not carry it; they must not drift. */
describe('the props names', () => {
  it('are exactly the props with art', () => expect([...WINK_PROP_IDS].sort()).toEqual(Object.keys(WINK_PROPS).sort()));
});
