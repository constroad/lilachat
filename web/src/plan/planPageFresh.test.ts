import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain ESM build script, without types
import { planSourcesHash } from '../../scripts/planPageSources.mjs';

/** José 29/12: the APK draws plans with the page built from these sources; a viewer change ships with its page. */
const GENERATED = path.resolve(__dirname, '../../../app/src/chat/plan/generated/planViewerPage.ts');

describe('the APK plan viewer page', () => {
  it('was built from the current viewer sources (run `node web/scripts/build-plan-page.mjs`)', () => {
    // Arrange
    const generated = readFileSync(GENERATED, 'utf8');
    // Act
    const built = /PLAN_PAGE_SOURCE_HASH = ["']([0-9a-f]+)["']/.exec(generated)?.[1];
    // Assert
    expect(built).toBe(planSourcesHash());
  });
});
