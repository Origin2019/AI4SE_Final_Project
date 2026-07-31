import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { executeTests, TestExecutorOptions } from '../src/feedback/testExecutor';

describe('Task 14: Test Executor', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'testexecutor-test-'));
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

  function createOptions(overrides?: Partial<TestExecutorOptions>): TestExecutorOptions {
    return {
      projectPath: projectDir,
      timeout: 10000,
      maxOutputSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('测试命令执行', () => {
    it('应该成功执行测试命令并返回结果', async () => {
      const result = await executeTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBeDefined();
      expect(result.timedOut).toBe(false);
    });

    it('应该捕获测试 stdout 输出', async () => {
      const result = await executeTests(
        createOptions({ command: 'node -e "console.log(\'hello world\')"' })
      );

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('hello world');
    });

    it('应该捕获测试 stderr 输出', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "console.error(\'error output\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(true);
      expect(result.stderr).toContain('error output');
    });

    it('应该支持自定义命令', async () => {
      const result = await executeTests(
        createOptions({ command: 'node -e "console.log(\'custom run\')"' })
      );

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('custom run');
    });

    it('应该在项目目录中执行测试', async () => {
      const result = await executeTests(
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

  describe('输出捕获', () => {
    it('应该正确捕获 stdout', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "console.log(\'line1\\nline2\\nline3\')"',
        })
      );

      expect(result.stdout).toBeDefined();
      expect(result.stdout).toContain('line1');
      expect(result.stdout).toContain('line2');
      expect(result.stdout).toContain('line3');
    });

    it('应该正确捕获 stderr', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "console.error(\'err1\\nerr2\'); process.exit(0)"',
        })
      );

      expect(result.stderr).toBeDefined();
      expect(result.stderr).toContain('err1');
      expect(result.stderr).toContain('err2');
    });

    it('应该同时捕获 stdout 和 stderr', async () => {
      const result = await executeTests(
        createOptions({
          command:
            'node -e "console.log(\'out\'); console.error(\'err\'); process.exit(0)"',
        })
      );

      expect(result.stdout).toContain('out');
      expect(result.stderr).toContain('err');
    });
  });

  describe('错误处理', () => {
    it('应该处理空命令', async () => {
      const result = await executeTests(createOptions({ command: '' }));

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应该处理命令不存在的情况', async () => {
      const result = await executeTests(
        createOptions({ command: 'nonexistent_command_xyz_12345' })
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应该处理非零退出码', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "console.log(\'failure\'); process.exit(1)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(result.error).toBeDefined();
    });

    it('应该处理 projectPath 不存在的情况', async () => {
      const result = await executeTests({
        projectPath: path.join(testDir, 'nonexistent'),
        timeout: 1000,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('超时控制', () => {
    it('应该在超时后终止测试', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "setTimeout(() => {}, 10000)"',
          timeout: 1000,
        })
      );

      expect(result.success).toBe(false);
      expect(result.timedOut).toBe(true);
      expect(result.error).toContain('timed out');

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }, 15000);

    it('应该允许在超时内完成的测试', async () => {
      const result = await executeTests(
        createOptions({
          command: 'node -e "console.log(\'fast\'); process.exit(0)"',
          timeout: 5000,
        })
      );

      expect(result.success).toBe(true);
      expect(result.timedOut).toBe(false);
    });
  });

  describe('默认命令', () => {
    it('应该在未指定命令时使用默认 npm test 命令', async () => {
      const result = await executeTests(createOptions());

      expect(result.success).toBe(true);
      expect(result.stdout).toBeDefined();
      expect(result.timedOut).toBe(false);
    });
  });

  describe('构建检查', () => {
    it('应该在测试前执行构建命令', async () => {
      const result = await executeTests(
        createOptions({
          buildCommand: 'node -e "console.log(\'built\'); process.exit(0)"',
          command: 'node -e "console.log(\'tested\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(true);
      expect(result.buildResult).toBeDefined();
      expect(result.buildResult!.success).toBe(true);
      expect(result.buildResult!.stdout).toContain('built');
      expect(result.stdout).toContain('tested');
    });

    it('应该在构建失败时报告错误', async () => {
      const result = await executeTests(
        createOptions({
          buildCommand: 'node -e "console.error(\'build failed\'); process.exit(1)"',
          command: 'node -e "console.log(\'should not run\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.buildResult).toBeDefined();
      expect(result.buildResult!.success).toBe(false);
      expect(result.buildResult!.stderr).toContain('build failed');
      expect(result.error).toMatch(/build/i);
    });

    it('应该在构建失败时跳过测试执行', async () => {
      let testRan = false;
      const indicatorFile = path.join(projectDir, 'test_ran.txt');

      const result = await executeTests(
        createOptions({
          buildCommand: 'node -e "process.exit(1)"',
          command: `node -e "require('fs').writeFileSync('${indicatorFile.replace(/\\/g, '\\\\')}', 'ran')"`,
        })
      );

      expect(result.success).toBe(false);
      if (fs.existsSync(indicatorFile)) {
        testRan = true;
      }
      expect(testRan).toBe(false);
    });

    it('应该处理构建命令超时', async () => {
      const result = await executeTests(
        createOptions({
          buildCommand: 'node -e "setTimeout(() => {}, 10000)"',
          buildTimeout: 1000,
          command: 'node -e "console.log(\'tested\'); process.exit(0)"',
        })
      );

      expect(result.success).toBe(false);
      expect(result.buildResult).toBeDefined();
      expect(result.buildResult!.timedOut).toBe(true);
    });
  });
});