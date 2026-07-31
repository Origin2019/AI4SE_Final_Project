import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  readFile,
  writeFile,
  runCommand,
  runTests,
  dispatchTool,
  ToolDispatchOptions,
  ToolDispatchResult,
} from '../src/tools/index';

describe('Task 7: Tools Integration', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tools-integration-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  function createOptions(overrides?: Partial<ToolDispatchOptions>): ToolDispatchOptions {
    return {
      projectPath: projectDir,
      ...overrides,
    };
  }

  describe('工具重新导出', () => {
    it('readFile 应该从 index 导出并可调用', async () => {
      const filePath = path.join(projectDir, 're-export-read.txt');
      fs.writeFileSync(filePath, 're-export content');

      const result = await readFile(filePath, { projectPath: projectDir });

      expect(result.success).toBe(true);
      expect(result.content).toBe('re-export content');
    });

    it('writeFile 应该从 index 导出并可调用', async () => {
      const filePath = path.join(projectDir, 're-export-write.txt');

      const result = await writeFile(filePath, 'write content', {
        projectPath: projectDir,
      });

      expect(result.success).toBe(true);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('write content');
    });

    it('runCommand 应该从 index 导出并可调用', async () => {
      const result = await runCommand('echo hello', {
        projectPath: projectDir,
      });

      expect(result.success).toBe(true);
      expect(result.stdout).toContain('hello');
    });

    it('runTests 应该从 index 导出并可调用', async () => {
      const result = await runTests({
        projectPath: projectDir,
        command: 'echo Tests: 1 passed, 0 failed, 1 total',
      });

      expect(result.success).toBe(true);
      expect(result.summary).toBeDefined();
    });
  });

  describe('工具选择与分发', () => {
    it('dispatchTool 应该将 actionType "read" 分发到 readFile', async () => {
      const filePath = path.join(projectDir, 'dispatch-read.txt');
      fs.writeFileSync(filePath, 'dispatch read content');

      const result = await dispatchTool('read', { filePath }, createOptions());

      expect(result.success).toBe(true);
      expect(result.actionType).toBe('read');
      expect(result.result.content).toBe('dispatch read content');
      expect(result.result.filePath).toBe(filePath);
    });

    it('dispatchTool 应该将 actionType "write" 分发到 writeFile', async () => {
      const filePath = path.join(projectDir, 'dispatch-write.txt');

      const result = await dispatchTool(
        'write',
        { filePath, content: 'dispatch write content' },
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.actionType).toBe('write');
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('dispatch write content');
    });

    it('dispatchTool 应该将 actionType "command" 分发到 runCommand', async () => {
      const result = await dispatchTool(
        'command',
        { command: 'echo dispatch command' },
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.actionType).toBe('command');
      expect(result.result.stdout).toContain('dispatch command');
    });

    it('dispatchTool 应该将 actionType "test" 分发到 runTests', async () => {
      const result = await dispatchTool(
        'test',
        { command: 'echo Tests: 5 passed, 0 failed, 5 total' },
        createOptions()
      );

      expect(result.success).toBe(true);
      expect(result.actionType).toBe('test');
      expect(result.result.summary).toBeDefined();
    });

    it('dispatchTool 应该使用默认命令当未指定 test 命令时', async () => {
      const result = await dispatchTool('test', {}, createOptions());

      expect(result.actionType).toBe('test');
    });
  });

  describe('错误传播', () => {
    it('dispatchTool 应该在 readFile 失败时传播错误', async () => {
      const filePath = path.join(projectDir, 'nonexistent.txt');

      const result = await dispatchTool('read', { filePath }, createOptions());

      expect(result.success).toBe(false);
      expect(result.actionType).toBe('read');
      expect(result.error).toBeDefined();
    });

    it('dispatchTool 应该在 writeFile 失败时传播错误（路径在项目外）', async () => {
      const outsidePath = path.join(testDir, 'outside.txt');

      const result = await dispatchTool(
        'write',
        { filePath: outsidePath, content: 'test' },
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.actionType).toBe('write');
      expect(result.error).toContain('outside the project directory');
    });

    it('dispatchTool 应该在 runCommand 失败时传播错误', async () => {
      const result = await dispatchTool(
        'command',
        { command: 'nonexistent_command_xyz' },
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.actionType).toBe('command');
      expect(result.error).toBeDefined();
    });

    it('dispatchTool 应该在 runTests 失败时传播错误', async () => {
      const result = await dispatchTool(
        'test',
        { command: 'exit 1' },
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.actionType).toBe('test');
      expect(result.error).toBeDefined();
    });

    it('dispatchTool 应该对未知 actionType 返回错误', async () => {
      const result = await dispatchTool(
        'unknown_action' as any,
        { filePath: 'test.txt' },
        createOptions()
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown action type');
    });

    it('dispatchTool 应该对空 actionType 返回错误', async () => {
      const result = await dispatchTool('', {}, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('action type');
    });
  });

  describe('工具集成流程', () => {
    it('写文件 → 读文件 → 验证内容的完整流程', async () => {
      const filePath = path.join(projectDir, 'integration-flow.txt');
      const content = 'integration test content';

      const writeResult = await dispatchTool(
        'write',
        { filePath, content },
        createOptions()
      );
      expect(writeResult.success).toBe(true);

      const readResult = await dispatchTool(
        'read',
        { filePath },
        createOptions()
      );
      expect(readResult.success).toBe(true);
      expect(readResult.result.content).toBe(content);
    });

    it('写文件 → 运行命令 → 验证命令输出的完整流程', async () => {
      const fileName = 'echo-content.txt';
      const filePath = path.join(projectDir, fileName);
      const content = 'echo content';

      const writeResult = await dispatchTool(
        'write',
        { filePath, content },
        createOptions()
      );
      expect(writeResult.success).toBe(true);

      const cmdResult = await dispatchTool(
        'command',
        { command: `node -e "process.stdout.write(require('fs').readFileSync('${fileName}', 'utf-8'))"` },
        createOptions()
      );
      expect(cmdResult.success).toBe(true);
      expect(cmdResult.result.stdout).toContain(content);
    });

    it('多次工具调用应保持一致性', async () => {
      const filePath = path.join(projectDir, 'multi-call.txt');
      const content1 = 'content version 1';
      const content2 = 'content version 2';

      const r1 = await dispatchTool('write', { filePath, content: content1 }, createOptions());
      expect(r1.success).toBe(true);

      const r2 = await dispatchTool('read', { filePath }, createOptions());
      expect(r2.result.content).toBe(content1);

      const r3 = await dispatchTool('write', { filePath, content: content2 }, createOptions());
      expect(r3.success).toBe(true);

      const r4 = await dispatchTool('read', { filePath }, createOptions());
      expect(r4.result.content).toBe(content2);
    });

    it('命令执行失败后仍能读取文件', async () => {
      const filePath = path.join(projectDir, 'after-fail.txt');
      fs.writeFileSync(filePath, 'persistent content');

      const failResult = await dispatchTool(
        'command',
        { command: 'nonexistent_binary_xyz' },
        createOptions()
      );
      expect(failResult.success).toBe(false);

      const readResult = await dispatchTool(
        'read',
        { filePath },
        createOptions()
      );
      expect(readResult.success).toBe(true);
      expect(readResult.result.content).toBe('persistent content');
    });
  });

  describe('分发选项传递', () => {
    it('dispatchTool 应将 timeout 选项传递给 runCommand', async () => {
      const result = await dispatchTool(
        'command',
        { command: 'echo quick' },
        createOptions({ timeout: 5000 })
      );

      expect(result.success).toBe(true);
    });

    it('dispatchTool 应将 maxFileSize 选项传递给 writeFile', async () => {
      const filePath = path.join(projectDir, 'small-write.txt');
      const longContent = 'x'.repeat(2000);

      const result = await dispatchTool(
        'write',
        { filePath, content: longContent },
        createOptions({ maxFileSize: 100 })
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('exceeds maximum allowed size');
    });
  });
});