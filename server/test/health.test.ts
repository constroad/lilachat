import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';

/**
 * El contrato mínimo del server (F0): el health que Torre va a consultar.
 *
 * `deploy-mini` §1: el health check prueba que ESTE servicio contesta, así que
 * el payload lleva el nombre — un puerto respondido por otro proceso no puede
 * pasar por Lilachat.
 */
describe('GET /api/health', () => {
  it('responde 200 con la identidad del servicio', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'lilachat-server' });
  });

  it('declara la versión, para saber qué corre en producción', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.body.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('reports the deployed commit, null outside a Torre release (ota-publish waits for it)', async () => {
    // Act
    const response = await request(buildApp()).get('/api/health');
    // Assert
    expect(response.body).toHaveProperty('sha', null);
  });

  it('does not announce the framework (no X-Powered-By, audit 15/12/2026)', async () => {
    // Act
    const response = await request(buildApp()).get('/api/health');
    // Assert
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('una ruta desconocida da 404 JSON, no un stack', async () => {
    const response = await request(buildApp()).get('/api/no-existe');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Not found' });
  });

  it('says whether the base answers, and stays 200 without it (a base outage is not a bad release)', async () => {
    // Act: no test connects the global mongoose here
    const response = await request(buildApp()).get('/api/health');
    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('db', 'desconectado');
  });
});
