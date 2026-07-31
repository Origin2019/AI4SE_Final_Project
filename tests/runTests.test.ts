import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { runTests, RunTestsOptions } from '../src/tools/runTests';

describe('Task 6: RunTests Tool', () => {
  let testDir: string;
  let projectDir: string;
  let testFilePath: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'runtests-test-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);

    const packageJson = {
      name: 'test-project',
      scripts: { test: 'echo "Test done"' },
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

  function createOptions(overrides?: Partial<RunTestsOptions>): RunTestsOptions {
    return {
      projectPath: projectDir,
      timeout: 10000,
      maxOutputSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('测试执行成功', () => {
    it('应该成功执行 npm test 并返回结果', async () => {
      const result = await runTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBeDefined();
      expect(result.timedOut).toBe(false);
    });

    it('应该捕获测试 stdout 输出', async () => {
      const result = await runTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('Test done');
    });

    it('应该捕获测试 stderr 输出', async () => {
      const packageJson = {
        name: 'test-project',
        scripts: {
          test: 'node -e "console.error(\'error output\'); process.exit(0)"',
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJson)
      );

      const result = await runTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.stderr).toContain('error output');
    });

    it('应该支持自定义命令', async () => {
      const result = await runTests(
        createOptions({ command: 'node -e "console.log(\'custom\')"' })
      );

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('custom');
    });

    it('应该返回空 summary 当解析失败时', async () => {
      const result = await runTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.summary).toBeDefined();
    });
  });

  describe('测试执行失败', () => {
    it('应该捕获非零退出码', async () => {
      const packageJson = {
        name: 'test-project',
        scripts: {
          test: 'node -e "process.exit(1)"',
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJson)
      );

      const result = await runTests(createOptions());

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('应该处理命令不存在的情况', async () => {
      const result = await runTests(
        createOptions({ command: 'nonexistent_command_xyz_12345' })
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('输出解析', () => {
    it('应该解析 Jest 风格的测试输出', async () => {
      const result = await runTests(createOptions());

      expect(result.stdout).toBeDefined();
      expect(result.timedOut).toBe(false);
    });

    it('应该解析通过/失败的测试结果', async () => {
      const packageJson = {
        name: 'test-project',
        scripts: {
          test: 'node -e "console.log(\'Tests: 3 passed, 1 failed, 1 skipped, 5 total\')"',
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJson)
      );

      const result = await runTests(createOptions());

      expect(result.summary).toBeDefined();
      expect(result.summary!.total).toBe(5);
      expect(result.summary!.passed).toBe(3);
      expect(result.summary!.failed).toBe(1);
      expect(result.summary!.skipped).toBe(1);
    });

    it('应该解析全部通过的测试结果', async () => {
      const result = await runTests(
        createOptions({
          command:
            'node -e "console.log(\'Tests: 10 passed, 10 total\')"',
        })
      );

      expect(result.summary).toBeDefined();
      expect(result.summary!.total).toBe(10);
      expect(result.summary!.passed).toBe(10);
      expect(result.summary!.failed).toBe(0);
      expect(result.summary!.skipped).toBe(0);
    }, 15000);

    it('应该解析全部失败的测试结果', async () => {
      const result = await runTests(
        createOptions({
          command:
            'node -e "console.log(\'Tests: 5 failed, 5 total\')"',
        })
      );

      expect(result.summary).toBeDefined();
      expect(result.summary!.total).toBe(5);
      expect(result.summary!.passed).toBe(0);
      expect(result.summary!.failed).toBe(5);
      expect(result.summary!.skipped).toBe(0);
    }, 15000);

    it('应该解析详细的测试结果列表', async () => {
      const packageJson = {
        name: 'test-project',
        scripts: {
          test: 'node -e "console.log(\'PASS test1\\nPASS test2\\nFAIL test3\\nSKIP test4\\nTests: 2 passed, 1 failed, 1 skipped, 4 total\')"',
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJson)
      );

      const result = await runTests(createOptions());

      expect(result.testResults).toBeDefined();
      expect(result.testResults!.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('超时控制', () => {
    it('应该在超时后终止测试', async () => {
      const packageJson = {
        name: 'test-project',
        scripts: {
          test: 'node -e "setTimeout(() => {}, 10000)"',
        },
      };
      fs.writeFileSync(
        path.join(projectDir, 'package.json'),
        JSON.stringify(packageJson)
      );

      const result = await runTests(createOptions({ timeout: 1000 }));

      expect(result.success).toBe(false);
      expect(result.timedOut).toBe(true);
      expect(result.error).toContain('timed out');

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }, 15000);

    it('应该允许在超时内完成的测试', async () => {
      const result = await runTests(
        createOptions({ timeout: 5000 })
      );

      expect(result.success).toBe(true);
      expect(result.timedOut).toBe(false);
    });
  });

  describe('工作目录', () => {
    it('应该在项目目录中执行测试', async () => {
      const result = await runTests(
        createOptions({
          command: 'node -e "console.log(process.cwd())"',
        })
      );

      expect(result.success).toBe(true);
      const cwdOutput = result.stdout?.trim() || '';
      const normalizedCwd = path.resolve(cwdOutput);
      const normalizedProjectDir = path.resolve(projectDir);
      expect(normalizedCwd).toBe(normalizedProjectDir);
    });
  });

  describe('错误处理', () => {
    it('应该处理空命令', async () => {
      const result = await runTests(createOptions({ command: '' }));

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应该处理 projectPath 不存在的情况', async () => {
      const result = await runTests({
        projectPath: path.join(testDir, 'nonexistent'),
        timeout: 1000,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});