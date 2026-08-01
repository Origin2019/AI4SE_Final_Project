import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  createAgent,
  AgentSystem,
  MainLoopResult,
} from '../../src/agent';
import { LLMProvider, LLMMessage, LLMResponse } from '../../src/llm';
import { createGovernanceEngine, GovernanceEngine } from '../../src/governance';
import { createMemorySystem, MemorySystem } from '../../src/memory';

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

describe('Task 27: Integration Testing - Basic Repair', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'integration-basic-'));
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
  // 端到端修复场景
  // ============================================================
  describe('端到端修复场景', () => {
    it('应完成完整的修复流程：read → write → test → finish（测试通过）', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'finish', reason: 'Done' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'Expected 42 but got 0',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.iterations).toBe(3);
      expect(result.actions.length).toBe(3);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');
    });

    it('应修复失败测试项目：read → write(修复) → test（通过）', async () => {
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
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');

      const appContent = fs.readFileSync(
        path.join(failingDir, 'src', 'app.js'),
        'utf-8'
      );
      expect(appContent).toContain('value: 42');
    });

    it('应处理需要多次尝试的修复：read多次 → write → test', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'read', filePath: 'test.js' }),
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
      expect(result.iterations).toBe(4);
      expect(result.actions.length).toBe(4);
    });

    it('test动作成功后应停止（无需finish动作）', async () => {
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
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
      expect(result.iterations).toBe(1);
      expect(result.actions.length).toBe(1);
    });
  });

  // ============================================================
  // Mock LLM 集成测试
  // ============================================================
  describe('Mock LLM 集成', () => {
    it('应正确调用 Mock LLM 并传递系统提示', async () => {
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
        failingTestOutput: 'FAIL: Expected 42 but got 0',
        taskDescription: 'Fix the calculation bug',
        testCommand: 'node test.js',
      });

      await agent.run();

      expect(capturedMessages.length).toBe(1);
      const systemMsg = capturedMessages[0].find(m => m.role === 'system');
      expect(systemMsg).toBeDefined();
      expect(systemMsg!.content).toContain('FAIL: Expected 42 but got 0');
      expect(systemMsg!.content).toContain('Fix the calculation bug');
      expect(systemMsg!.content).toContain(projectDir);
    });

    it('应支持顺序返回多个不同响应的 Mock LLM', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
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

      expect(result.success).toBe(true);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');
    });

    it('Mock LLM 抛出错误应被正确捕获', async () => {
      const llmProvider: LLMProvider = {
        chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
          throw new Error('Mock LLM connection refused');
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
      expect(result.error).toContain('Mock LLM connection refused');
    });

    it('Mock LLM 返回无效JSON应被解析器处理并继续循环', async () => {
      const responses = [
        'not valid json at all {{',
        'this is also not json',
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.iterations).toBe(3);
      expect(result.actions.length).toBe(1);
      expect(result.success).toBe(true);
    });
  });

  // ============================================================
  // 基本治理测试
  // ============================================================
  describe('基本治理', () => {
    it('危险命令应被治理引擎拦截（HITL拒绝后停止）', async () => {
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

    it('危险命令用户批准后应继续执行', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'Y' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.iterations).toBeGreaterThanOrEqual(2);
    });

    it('受保护文件写入应被治理引擎拦截', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: 'package.json', content: '{}' }),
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

    it('非保护文件写入应直接通过治理检查', async () => {
      const responses = [
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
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

      expect(result.success).toBe(true);
      expect(result.actions.length).toBe(2);
      expect(result.actions[0].type).toBe('write');
    });

    it('正常read命令应通过所有治理检查', async () => {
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
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[0].result.success).toBe(true);
    });

    it('retryLimiter达到上限后应停止', async () => {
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
  });

  // ============================================================
  // 停机条件覆盖
  // ============================================================
  describe('停机条件', () => {
    it('达到最大迭代次数应停止', async () => {
      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 3,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('max_iterations');
      expect(result.success).toBe(false);
      expect(result.iterations).toBe(3);
      expect(result.error).toContain('最大迭代次数');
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

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        timeoutMs: 1,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('timeout');
      expect(result.success).toBe(false);
    });

    it('LLM返回finish动作且测试通过应停止', async () => {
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
      expect(result.iterations).toBe(1);
      expect(result.actions.length).toBe(0);
    });

    it('LLM返回finish但测试未通过应返回finish_action状态', async () => {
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
  // 反馈系统集成
  // ============================================================
  describe('反馈系统集成', () => {
    it('test动作执行后应正确运行测试并返回结果', async () => {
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
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.actions[0].type).toBe('test');
      expect(result.actions[0].result.success).toBe(true);
    });

    it('失败测试应被正确捕获并反馈', async () => {
      const failingDir = createFailingProject(testDir);
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          const callNum = capturedMessages.length;
          if (callNum === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'finish', reason: 'Cannot fix' }) };
        },
      };

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: failingDir,
        failingTestOutput: 'FAIL: expected 42 but got 0',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.iterations).toBeGreaterThanOrEqual(1);
      expect(result.actions.length).toBeGreaterThanOrEqual(1);
      const testAction = result.actions.find(a => a.type === 'test');
      expect(testAction).toBeDefined();
    }, 15000);

    it('finish动作应触发测试验证', async () => {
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
  // 记忆系统集成
  // ============================================================
  describe('记忆系统集成', () => {
    it('应生成唯一的 taskId', async () => {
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

    it('所有动作应关联到同一个 taskId', async () => {
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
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

      for (const action of result.actions) {
        expect(action.taskId).toBe(result.taskId);
      }
    });

    it('每个动作应有完整的元数据', async () => {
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
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      for (const action of result.actions) {
        expect(action.id).toBeDefined();
        expect(action.id).toMatch(/^action-/);
        expect(action.taskId).toBeDefined();
        expect(action.type).toBeDefined();
        expect(action.payload).toBeDefined();
        expect(action.result).toBeDefined();
        expect(action.timestamp).toBeInstanceOf(Date);
      }
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('空失败测试输出应正常处理', async () => {
      const responses = [JSON.stringify({ action: 'test' })];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: '',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('completed');
    });

    it('只有空白的失败测试输出应正常处理', async () => {
      const responses = [JSON.stringify({ action: 'test' })];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: '   \n\t  ',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('completed');
    });

    it('默认maxIterations（10）应正常工作', async () => {
      const responses = Array(15).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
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

      expect(result.iterations).toBeLessThanOrEqual(10);
    });

    it('多次并发修复不应相互干扰', async () => {
      const responses1 = [JSON.stringify({ action: 'test' })];
      const responses2 = [JSON.stringify({ action: 'test' })];

      const llmProvider1 = createSequentialLLM(responses1);
      const llmProvider2 = createSequentialLLM(responses2);

      const agent1 = createAgent({
        llmProvider: llmProvider1,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'failure 1',
        testCommand: 'node test.js',
      });

      const agent2 = createAgent({
        llmProvider: llmProvider2,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'failure 2',
        testCommand: 'node test.js',
      });

      const [result1, result2] = await Promise.all([
        agent1.run(),
        agent2.run(),
      ]);

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result1.taskId).not.toBe(result2.taskId);
    });
  });
});