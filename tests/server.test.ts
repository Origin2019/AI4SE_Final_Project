import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/web/server';
import { LLMProvider, LLMResponse } from '../src/llm';

describe('Task 39: web server', () => {
  jest.setTimeout(60000);

  let workRoot: string;
  let templatesRoot: string;
  let publicDir: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'server-work-'));
    templatesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'server-tpl-'));
    publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-pub-'));
    const tpl = path.join(templatesRoot, 'simple-bug');
    fs.mkdirSync(path.join(tpl, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tpl, 'package.json'),
      JSON.stringify({ name: 'simple-bug', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(tpl, 'test.js'),
      'const a = require("./src/app"); if (a.value !== 42) { console.error("FAIL"); process.exit(1); } console.log("PASS"); process.exit(0);');
    fs.writeFileSync(path.join(tpl, 'src', 'app.js'), 'module.exports = { value: 0 };');
    fs.writeFileSync(path.join(publicDir, 'index.html'), '<h1>hi</h1>');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templatesRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(publicDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function mockLLM(): LLMProvider {
    let i = 0;
    return {
      chat: async (): Promise<LLMResponse> => {
        i++;
        if (i === 1) {
          return { role: 'assistant', content: JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }) };
        }
        if (i === 2) {
          return { role: 'assistant', content: JSON.stringify({ action: 'write', filePath: 'package.json', content: '{"name":"simple-bug","scripts":{"test":"node test.js"}}' }) };
        }
        return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
      },
    };
  }

  function buildApp() {
    return createApp({
      authToken: 'secret-token',
      templatesRoot,
      workRoot,
      publicDir,
      llmProvider: mockLLM(),
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
  }

  it('GET /healthz 返回 200（不鉴权）', async () => {
    const app = buildApp();
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('无 token 创建任务返回 401', async () => {
    const app = buildApp();
    const res = await request(app).post('/api/tasks').send({ projectId: 'simple-bug' });
    expect(res.status).toBe(401);
  });

  it('非法 projectId 返回 400', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', 'Bearer secret-token')
      .send({ projectId: 'not-a-project' });
    expect(res.status).toBe(400);
  });

  it('应完成创建 → 轮询 → 审批 → 完成 全流程', async () => {
    const app = buildApp();
    const auth = { Authorization: 'Bearer secret-token' };

    const createRes = await request(app).post('/api/tasks').set(auth).send({ projectId: 'simple-bug' });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.taskId;

    let pendingActionId: string | undefined;
    let finalTask: any;
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      expect(getRes.status).toBe(200);
      const task = getRes.body;
      if (!pendingActionId) {
        const ev = (task.events || []).find((e: any) => e.type === 'approval_pending');
        if (ev) pendingActionId = ev.actionId;
      }
      if (task.status === 'completed' || task.status === 'failed') {
        finalTask = task;
        break;
      }
    }
    expect(pendingActionId).toBeDefined();
    const approveRes = await request(app)
      .post(`/api/approvals/${pendingActionId}`)
      .set(auth)
      .send({ approved: true });
    expect(approveRes.status).toBe(200);

    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      finalTask = getRes.body;
      if (finalTask.status === 'completed' || finalTask.status === 'failed') break;
    }
    expect(finalTask.status).toBe('completed');
    expect(finalTask.result.success).toBe(true);
    const types = finalTask.events.map((e: any) => e.type);
    expect(types[0]).toBe('started');
    expect(types).toContain('approval_pending');
    expect(types[types.length - 1]).toBe('completed');
  });

  it('审批不存在的 actionId 返回 404', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/approvals/nope')
      .set('Authorization', 'Bearer secret-token')
      .send({ approved: true });
    expect(res.status).toBe(404);
  });

  it('GET / 返回静态页', async () => {
    const app = buildApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<h1>hi</h1>');
  });
});