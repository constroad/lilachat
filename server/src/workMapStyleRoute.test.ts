import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp } from './app.js';
import { WORK_MAP_STYLE } from '@lilachat/shared';

/**
 * The base map's style by address (José 30/12, the map with no signal): MapLibre's offline pack only takes a style
 * URL, and reads from it the tiles and the fonts to keep. Public, no base, no session, before the minimum-build gate.
 */
describe('GET /api/work-map-style.json', () => {
  it('serves the very style the map draws with, so the pack keeps its tiles and both fonts', async () => {
    // Arrange
    const app = buildApp({ minimumBuild: { current: () => 9999, refresh: () => undefined } });
    // Act
    const answer = await request(app).get('/api/work-map-style.json');
    // Assert
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual(JSON.parse(JSON.stringify(WORK_MAP_STYLE)));
  });
});
