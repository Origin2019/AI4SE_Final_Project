import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { runMainLoop, MainLoopOptions, MainLoopResult, LoopEvent } from '../src/agent/mainLoop';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine, GovernanceEngine } from '../src/governance';
import { createMemorySystem, MemorySystem } from '../src/memory';

function createSimpleProject(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'package.json'),
    JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } }));
  fs.writeFileSync(path.join(projectDir, 'test.js'),
    'console.log("All tests passed"); process.exit(0);');
  fs.writeFileSync(path.join(projectDir, 'src', 'app.js'),
    'module.exports = { value: 42 };');
  return projectDir;
}

function createSequentialLLM(responses: string[]): LLMProvider {
  let callIndex = 0;
  return {
    chat: async (_m: LLMMessage[]): Promise<LLMResponse> => {
      const content = responses[callIndex] !== undefined
        ? responses[callIndex]
        : responses[responses.length - 1];
      callIndex++;
      return { role: 'assistant', content };
    },
  };
}

describe('Task 31: mainLoop onEvent', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mainloop-event-'));
    projectDir = createSimpleProject(testDir);
    governanceEngine = createGovernanceEngine();
    memorySystem = createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') });
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('不传 onEvent 时行为不变，事件列表为空', async () => {
    const responses = [JSON.stringify({ action: 'test' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      testCommand: 'node test.js',
    });
    expect(result.status).toBe('completed');
    expect(result.success).toBe(true);
  });

  it('应收集 started / llm_response / action_proposed / action_result / completed 事件', async () => {
    const events: LoopEvent[] = [];
    const responses = [
      JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
      JSON.stringify({ action: 'test' }),
    ];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.success).toBe(true);
    const types = events.map((e) => e.type);
    expect(types[0]).toBe('started');
    expect(types).toContain('llm_response');
    expect(types).toContain('action_proposed');
    expect(types).toContain('action_result');
    expect(types[types.length - 1]).toBe('completed');

    const started = events.find((e) => e.type === 'started');
    expect(started && started.type === 'started' ? started.taskId : '').toBe(result.taskId);
    const completed = events.find((e) => e.type === 'completed');
    expect(completed && completed.type === 'completed' ? completed.result : null).toEqual(result);
  });

  it('LLM 调用失败应发送 failed 事件并携带完整结果', async () => {
    const events: LoopEvent[] = [];
    const llmProvider: LLMProvider = {
      chat: async (_m: LLMMessage[]): Promise<LLMResponse> => { throw new Error('LLM boom'); },
    };
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider,
      governanceEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.status).toBe('error');
    const failed = events[events.length - 1];
    expect(failed && failed.type === 'failed' ? failed.result : null).toEqual(result);
  });

  it('onEvent 回调抛异常不应中断 agent 执行（safeEmit）', async () => {
    const responses = [JSON.stringify({ action: 'test' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      onEvent: () => { throw new Error('handler bug'); },
      testCommand: 'node test.js',
    });
    expect(result.success).toBe(true);
    expect(result.status).toBe('completed');
  });

  it('用户拒绝审批应发送 failed 事件（user_rejected）', async () => {
    const events: LoopEvent[] = [];
    const govEngine = createGovernanceEngine({ hitlOptions: { promptFn: async () => 'N' } });
    const responses = [JSON.stringify({ action: 'command', command: 'rm -rf /' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine: govEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.status).toBe('user_rejected');
    const last = events[events.length - 1];
    expect(last && last.type === 'failed' ? last.result.status : '').toBe('user_rejected');
  });
});