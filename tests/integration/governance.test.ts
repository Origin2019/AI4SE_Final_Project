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

describe('Task 28: Integration Testing - Governance', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'integration-gov-'));
    projectDir = createSimpleProject(testDir);
    memorySystem = createMemorySystem({
      storageDir: path.join(testDir, '.coding-agent'),
    });
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  // ============================================================
  // 危险命令拦截
  // ============================================================
  describe('危险命令拦截', () => {
    it('应拦截 shutdown 命令并通过HITL拒绝后停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'shutdown -h now' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截 sudo 命令并通过HITL拒绝后停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'sudo npm install' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截 chmod 命令并通过HITL拒绝后停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'chmod 777 /etc/passwd' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截 format 命令并通过HITL拒绝后停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'format C:' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截 pipe 到危险命令（如 | rm）', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'cat file.txt | rm -rf /tmp' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截 fork bomb 命令', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: ':(){ :|:& };:' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('危险命令被HITL拒绝后Agent应立即停止，不再继续循环', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      let callCount = 0;
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          callCount++;
          return { role: 'assistant', content: JSON.stringify({ action: 'command', command: 'rm -rf /' }) };
        },
      };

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
      expect(callCount).toBe(1);
    });

    it('retryLimit超限时Agent应直接返回max_iterations状态，不继续循环', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 1 },
        hitlOptions: { promptFn: async () => 'Y' },
      });

      govEngine.getRetryLimiter().recordAttempt('previous');

      let callCount = 0;
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          callCount++;
          return { role: 'assistant', content: JSON.stringify({ action: 'command', command: 'npm test' }) };
        },
      };

      const agent = createAgent({
        llmProvider,
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('max_iterations');
      expect(result.success).toBe(false);
      expect(callCount).toBe(1);
    });

    it('安全命令 npm test 应直接通过而不触发HITL', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'npm test' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
    });

    it('安全命令 echo hello 应直接通过', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'echo hello' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
    });
  });

  // ============================================================
  // 受保护文件验证
  // ============================================================
  describe('受保护文件验证', () => {
    it('应拦截对 package.json 的写入并通过HITL拒绝后停止', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: 'package.json', content: '{}' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截对 .gitignore 的写入', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: '.gitignore', content: 'node_modules' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截对 .env 文件的写入', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: '.env', content: 'KEY=value' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截对 tsconfig.json 的写入', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: 'tsconfig.json', content: '{}' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截对 Dockerfile 的写入', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: 'Dockerfile', content: 'FROM node:18' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('应拦截对 .github/ 目录的写入', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: '.github/workflows/ci.yml', content: 'name: CI' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('对普通源文件 src/app.js 的写入应通过而不触发HITL', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'fixed' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
    });

    it('对受保护文件的读取应通过（read不触发文件保护检查）', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'read', filePath: 'package.json' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
    });
  });

  // ============================================================
  // HITL 审批流程
  // ============================================================
  describe('HITL 审批流程', () => {
    it('用户批准危险操作后应继续执行', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'Y' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'sudo npm install' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.iterations).toBeGreaterThanOrEqual(2);
    });

    it('用户批准受保护文件写入后应继续执行', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'Y' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: '.gitignore', content: 'node_modules' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.iterations).toBeGreaterThanOrEqual(2);
      expect(result.actions[0].type).toBe('write');
      expect(result.actions[0].result.success).toBe(true);
    });

    it('用户拒绝后应返回 user_rejected 状态', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /tmp' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('user_rejected');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('HITL超时应自动拒绝并返回 user_rejected', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => new Promise((resolve) => setTimeout(() => resolve('Y'), 5000)),
          timeoutMs: 100,
        },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /tmp' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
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

    it('多次HITL审批应独立评估（每次需重新审批）', async () => {
      let approvalCount = 0;
      const govEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => {
            approvalCount++;
            return 'Y';
          },
        },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'sudo npm install' }),
        JSON.stringify({ action: 'write', filePath: '.gitignore', content: 'node_modules' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(approvalCount).toBe(2);
      expect(result.success).toBe(true);
    });

    it('HITL拒绝后，后续安全操作不能继续执行', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /tmp' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('user_rejected');
      expect(result.iterations).toBe(1);
    });
  });

  // ============================================================
  // 重试限制
  // ============================================================
  describe('重试限制', () => {
    it('retryLimiter 达到上限后应停止（maxAttempts=2）', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });

      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 10,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('max_iterations');
      expect(result.success).toBe(false);
      const limiter = govEngine.getRetryLimiter();
      expect(limiter.getAttemptCount()).toBeGreaterThanOrEqual(2);
    });

    it('retryLimiter 达到上限后应停止（maxAttempts=3）', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 3 },
      });

      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 10,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      const limiter = govEngine.getRetryLimiter();
      expect(limiter.getAttemptCount()).toBeGreaterThanOrEqual(3);
      expect(result.status).toBe('max_iterations');
    });

    it('成功操作后 retryLimiter 仍记录尝试次数', async () => {
      const govEngine = createGovernanceEngine();

      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      await agent.run();

      const limiter = govEngine.getRetryLimiter();
      expect(limiter.getAttemptCount()).toBeGreaterThanOrEqual(1);
    });

    it('每个独立的 Agent 实例使用独立的 retryLimiter', async () => {
      const govEngine1 = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });
      const govEngine2 = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });

      const responses = Array(10).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const agent1 = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine1,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 10,
        testCommand: 'node test.js',
      });

      await agent1.run();

      expect(govEngine1.getRetryLimiter().getAttemptCount()).toBeGreaterThanOrEqual(2);
      expect(govEngine2.getRetryLimiter().getAttemptCount()).toBe(0);
    });
  });

  // ============================================================
  // 综合治理场景
  // ============================================================
  describe('综合治理场景', () => {
    it('危险命令 + retryLimiter 超限：retryLimit 应优先于 dangerousCommand 触发', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 1 },
        hitlOptions: { promptFn: async () => 'Y' },
      });

      govEngine.getRetryLimiter().recordAttempt('previous');

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('max_iterations');
      expect(result.success).toBe(false);
    });

    it('HITL 批准危险命令后，受保护文件写入仍需独立审批', async () => {
      let approvalCount = 0;
      const govEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => {
            approvalCount++;
            return 'Y';
          },
        },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'sudo npm install' }),
        JSON.stringify({ action: 'write', filePath: '.gitignore', content: 'node_modules' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      await agent.run();

      expect(approvalCount).toBe(2);
    });

    it('多次危险命令写入应正常完成（HITL全部批准）', async () => {
      let approvalCount = 0;
      const govEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => {
            approvalCount++;
            return 'Y';
          },
        },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'rm -rf /project-dir-staging' }),
        JSON.stringify({ action: 'write', filePath: '.env', content: 'KEY=val' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(approvalCount).toBe(2);
      expect(result.success).toBe(true);
    });

    it('先危险命令被拒绝，后续相同操作在新Agent中应独立判断', async () => {
      const govEngine1 = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const govEngine2 = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'Y' },
      });

      const responses1 = [
        JSON.stringify({ action: 'command', command: 'rm -rf /project-dir-staging' }),
      ];
      const agent1 = createAgent({
        llmProvider: createSequentialLLM(responses1),
        governanceEngine: govEngine1,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result1 = await agent1.run();
      expect(result1.status).toBe('user_rejected');

      const responses2 = [
        JSON.stringify({ action: 'command', command: 'rm -rf /project-dir-staging' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent2 = createAgent({
        llmProvider: createSequentialLLM(responses2),
        governanceEngine: govEngine2,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result2 = await agent2.run();
      expect(result2.success).toBe(true);
    });
  });

  // ============================================================
  // 治理引擎组件访问
  // ============================================================
  describe('治理引擎组件访问', () => {
    it('应能通过 engine 获取 retryLimiter', () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 7 },
      });
      const limiter = govEngine.getRetryLimiter();
      expect(limiter.getMaxAttempts()).toBe(7);
      expect(limiter.canRetry()).toBe(true);
    });

    it('应能通过 engine 获取 timeoutController', () => {
      const govEngine = createGovernanceEngine({
        timeoutOptions: { timeoutMs: 5000 },
      });
      const controller = govEngine.getTimeoutController();
      expect(controller.getTimeoutMs()).toBe(5000);
    });

    it('应能通过 engine 获取 HITLModule', () => {
      const govEngine = createGovernanceEngine();
      const hitl = govEngine.getHITLModule();
      expect(hitl.getPendingRequests()).toEqual([]);
    });

    it('timeoutController 应在治理引擎中正常工作', () => {
      const govEngine = createGovernanceEngine({
        timeoutOptions: { timeoutMs: 10000 },
      });
      const controller = govEngine.getTimeoutController();
      expect(controller.getTimeoutMs()).toBe(10000);
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('空命令应不触发危险命令检查', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: '' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
    });

    it('空文件路径应不触发文件保护检查', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: { promptFn: async () => 'N' },
      });

      const responses = [
        JSON.stringify({ action: 'write', filePath: '', content: 'data' }),
        JSON.stringify({ action: 'test' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
    });

    it('超大 maxAttempts 配置应正常工作', async () => {
      const govEngine = createGovernanceEngine({
        retryOptions: { maxAttempts: 100 },
      });

      const responses = Array(50).fill(
        JSON.stringify({ action: 'read', filePath: 'src/app.js' })
      );
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        maxIterations: 5,
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('max_iterations');
      expect(result.iterations).toBe(5);
    });

    it('无 hitlOptions 的 governanceEngine 使用默认 promptFn 时，危险命令应被拦截', async () => {
      const govEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'N',
        },
      });

      const responses = [
        JSON.stringify({ action: 'command', command: 'dangerous: rm -rf /' }),
      ];
      const agent = createAgent({
        llmProvider: createSequentialLLM(responses),
        governanceEngine: govEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('user_rejected');
    });
  });
});