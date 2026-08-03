import express from 'express';
import request from 'supertest';
import { createAuthMiddleware } from '../src/web/auth';

function buildApp(token: string): express.Express {
  const app = express();
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.use(createAuthMiddleware(token));
  app.get('/api/ping', (_req, res) => res.json({ ok: true }));
  return app;
}

describe('Task 35: Bearer Token auth middleware', () => {
  it('/healthz 不鉴权', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
  });

  it('无 token 访问 /api/* 返回 401', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping');
    expect(res.status).toBe(401);
  });

  it('错误 token 返回 401', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer wrong');
    expect(res.status).toBe(401);
  });

  it('正确 token 返回 200', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer secret-token');
    expect(res.status).toBe(200);
  });

  it('expectedToken 为空时拒绝所有 /api/* 请求', async () => {
    const app = buildApp('');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer anything');
    expect(res.status).toBe(401);
  });
});