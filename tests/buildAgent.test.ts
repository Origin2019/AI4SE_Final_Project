import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createTaskExecutor } from '../src/web/buildAgent';
import { createApprovalWaiter } from '../src/web/approvalWaiter';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';

describe('Task 38: buildAgent createTaskExecutor', () => {
  jest.setTimeout(30000);

  let workRoot: string;
  let templatesRoot: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'buildagent-work-'));
    templatesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'buildagent-tpl-'));
    const tpl = path.join(templatesRoot, 'simple-bug');
    fs.mkdirSync(path.join(tpl, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tpl, 'package.json'),
      JSON.stringify({ name: 'simple-bug', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(tpl, 'test.js'),
      'const a = require("./src/app"); if (a.value !== 42) { console.error("FAIL"); process.exit(1); } console.log("PASS"); process.exit(0);');
    fs.writeFileSync(path.join(tpl, 'src', 'app.js'), 'module.exports = { value: 0 };');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templatesRoot, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function sequentialLLM(responses: string[]): LLMProvider {
    let i = 0;
    return {
      chat: async (): Promise<LLMResponse> => {
        const content = responses[i] !== undefined ? responses[i] : responses[responses.length - 1];
        i++;
        return { role: 'assistant', content };
      },
    };
  }

  it('应复制模板到沙箱、执行 mock LLM 流程并完成', async () => {
    const llm = sequentialLLM([
      JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }),
      JSON.stringify({ action: 'test' }),
    ]);
    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter: createApprovalWaiter(),
      llmProvider: llm,
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
    const events: string[] = [];
    const result = await executor('task-1', 'simple-bug', {
      pushEvent: (e) => events.push(e.type),
    });

    expect(result.success).toBe(true);
    expect(events[0]).toBe('started');
    expect(events[events.length - 1]).toBe('completed');
    const sandboxLeftovers = fs.readdirSync(workRoot).filter((n) => n.startsWith('coding-agent-web-'));
    expect(sandboxLeftovers).toHaveLength(0);
  });

  it('治理拦截危险命令时发出 approval_pending，批准后继续', async () => {
    const waiter = createApprovalWaiter();
    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter,
      hitlTimeoutMs: 5000,
      llmProvider: sequentialLLM([
        JSON.stringify({ action: 'write', filePath: 'package.json', content: '{}' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }),
JSON.stringify({ action: 'test', command: 'node test.js' }),
      ]),
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
    const events: string[] = [];
    let pendingActionId: string | undefined;

    const runPromise = executor('task-2', 'simple-bug', {
      pushEvent: (e) => {
        events.push(e.type);
        if (e.type === 'approval_pending') {
          pendingActionId = e.actionId;
        }
      },
    });

    for (let i = 0; i < 50 && !pendingActionId; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(pendingActionId).toBeDefined();
    expect(events).toContain('approval_pending');
    const approved = waiter.resolve(pendingActionId!, true);
    expect(approved).toBe(true);

    const result = await runPromise;
    expect(result.success).toBe(true);
    expect(events[events.length - 1]).toBe('completed');
  });

  it('未配置 key 且未注入 LLM 时应使用 mock（确定性，不发起外部调用）', async () => {
    const prevKey = process.env.CODING_AGENT_API_KEY;
    delete process.env.CODING_AGENT_API_KEY;

    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter: createApprovalWaiter(),
      acquireFailingTestOutput: async () => 'FAIL: x',
      testCommand: 'node test.js',
    });
    const result = await executor('task-3', 'simple-bug', { pushEvent: () => {} });
    expect(result.status).toBe('max_iterations');

    if (prevKey !== undefined) process.env.CODING_AGENT_API_KEY = prevKey;
  });
});