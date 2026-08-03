import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import request from 'supertest';
import { createApp } from '../src/web/server';

const BUGGY_CALCULATOR = `function add(a, b) {
  return a - b;
}
function subtract(a, b) { return a - b; }
function multiply(a, b) { return a * b; }
function divide(a, b) {
  if (b === 0) throw new Error('除数不能为零');
  return a / b;
}
module.exports = { add, subtract, multiply, divide };`;

const TEST_JS = `const { add, subtract, multiply, divide } = require('./src/calculator.ts');
const assert = require('assert');
assert.strictEqual(add(1, 2), 3, '1+2 should be 3');
assert.strictEqual(add(-1, 1), 0, '-1+1 should be 0');
assert.strictEqual(subtract(5, 3), 2, '5-3 should be 2');
assert.strictEqual(multiply(3, 4), 12, '3*4 should be 12');
assert.strictEqual(divide(10, 2), 5, '10/2 should be 5');
assert.throws(() => divide(10, 0), /除数不能为零/);
console.log('All tests passed!');`;

describe('Web demo mock integration', () => {
  jest.setTimeout(90000);

  let workRoot: string;
  let templatesRoot: string;
  let publicDir: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-work-'));
    templatesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-tpl-'));
    publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-pub-'));

    const tpl = path.join(templatesRoot, 'simple-bug');
    fs.mkdirSync(path.join(tpl, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tpl, 'src', 'calculator.ts'), BUGGY_CALCULATOR);
    fs.writeFileSync(path.join(tpl, 'test.js'), TEST_JS);
    fs.writeFileSync(path.join(tpl, 'package.json'),
      JSON.stringify({ name: 'simple-bug', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(publicDir, 'index.html'), '<h1>demo</h1>');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templatesRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(publicDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function buildApp() {
    return createApp({
      authToken: 'demo-token',
      templatesRoot,
      workRoot,
      publicDir,
      acquireFailingTestOutput: async () => 'FAIL: add(1,2) expected 3 but got -1',
      testCommand: 'node test.js',
    });
  }

  it('demo mock 全流程：approval_pending → 批准 → completed', async () => {
    const app = buildApp();
    const auth = { Authorization: 'Bearer demo-token' };

    const createRes = await request(app).post('/api/tasks').set(auth).send({ projectId: 'simple-bug' });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.taskId;

    let pendingActionId: string | undefined;
    let finalTask: any;

    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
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
    expect(finalTask).toBeUndefined();

    const approveRes = await request(app)
      .post(`/api/approvals/${pendingActionId}`)
      .set(auth)
      .send({ approved: true });
    expect(approveRes.status).toBe(200);

    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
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

  it('demo mock 拒绝流程：approval_pending → 拒绝 → failed', async () => {
    const app = buildApp();
    const auth = { Authorization: 'Bearer demo-token' };

    const createRes = await request(app).post('/api/tasks').set(auth).send({ projectId: 'simple-bug' });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.taskId;

    let pendingActionId: string | undefined;

    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      expect(getRes.status).toBe(200);
      const task = getRes.body;
      const ev = (task.events || []).find((e: any) => e.type === 'approval_pending');
      if (ev) {
        pendingActionId = ev.actionId;
        break;
      }
    }

    expect(pendingActionId).toBeDefined();

    const rejectRes = await request(app)
      .post(`/api/approvals/${pendingActionId}`)
      .set(auth)
      .send({ approved: false });
    expect(rejectRes.status).toBe(200);

    let finalTask: any;
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      finalTask = getRes.body;
      if (finalTask.status === 'completed' || finalTask.status === 'failed') break;
    }

    expect(finalTask.status).toBe('failed');
    expect(finalTask.result.success).toBe(false);
    expect(finalTask.result.status).toBe('user_rejected');
    const types = finalTask.events.map((e: any) => e.type);
    expect(types).toContain('approval_pending');
    expect(types[types.length - 1]).toBe('failed');
  });
});