import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { readFile, ReadFileOptions } from '../src/tools/readFile';

describe('Task 3: ReadFile Tool', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'readfile-test-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  function createOptions(overrides?: Partial<ReadFileOptions>): ReadFileOptions {
    return {
      projectPath: projectDir,
      maxFileSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('文件读取成功', () => {
    it('应该成功读取文件内容', async () => {
      const filePath = path.join(projectDir, 'test.txt');
      fs.writeFileSync(filePath, 'Hello, World!');

      const result = await readFile(filePath, createOptions());

      expect(result.success).toBe(true);
      expect(result.content).toBe('Hello, World!');
      expect(result.filePath).toBe(filePath);
      expect(result.size).toBe(13);
    });

    it('应该成功读取空文件', async () => {
      const filePath = path.join(projectDir, 'empty.txt');
      fs.writeFileSync(filePath, '');

      const result = await readFile(filePath, createOptions());

      expect(result.success).toBe(true);
      expect(result.content).toBe('');
      expect(result.size).toBe(0);
    });

    it('应该成功读取包含多行内容的文件', async () => {
      const content = 'line1\nline2\nline3\n';
      const filePath = path.join(projectDir, 'multiline.txt');
      fs.writeFileSync(filePath, content);

      const result = await readFile(filePath, createOptions());

      expect(result.success).toBe(true);
      expect(result.content).toBe(content);
    });

    it('应该支持相对路径读取', async () => {
      const filePath = path.join(projectDir, 'relative.txt');
      fs.writeFileSync(filePath, 'relative content');

      const cwd = process.cwd();
      process.chdir(projectDir);
      try {
        const result = await readFile('relative.txt', createOptions());
        expect(result.success).toBe(true);
        expect(result.content).toBe('relative content');
      } finally {
        process.chdir(cwd);
      }
    });
  });

  describe('文件读取失败', () => {
    it('应该在文件不存在时返回错误', async () => {
      const filePath = path.join(projectDir, 'nonexistent.txt');

      const result = await readFile(filePath, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('File not found');
      expect(result.filePath).toBe(filePath);
    });

    it('应该在尝试读取目录时返回错误', async () => {
      const dirPath = path.join(projectDir, 'subdir');
      fs.mkdirSync(dirPath);

      const result = await readFile(dirPath, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot read directory');
    });
  });

  describe('路径验证', () => {
    it('应该拒绝项目目录外的文件路径', async () => {
      const outsideFile = path.join(testDir, 'outside.txt');
      fs.writeFileSync(outsideFile, 'sensitive data');

      const result = await readFile(outsideFile, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
    });

    it('应该拒绝路径遍历攻击（../）', async () => {
      const outsideFile = path.join(testDir, 'secret.txt');
      fs.writeFileSync(outsideFile, 'secret');

      const traversalPath = path.join(projectDir, '..', path.basename(testDir), 'secret.txt');

      const result = await readFile(traversalPath, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
    });

    it('应该拒绝路径遍历攻击（绝对路径指向外部）', async () => {
      const outsideFile = path.join(testDir, 'sensitive.txt');
      fs.writeFileSync(outsideFile, 'sensitive');

      const result = await readFile(outsideFile, createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
    });

    it('应该允许读取项目目录根路径下的文件', async () => {
      const rootFile = path.join(projectDir, 'root.txt');
      fs.writeFileSync(rootFile, 'root');

      const result = await readFile(rootFile, createOptions());

      expect(result.success).toBe(true);
      expect(result.content).toBe('root');
    });

    it('应该允许读取项目子目录中的文件', async () => {
      const subDir = path.join(projectDir, 'sub', 'deep');
      fs.mkdirSync(subDir, { recursive: true });
      const deepFile = path.join(subDir, 'deep.txt');
      fs.writeFileSync(deepFile, 'deep content');

      const result = await readFile(deepFile, createOptions());

      expect(result.success).toBe(true);
      expect(result.content).toBe('deep content');
    });
  });

  describe('文件大小限制', () => {
    it('应该在文件超过最大大小时返回错误', async () => {
      const largeFile = path.join(projectDir, 'large.bin');
      const buffer = Buffer.alloc(2000);
      fs.writeFileSync(largeFile, buffer);

      const result = await readFile(largeFile, createOptions({ maxFileSize: 1024 }));

      expect(result.success).toBe(false);
      expect(result.error).toContain('exceeds maximum allowed size');
      expect(result.size).toBe(2000);
    });

    it('应该允许文件大小等于限制时读取', async () => {
      const exactFile = path.join(projectDir, 'exact.bin');
      const buffer = Buffer.alloc(1024);
      fs.writeFileSync(exactFile, buffer);

      const result = await readFile(exactFile, createOptions({ maxFileSize: 1024 }));

      expect(result.success).toBe(true);
      expect(result.size).toBe(1024);
    });

    it('应该使用默认文件大小限制（10MB）', async () => {
      const normalFile = path.join(projectDir, 'normal.txt');
      fs.writeFileSync(normalFile, 'normal content');

      const result = await readFile(normalFile, { projectPath: projectDir });

      expect(result.success).toBe(true);
    });
  });

  describe('错误处理', () => {
    it('应该在权限不足时返回错误', async () => {
      if (process.platform === 'win32') {
        return;
      }

      const noAccessFile = path.join(projectDir, 'noaccess.txt');
      fs.writeFileSync(noAccessFile, 'restricted');
      fs.chmodSync(noAccessFile, 0o000);

      try {
        const result = await readFile(noAccessFile, createOptions());
        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
      } finally {
        fs.chmodSync(noAccessFile, 0o644);
      }
    });
  });
});