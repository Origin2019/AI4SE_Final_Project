import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { runCommand, RunCommandOptions } from '../src/tools/runCommand';

describe('Task 5: RunCommand Tool', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'runcommand-test-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);
  });

  afterEach(() => {
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {
      // Retry after a delay for Windows file handle release
      try {
        const { execSync } = require('child_process');
        if (process.platform === 'win32') {
          execSync(`timeout /t 1 /nobreak >nul 2>&1`, { windowsHide: true });
        }
        fs.rmSync(testDir, { recursive: true, force: true });
      } catch {
        // Cleanup can fail if process handles are still open; harmless
      }
    }
  });

  function createOptions(overrides?: Partial<RunCommandOptions>): RunCommandOptions {
    return {
      projectPath: projectDir,
      timeout: 10000,
      maxOutputSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('命令执行成功', () => {
    it('应该成功执行简单命令并捕获 stdout', async () => {
      const result = await runCommand(
        'node -e "console.log(\'hello\')"',
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('hello');
      expect(result.exitCode).toBe(0);
    });

    it('应该正确捕获 stderr', async () => {
      const result = await runCommand(
        'node -e "console.error(\'error message\')"',
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.stderr).toContain('error message');
      expect(result.exitCode).toBe(0);
    });

    it('应该正确返回退出码 0', async () => {
      const result = await runCommand(
        'node -e ""',
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.exitCode).toBe(0);
    });

    it('应该捕获空输出', async () => {
      const result = await runCommand(
        'node -e ""',
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.stdout?.trim()).toBe('');
      expect(result.stderr?.trim()).toBe('');
    });
  });

  describe('命令执行失败', () => {
    it('应该捕获非零退出码', async () => {
      const result = await runCommand(
        'node -e "process.exit(1)"',
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('应该处理命令不存在的情况', async () => {
      const result = await runCommand(
        'nonexistent_command_xyz_12345',
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('工作目录限制', () => {
    it('应该确保命令在项目目录中执行', async () => {
      const result = await runCommand(
        'node -e "console.log(process.cwd())"',
        createOptions()
      );

      expect(result.success).toBe(true);
      const cwdOutput = result.stdout?.trim() || '';
      const normalizedCwd = path.resolve(cwdOutput);
      const normalizedProjectDir = path.resolve(projectDir);
      expect(normalizedCwd).toBe(normalizedProjectDir);
    });
  });

  describe('超时控制', () => {
    it('应该在超时后终止命令', async () => {
      const result = await runCommand(
        'node -e "setTimeout(() => {}, 10000)"',
        createOptions({ timeout: 1000 })
      );

      expect(result.success).toBe(false);
      expect(result.timedOut).toBe(true);
      expect(result.error).toContain('timed out');

      await new Promise(resolve => setTimeout(resolve, 1000));
    }, 15000);

    it('应该允许在超时内完成的命令', async () => {
      const result = await runCommand(
        'node -e "console.log(\'done\')"',
        createOptions({ timeout: 5000 })
      );

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('done');
      expect(result.timedOut).toBe(false);
    });
  });

  describe('错误处理', () => {
    it('应该处理空命令', async () => {
      const result = await runCommand('', createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});