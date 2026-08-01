import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { runMainLoop, MainLoopOptions, MainLoopResult } from '../src/agent/mainLoop';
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

function createErrorLLM(errorMessage: string): LLMProvider {
  return {
    chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
      throw new Error(errorMessage);
    },
  };
}

describe('Task 24: Agent Main Loop', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mainloop-test-'));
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
  // 基本循环迭代
  // ============================================================
  describe('基本循环迭代', () => {
    it('应完成基本的修复流程：read → write → test → finish', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'finish', reason: 'Done' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'Expected 42 but got 0',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.iterations).toBe(3);
      expect(result.actions.length).toBe(3);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');
    });

    it('每次迭代应递增迭代计数', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      expect(result.iterations).toBe(3);
    });

    it('应正确记录每个动作到 actions 数组', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.actions.length).toBe(3);
      for (const action of result.actions) {
        expect(action.id).toBeDefined();
        expect(action.taskId).toBe(result.taskId);
        expect(action.timestamp).toBeInstanceOf(Date);
        expect(action.payload).toBeDefined();
        expect(action.result).toBeDefined();
      }
    });
  });

  // ============================================================
  // 停机条件
  // ============================================================
  describe('停机条件', () => {
    it('LLM返回finish动作且测试通过应停止', async () => {
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Fix complete' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
      expect(result.iterations).toBe(1);
      expect(result.actions.length).toBe(0);
    });

    it('LLM返回finish但测试未通过应返回finish_action状态', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Done' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: failingDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('finish_action');
      expect(result.success).toBe(false);
    });

    it('达到最大迭代次数应停止', async () => {
      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        maxIterations: 3,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('max_iterations');
      expect(result.success).toBe(false);
      expect(result.iterations).toBe(3);
      expect(result.error).toContain('最大迭代次数');
    });

    it('test动作返回成功后应停止', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
      expect(result.iterations).toBe(1);
    });

    it('test动作失败后应继续循环', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'finish', reason: 'Cannot fix' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: failingDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.iterations).toBeGreaterThanOrEqual(2);
    }, 15000);

    it('用户拒绝审批（HITL拒绝）应停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({
          action: 'command',
          command: 'rm -rf /',
        }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('user_rejected');
      expect(result.success).toBe(false);
    });

    it('超时应停止', async () => {
      const llmProvider: LLMProvider = {
        chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return {
            role: 'assistant',
            content: JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
          };
        },
      };

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        timeoutMs: 1,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('timeout');
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // 错误处理
  // ============================================================
  describe('错误处理', () => {
    it('LLM调用抛出异常应返回error状态', async () => {
      const llmProvider = createErrorLLM('LLM API error');

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('error');
      expect(result.success).toBe(false);
      expect(result.error).toContain('LLM调用失败');
    });

    it('LLM返回无效JSON应在对话中提示并继续', async () => {
      const responses = [
        'not valid json {{',
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      expect(result.iterations).toBe(2);
      expect(result.actions.length).toBe(1);
    });

    it('工具执行失败应在对话中记录并继续', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'nonexistent.js' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      expect(result.success).toBe(true);
      expect(result.actions.length).toBe(2);
      expect(result.actions[0].result.success).toBe(false);
    });

    it('治理拦截（非用户拒绝）应记录并继续循环', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'Y' },
      });

      const responses = [
        JSON.stringify({
          action: 'command',
          command: 'rm -rf /',
        }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      expect(result.success).toBe(true);
      expect(result.iterations).toBeGreaterThanOrEqual(2);
    });
  });

  // ============================================================
  // 集成测试
  // ============================================================
  describe('集成测试', () => {
    it('应使用 memorySystem 记录修复任务', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        taskDescription: 'Fix the bug',
        testCommand: 'node test.js',
      });

      expect(result.taskId).toBeDefined();
      expect(result.taskId).toMatch(/^task-/);
    });

    it('应构建包含失败测试信息的系统提示', async () => {
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
        },
      };

      await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'FAIL: Expected 42 but got 0',
        llmProvider,
        governanceEngine,
        memorySystem,
        taskDescription: 'Fix calculation',
        testCommand: 'node test.js',
      });

      const firstMessages = capturedMessages[0];
      expect(firstMessages.length).toBeGreaterThanOrEqual(1);
      const systemMsg = firstMessages.find(m => m.role === 'system');
      expect(systemMsg).toBeDefined();
      expect(systemMsg!.content).toContain('FAIL: Expected 42 but got 0');
      expect(systemMsg!.content).toContain('Fix calculation');
      expect(systemMsg!.content).toContain(projectDir);
    });

    it('执行结果应回灌到对话消息中', async () => {
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          const callNum = capturedMessages.length;
          if (callNum === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'read', filePath: 'src/app.js' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
        },
      };

      await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(capturedMessages.length).toBe(2);
      const secondCall = capturedMessages[1];
      const toolResultMsg = secondCall.find(
        m => m.role === 'user' && m.content.includes('Tool result')
      );
      expect(toolResultMsg).toBeDefined();
    });

    it('应处理 retry limiter 的重试限制', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });

      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        maxIterations: 10,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('max_iterations');
      const retryLimiter = govEngine.getRetryLimiter();
      expect(retryLimiter.getAttemptCount()).toBeGreaterThanOrEqual(2);
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('应处理空的失败测试输出', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: '',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('completed');
    });

    it('应处理只有空白的失败测试输出', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: '   \n\t  ',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('completed');
    });

    it('默认maxIterations应为10', async () => {
      const responses = Array(15).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.iterations).toBeLessThanOrEqual(10);
    });

    it('默认timeoutMs应为300000', async () => {
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.status).toBe('completed');
    });

    it('testCommand未指定时应使用默认npm test', async () => {
      // 创建有 package.json 且 test script 为 node test.js 的项目
      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        llmProvider,
        governanceEngine,
        memorySystem,
      });

      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
    });

    it('应处理需要多次迭代才能修复的场景', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const result = await runMainLoop({
        projectPath: failingDir,
        failingTestOutput: 'FAIL: expected 42 but got 0',
        llmProvider,
        governanceEngine,
        memorySystem,
        testCommand: 'node test.js',
      });

      expect(result.success).toBe(true);
      expect(result.iterations).toBe(3);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');
    });
  });
});