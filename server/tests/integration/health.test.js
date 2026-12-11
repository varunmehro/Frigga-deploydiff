import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

describe('GET /api/health', () => {
  const app = createApp();

  it('returns 200 and service health metadata', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      service: 'deploydiff-server',
    });
    expect(typeof response.body.data.timestamp).toBe('string');
  });

  it('returns 404 JSON error for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/does-not-exist',
      },
    });
  });

  it('returns 400 INVALID_JSON for malformed JSON payloads', async () => {
    const response = await request(app)
      .post('/api/repositories')
      .set('Content-Type', 'application/json')
      .send('{"url": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  });
});
