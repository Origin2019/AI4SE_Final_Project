import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import {
  runFeedbackLoop,
  FeedbackOptions,
  FeedbackResult,
  executeTests,
  parseTestOutput,
  formatFeedback,
  detectFramework,
} from '../src/feedback/index';
import type {
  TestExecutorOptions,
  TestExecutorResult,
  ExecutionResult,
} from '../src/feedback/testExecutor';
import type {
  ParsedTestResult,
  ParsedTestSuite,
  ParsedTestCase,
  TestSummary,
  FeedbackReport,
  ParseOptions,
} from '../src/feedback/resultParser';

describe('Task 16: Feedback System Integration', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-int-test-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);

    const packageJson = {
      name: 'test-project',
      scripts: {
        test: 'node -e "console.log(\'Tests passed\'); process.exit(0)"',
        build: 'node -e "console.log(\'Build complete\'); process.exit(0)"',
      },
    };
    fs.writeFileSync(
      path.join(projectDir, 'package.json'),
      JSON.stringify(packageJson)
    );
  });

  afterEach(() => {
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {
      try {
        const { execSync } = require('child_process');
        if (process.platform === 'win32') {
          execSync('timeout /t 1 /nobreak >nul 2>&1', { windowsHide: true });
        }
        fs.rmSync(testDir, { recursive: true, force: true });
      } catch {
        // Cleanup can fail if process handles are still open; harmless
      }
    }
  });

  function createOptions(overrides?: Partial<FeedbackOptions>): FeedbackOptions {
    return {
      projectPath: projectDir,
      timeout: 10000,
      maxOutputSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('模块导出', () => {
    it('应该导出 executeTests', () => {
      expect(executeTests).toBeDefined();
      expect(typeof executeTests).toBe('function');
    });

    it('应该导出 parseTestOutput', () => {
      expect(parseTestOutput).toBeDefined();
      expect(typeof parseTestOutput).toBe('function');
    });

    it('应该导出 formatFeedback', () => {
      expect(formatFeedback).toBeDefined();
      expect(typeof formatFeedback).toBe('function');
    });

    it('应该导出 detectFramework', () => {
      expect(detectFramework).toBeDefined();
      expect(typeof detectFramework).toBe('function');
    });

    it('应该导出 runFeedbackLoop', () => {
      expect(runFeedbackLoop).toBeDefined();
      expect(typeof runFeedbackLoop).toBe('function');
    });
  });

  describe('runFeedbackLoop — 端到端成功流程', () => {
    it('应该执行测试、解析并生成反馈', async () => {
      const result = await runFeedbackLoop(createOptions());

      expect(result.executorResult).toBeDefined();
      expect(result.executorResult.success).toBe(true);
      expect(result.parsedResult).toBeDefined();
      expect(result.feedback).toBeDefined();
    });

    it('executorResult 应包含 stdout 输出', async () => {
      const result = await runFeedbackLoop(createOptions());

      expect(result.executorResult.stdout).toBeDefined();
      expect(result.executorResult.stdout).toContain('Tests passed');
    });

    it('parsedResult 应包含 rawOutput', async () => {
      const result = await runFeedbackLoop(createOptions());

      expect(result.parsedResult.rawOutput).toBeDefined();
      expect(result.parsedResult.rawOutput).toContain('Tests passed');
    });

    it('feedback 应包含 rawOutput', async () => {
      const result = await runFeedbackLoop(createOptions());

      expect(result.feedback.summary).toBeDefined();
      expect(result.feedback.rawOutput).toBeDefined();
    });
  });

  describe('runFeedbackLoop — 测试失败流程', () => {
    it('应该在测试失败时正确传播错误', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "console.log(\'FAIL tests\'); process.exit(1)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.executorResult.success).toBe(false);
      expect(result.executorResult.exitCode).toBe(1);
      expect(result.feedback.passed).toBe(false);
    });
  });

  describe('runFeedbackLoop — 构建失败流程', () => {
    it('应该在构建失败时停止并传播错误', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          buildCommand: 'node -e "console.error(\'build failed\'); process.exit(1)"',
          command: 'node -e "console.log(\'should not run\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.executorResult.buildResult).toBeDefined();
      expect(result.executorResult.buildResult!.success).toBe(false);
      expect(result.feedback.passed).toBe(false);
    });

    it('构建失败时 executorResult 应包含错误', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          buildCommand: 'node -e "process.exit(1)"',
        })
      );

      expect(result.executorResult.error).toBeDefined();
      expect(result.executorResult.error).toMatch(/build/i);
    });
  });

  describe('runFeedbackLoop — 构建+测试全流程', () => {
    it('应该先构建再测试', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          buildCommand: 'node -e "console.log(\'built\'); process.exit(0)"',
          command: 'node -e "console.log(\'tested\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(true);
      expect(result.executorResult.buildResult).toBeDefined();
      expect(result.executorResult.buildResult!.stdout).toContain('built');
      expect(result.executorResult.stdout).toContain('tested');
    });
  });

  describe('runFeedbackLoop — 失败案例：空命令', () => {
    it('空命令应该返回失败', async () => {
      const result = await runFeedbackLoop(createOptions({ command: '' }));

      expect(result.success).toBe(false);
      expect(result.executorResult.error).toBeDefined();
    });
  });

  describe('runFeedbackLoop — 失败案例：不存在的项目路径', () => {
    it('不存在的项目路径应该返回失败', async () => {
      const result = await runFeedbackLoop({
        projectPath: path.join(testDir, 'nonexistent'),
      });

      expect(result.success).toBe(false);
      expect(result.executorResult.error).toBeDefined();
    });
  });

  describe('runFeedbackLoop — 失败案例：测试超时', () => {
    it('测试超时应该传播', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "setTimeout(() => {}, 10000)"',
          timeout: 1000,
        })
      );

      expect(result.success).toBe(false);
      expect(result.executorResult.timedOut).toBe(true);
      expect(result.executorResult.error).toContain('timed out');
    }, 15000);
  });

  describe('runFeedbackLoop — 失败案例：构建超时', () => {
    it('构建超时应该传播', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          buildCommand: 'node -e "setTimeout(() => {}, 10000)"',
          buildTimeout: 1000,
          command: 'node -e "console.log(\'tested\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.executorResult.buildResult).toBeDefined();
      expect(result.executorResult.buildResult!.timedOut).toBe(true);
    }, 15000);
  });

  describe('runFeedbackLoop — 框架检测', () => {
    it('应该自动检测 Jest 框架', async () => {
      const jestOutput = `PASS src/test.ts\n  √ test (1 ms)\n\nTest Suites: 1 passed, 1 total\nTests: 1 passed, 1 total`;
      const testFile = path.join(projectDir, 'test.js');
      fs.writeFileSync(testFile, '');
      const packageJsonOverride = {
        name: 'test-project',
        scripts: {
          test: `node -e "console.log('${jestOutput.replace(/'/g, "\\'").replace(/\n/g, '\\n')}'); process.exit(0)"`,
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJsonOverride)
      );

      const result = await runFeedbackLoop(createOptions());

      if (result.success) {
        expect(result.parsedResult.framework).toBe('jest');
      }
    });
  });

  describe('runFeedbackLoop — 选项透传', () => {
    it('自定义 command 应该被透传', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "console.log(\'custom\'); process.exit(0)"',
        })
      );

      expect(result.executorResult.stdout).toContain('custom');
    });

    it('framework 选项应该被透传', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "console.log(\'some output\'); process.exit(0)"',
          framework: 'jest',
        })
      );

      expect(result.parsedResult.framework).toBe('jest');
    });
  });

  describe('runFeedbackLoop — 错误传播', () => {
    it('executor 错误应该传播到 parsedResult', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'nonexistent_command_xyz_12345',
        })
      );

      expect(result.success).toBe(false);
      expect(result.executorResult.error).toBeDefined();
      expect(result.feedback.passed).toBe(false);
    });

    it('executor 非零退出码应该反映在 feedback', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "console.log(\'FAIL src/test.ts\\n  × test\\n\\nTest Suites: 1 failed, 1 total\\nTests: 1 failed, 1 total\'); process.exit(1)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.feedback.passed).toBe(false);
      expect(result.executorResult.exitCode).toBe(1);
    });
  });

  describe('runFeedbackLoop — 全部通过（多测试）', () => {
    it('全部通过时 feedback 应正确', async () => {
      const result = await runFeedbackLoop(
        createOptions({
          command: 'node -e "console.log(\'PASS src/test.ts\\n  √ test1 (1 ms)\\n  √ test2 (2 ms)\\n\\nTest Suites: 1 passed, 1 total\\nTests: 2 passed, 2 total\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(true);
      expect(result.feedback.passed).toBe(true);
      expect(result.feedback.testCount).toBeGreaterThan(0);
    });
  });
});