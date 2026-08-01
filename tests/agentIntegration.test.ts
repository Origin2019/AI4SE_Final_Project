import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  createAgent,
  AgentSystem,
  AgentSystemOptions,
  MainLoopResult,
} from '../src/agent';
import { runMainLoop } from '../src/agent/mainLoop';
import { parseAction } from '../src/agent/actionParser';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine, GovernanceEngine } from '../src/governance';
import { createMemorySystem, MemorySystem } from '../src/memory';

function createSimpleProject(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });

  fs.writeFileSync(
    path.join(projectDir, 'package.json'),
    JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } })
  );

  fs.writeFileSync(
    path.join(projectDir, 'test.js'),
    'console.log("All tests passed"); process.exit(0);'
  );

  fs.writeFileSync(
    path.join(projectDir, 'src', 'app.js'),
    'module.exports = { value: 42 };'
  );

  return projectDir;
}

function createFailingProject(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });

  fs.writeFileSync(
    path.join(projectDir, 'package.json'),
    JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } })
  );

  fs.writeFileSync(
    path.join(projectDir, 'test.js'),
    'const app = require("./src/app"); if (app.value !== 42) { console.error("FAIL: expected 42 but got " + app.value); process.exit(1); } console.log("All tests passed"); process.exit(0);'
  );

  fs.writeFileSync(
    path.join(projectDir, 'src', 'app.js'),
    'module.exports = { value: 0 };'
  );

  return projectDir;
}

function createSequentialLLM(responses: string[]): LLMProvider {
  let callIndex = 0;
  return {
    chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
      const content = responses[callIndex] !== undefined
        ? responses[callIndex]
        : responses[responses.length - 1];
      callIndex++;
      return { role: 'assistant', content };
    },
  };
}

describe('Task 25: Agent Integration', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-int-test-'));
    projectDir = createSimpleProject(testDir);
    governanceEngine = createGovernanceEngine();
    memorySystem = createMemorySystem({
      storageDir: path.join(testDir, '.coding-agent'),
    });
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  // ============================================================
  // Agent 初始化测试
  // ============================================================
  describe('Agent 初始化', () => {
    it('createAgent 应返回 AgentSystem 对象', () => {
      const responses = [JSON.stringify({ action: 'test' })];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
      });

      expect(agent).toBeDefined();
      expect(typeof agent.run).toBe('function');
    });

    it('run 方法应返回 Promise<MainLoopResult>', async () => {
      const responses = [JSON.stringify({ action: 'test' })];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result).toBeDefined();
      expect(result.status).toBeDefined();
      expect(result.success).toBeDefined();
      expect(result.iterations).toBeDefined();
      expect(result.taskId).toBeDefined();
      expect(result.actions).toBeDefined();
    });

    it('应正确存储和传递所有选项', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'specific failure',
        maxIterations: 5,
        taskDescription: 'Fix the bug',
        timeoutMs: 60000,
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.success).toBe(true);
      expect(result.iterations).toBeLessThanOrEqual(5);
      expect(result.taskId).toMatch(/^task-/);
    });

    it('应能处理失败测试项目', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: failingDir,
        failingTestOutput: 'FAIL: expected 42 but got 0',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.iterations).toBe(3);
    });
  });

  // ============================================================
  // 系统集成测试
  // ============================================================
  describe('系统集成', () => {
    it('Agent 应正确集成 governance 引擎', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.status).toBe('user_rejected');
      expect(result.success).toBe(false);
    });

    it('Agent 应正确集成 LLM provider', async () => {
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
        },
      };

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'BUG: calculation error',
        taskDescription: 'Fix math',
        testCommand: 'node test.js',
      });

      await agent.run();

      const firstMessages = capturedMessages[0];
      expect(firstMessages).toBeDefined();
      const systemMsg = firstMessages.find(m => m.role === 'system');
      expect(systemMsg).toBeDefined();
      expect(systemMsg!.content).toContain('BUG: calculation error');
      expect(systemMsg!.content).toContain('Fix math');
    });

    it('Agent 应正确集成 memory 系统', async () => {
      const responses = [JSON.stringify({ action: 'test' })];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.taskId).toBeDefined();
      expect(result.taskId).toMatch(/^task-/);
    });

    it('Agent 应正确集成 retry limiter', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });

      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 10,
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.status).toBe('max_iterations');
      const retryLimiter = govEngine.getRetryLimiter();
      expect(retryLimiter.getAttemptCount()).toBeGreaterThanOrEqual(2);
    });

    it('Agent 应正确集成 feedback 系统（finish 动作触发测试验证）', async () => {
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Fix complete' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
    });
  });

  // ============================================================
  // 错误处理
  // ============================================================
  describe('错误处理', () => {
    it('LLM 调用失败应返回 error 状态', async () => {
      const llmProvider: LLMProvider = {
        chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
          throw new Error('LLM API error');
        },
      };

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.status).toBe('error');
      expect(result.success).toBe(false);
      expect(result.error).toContain('LLM调用失败');
    });

    it('默认选项应正确设置', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
      });

      const result = await agent.run();
      expect(result.status).toBe('completed');
      expect(result.iterations).toBeLessThanOrEqual(10);
    });

    it('finish 动作但测试失败应返回 finish_action 状态', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Done' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: failingDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();
      expect(result.status).toBe('finish_action');
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // 重新导出验证
  // ============================================================
  describe('重新导出验证', () => {
    it('应重新导出 runMainLoop', () => {
      expect(runMainLoop).toBeDefined();
      expect(typeof runMainLoop).toBe('function');
    });

    it('应重新导出 parseAction', () => {
      expect(parseAction).toBeDefined();
      expect(typeof parseAction).toBe('function');
    });
  });
});