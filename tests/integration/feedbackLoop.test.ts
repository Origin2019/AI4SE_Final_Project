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

function createProjectWithBuildFailure(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });

  fs.writeFileSync(
    path.join(projectDir, 'package.json'),
    JSON.stringify({
      name: 'test-project',
      scripts: {
        build: 'node build.js',
        test: 'node test.js',
      },
    })
  );

  fs.writeFileSync(
    path.join(projectDir, 'build.js'),
    'console.error("Build failed: syntax error"); process.exit(1);'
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

function createProjectWithMultiFileBug(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });

  fs.writeFileSync(
    path.join(projectDir, 'package.json'),
    JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } })
  );

  fs.writeFileSync(
    path.join(projectDir, 'test.js'),
    'const calc = require("./src/calc"); const result = calc.add(2, 3); if (result !== 5) { console.error("FAIL: 2+3 should be 5 but got " + result); process.exit(1); } console.log("All tests passed"); process.exit(0);'
  );

  fs.writeFileSync(
    path.join(projectDir, 'src', 'calc.js'),
    'module.exports = { add: function(a, b) { return a - b; } };'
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

describe('Task 29: Integration Testing - Feedback Loop', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'integration-fb-'));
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
  // 反馈收集
  // ============================================================
  describe('反馈收集', () => {
    it('test操作失败时，失败输出应被回传给LLM', async () => {
      const failingDir = createFailingProject(testDir);
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          const callNum = capturedMessages.length;
          if (callNum === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'finish', reason: 'Stop' }) };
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

      expect(result.actions.length).toBeGreaterThanOrEqual(1);
      const testAction = result.actions.find(a => a.type === 'test');
      expect(testAction).toBeDefined();
      expect(testAction!.result.success).toBe(false);

      const lastCallMessages = capturedMessages[capturedMessages.length - 1];
      const toolResultMsg = lastCallMessages.find(
        m => m.role === 'user' && m.content.includes('Tool result (test)')
      );
      expect(toolResultMsg).toBeDefined();
      expect(toolResultMsg!.content).toContain('FAIL');
    });

    it('test操作成功时应包含通过的测试输出', async () => {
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
        failingTestOutput: 'test failure',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.actions[0].result.stdout).toContain('All tests passed');
    });

    it('finish动作应触发runFeedbackLoop验证测试', async () => {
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

    it('finish动作测试未通过时应返回非成功状态', async () => {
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
        failingTestOutput: 'FAIL: expected 42 but got 0',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('finish_action');
      expect(result.success).toBe(false);
      expect(result.error).toContain('测试未通过');
    });

    it('多次test操作应提供增量反馈（每次结果不同）', async () => {
      const failingDir = createFailingProject(testDir);
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          const callNum = capturedMessages.length;
          if (callNum === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
          }
          if (callNum === 2) {
            return { role: 'assistant', content: JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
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

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.actions.length).toBe(3);

      const userMessages = capturedMessages
        .flat()
        .filter(m => m.role === 'user' && m.content.includes('Tool result'));
      expect(userMessages.length).toBeGreaterThanOrEqual(2);
    });

    it('test操作失败时，错误输出应包含exitCode信息', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'finish', reason: 'Stop' }),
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

      const testAction = result.actions.find(a => a.type === 'test');
      expect(testAction).toBeDefined();
      expect(testAction!.result.success).toBe(false);
      expect(testAction!.result.exitCode).toBe(1);
    });
  });

  // ============================================================
  // 自修正场景
  // ============================================================
  describe('自修正场景', () => {
    it('自修正流程：read → write(错误修复) → test(失败) → write(正确修复) → test(成功)', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 1 };' }),
        JSON.stringify({ action: 'test' }),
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
      expect(result.iterations).toBe(5);
      expect(result.actions.length).toBe(5);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('write');
      expect(result.actions[2].type).toBe('test');
      expect(result.actions[3].type).toBe('write');
      expect(result.actions[4].type).toBe('test');

      const appContent = fs.readFileSync(
        path.join(failingDir, 'src', 'app.js'),
        'utf-8'
      );
      expect(appContent).toContain('value: 42');
    });

    it('自修正流程：test(失败) → read → write → test(成功)', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'test' }),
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
      expect(result.iterations).toBe(4);
      expect(result.actions[0].type).toBe('test');
      expect(result.actions[0].result.success).toBe(false);
      expect(result.actions[3].type).toBe('test');
      expect(result.actions[3].result.success).toBe(true);
    });

    it('自修正场景：多次test失败后最终成功', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 1 };' }),
        JSON.stringify({ action: 'test' }),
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
      expect(result.iterations).toBe(5);

      const testActions = result.actions.filter(a => a.type === 'test');
      expect(testActions.length).toBe(3);
      expect(testActions[0].result.success).toBe(false);
      expect(testActions[1].result.success).toBe(false);
      expect(testActions[2].result.success).toBe(true);
    });

    it('自修正场景：跨文件修复（read多个文件 → write → test成功）', async () => {
      const multiFileDir = createProjectWithMultiFileBug(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'test.js' }),
        JSON.stringify({ action: 'read', filePath: 'src/calc.js' }),
        JSON.stringify({ action: 'write', filePath: 'src/calc.js', content: 'module.exports = { add: function(a, b) { return a + b; } };' }),
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: multiFileDir,
        failingTestOutput: 'FAIL: 2+3 should be 5',
        testCommand: 'node test.js',
      });

      const result = await agent.run();

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
      expect(result.iterations).toBe(4);
      expect(result.actions.length).toBe(4);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[1].type).toBe('read');
      expect(result.actions[2].type).toBe('write');
      expect(result.actions[3].type).toBe('test');
    });

    it('自修正：LLM收到test失败反馈后应能调整策略继续尝试', async () => {
      const failingDir = createFailingProject(testDir);
      let callCount = 0;
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          callCount++;
          if (callCount === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
          }
          if (callCount === 2) {
            return { role: 'assistant', content: JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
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

      expect(result.success).toBe(true);
      expect(callCount).toBe(3);
    });
  });

  // ============================================================
  // 错误恢复
  // ============================================================
  describe('错误恢复', () => {
    it('构建失败应在反馈中正确体现', async () => {
      const buildFailDir = createProjectWithBuildFailure(testDir);
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Fix complete' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: buildFailDir,
        failingTestOutput: 'test failure',
        testCommand: 'node build.js',
      });

      const result = await agent.run();

      expect(result.status).toBe('finish_action');
      expect(result.success).toBe(false);
      expect(result.error).toContain('测试未通过');
    });

    it('测试命令不存在应被正确处理', async () => {
      const responses = [
        JSON.stringify({ action: 'test', command: 'nonexistent-command-xyz' }),
        JSON.stringify({ action: 'finish', reason: 'Cannot fix' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'nonexistent-command-xyz',
      });

      const result = await agent.run();

      expect(result.actions.length).toBe(1);
      const testAction = result.actions[0];
      expect(testAction.type).toBe('test');
      expect(testAction.result.success).toBe(false);
    });

    it('LLM返回无效动作后应继续循环并给定正确的反馈', async () => {
      const capturedMessages: LLMMessage[][] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          capturedMessages.push([...messages]);
          const callNum = capturedMessages.length;
          if (callNum === 1) {
            return { role: 'assistant', content: 'invalid json !!!' };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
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

      expect(result.success).toBe(true);
      expect(capturedMessages.length).toBe(2);

      const userFeedback = capturedMessages[1].find(
        m => m.role === 'user' && m.content.includes('Error parsing action')
      );
      expect(userFeedback).toBeDefined();
    });

    it('读取不存在的文件后LLM应能继续尝试其他操作', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'read', filePath: 'nonexistent.js' }),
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
      expect(result.iterations).toBe(4);
      expect(result.actions[0].type).toBe('read');
      expect(result.actions[0].result.success).toBe(false);
      expect(result.actions[3].result.success).toBe(true);
    });

    it('写入操作失败后LLM应能继续尝试', async () => {
      const responses = [
        JSON.stringify({ action: 'write', filePath: '', content: 'data' }),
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
      expect(result.actions[0].result).toEqual({});
    });
  });

  // ============================================================
  // 反馈内容验证
  // ============================================================
  describe('反馈内容验证', () => {
    it('test操作的反馈应包含stdout和stderr', async () => {
      const failingDir = createFailingProject(testDir);
      const responses = [
        JSON.stringify({ action: 'test' }),
        JSON.stringify({ action: 'finish', reason: 'Stop' }),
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

      const testAction = result.actions.find(a => a.type === 'test');
      expect(testAction).toBeDefined();
      expect(testAction!.result.stdout).toBeDefined();
      expect(testAction!.result.stderr).toBeDefined();
      expect(testAction!.result.stderr).toContain('FAIL');
    });

    it('test操作的反馈应包含exitCode', async () => {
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

      expect(result.actions[0].result.exitCode).toBe(0);
      expect(result.actions[0].result.success).toBe(true);
    });

    it('test反馈应通过消息传递给LLM（消息数量递增）', async () => {
      const failingDir = createFailingProject(testDir);
      const messageCounts: number[] = [];
      const llmProvider: LLMProvider = {
        chat: async (messages: LLMMessage[]): Promise<LLMResponse> => {
          messageCounts.push(messages.length);
          const callNum = messageCounts.length;
          if (callNum === 1) {
            return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
          }
          if (callNum === 2) {
            return { role: 'assistant', content: JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }) };
          }
          return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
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

      await agent.run();

      expect(messageCounts.length).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < messageCounts.length; i++) {
        expect(messageCounts[i]).toBeGreaterThan(messageCounts[i - 1]);
      }
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('空test输出应被正确处理', async () => {
      const emptyDir = path.join(testDir, 'empty');
      fs.mkdirSync(emptyDir, { recursive: true });
      fs.writeFileSync(
        path.join(emptyDir, 'package.json'),
        JSON.stringify({ name: 'empty', scripts: { test: 'node -e "process.exit(0)"' } })
      );

      const responses = [
        JSON.stringify({ action: 'test' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: emptyDir,
        failingTestOutput: '',
        testCommand: 'node -e "process.exit(0)"',
      });

      const result = await agent.run();

      expect(result.status).toBe('completed');
      expect(result.success).toBe(true);
    });

    it('使用默认test命令时应正常工作', async () => {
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

      expect(result.success).toBe(true);
      expect(result.status).toBe('completed');
    });

    it('finish动作后测试执行异常应被捕获', async () => {
      const responses = [
        JSON.stringify({ action: 'finish', reason: 'Done' }),
      ];
      const llmProvider = createSequentialLLM(responses);

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: projectDir,
        failingTestOutput: 'test failure',
        testCommand: 'nonexistent_command_xyz',
      });

      const result = await agent.run();

      expect(result.status).toBe('finish_action');
      expect(result.success).toBe(false);
      expect(result.error).toContain('测试未通过');
    });
  });
});