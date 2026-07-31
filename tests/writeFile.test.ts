import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { writeFile, WriteFileOptions } from '../src/tools/writeFile';

describe('Task 4: WriteFile Tool', () => {
  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'writefile-test-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir);
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  function createOptions(overrides?: Partial<WriteFileOptions>): WriteFileOptions {
    return {
      projectPath: projectDir,
      backup: false,
      maxFileSize: 1024 * 1024,
      ...overrides,
    };
  }

  describe('文件写入成功', () => {
    it('应该成功写入新文件', async () => {
      const filePath = path.join(projectDir, 'new.txt');
      const result = await writeFile(filePath, 'Hello, World!', createOptions());

      expect(result.success).toBe(true);
      expect(result.filePath).toBe(filePath);
      expect(result.size).toBe(13);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('Hello, World!');
    });

    it('应该成功写入空内容', async () => {
      const filePath = path.join(projectDir, 'empty.txt');
      const result = await writeFile(filePath, '', createOptions());

      expect(result.success).toBe(true);
      expect(result.size).toBe(0);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('');
    });

    it('应该成功写入多行内容', async () => {
      const content = 'line1\nline2\nline3\n';
      const filePath = path.join(projectDir, 'multiline.txt');
      const result = await writeFile(filePath, content, createOptions());

      expect(result.success).toBe(true);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe(content);
    });

    it('应该支持相对路径写入', async () => {
      const cwd = process.cwd();
      process.chdir(projectDir);
      try {
        const result = await writeFile('relative.txt', 'relative content', createOptions());
        expect(result.success).toBe(true);
        expect(fs.readFileSync(path.join(projectDir, 'relative.txt'), 'utf-8')).toBe('relative content');
      } finally {
        process.chdir(cwd);
      }
    });

    it('应该在父目录不存在时自动创建目录', async () => {
      const filePath = path.join(projectDir, 'sub', 'deep', 'nested.txt');
      const result = await writeFile(filePath, 'nested content', createOptions());

      expect(result.success).toBe(true);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('nested content');
    });

    it('应该成功覆盖已存在的文件', async () => {
      const filePath = path.join(projectDir, 'existing.txt');
      fs.writeFileSync(filePath, 'original content');
      const result = await writeFile(filePath, 'new content', createOptions());

      expect(result.success).toBe(true);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('new content');
    });
  });

  describe('文件写入失败', () => {
    it('应该在尝试写入目录路径时返回错误', async () => {
      const dirPath = path.join(projectDir, 'subdir');
      fs.mkdirSync(dirPath);

      const result = await writeFile(dirPath, 'content', createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('is a directory');
    });
  });

  describe('路径验证', () => {
    it('应该拒绝项目目录外的文件路径', async () => {
      const outsideFile = path.join(testDir, 'outside.txt');

      const result = await writeFile(outsideFile, 'sensitive', createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
      expect(fs.existsSync(outsideFile)).toBe(false);
    });

    it('应该拒绝路径遍历攻击（../）', async () => {
      const traversalPath = path.join(projectDir, '..', 'escape.txt');

      const result = await writeFile(traversalPath, 'escape', createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
    });

    it('应该拒绝路径遍历攻击（绝对路径指向外部）', async () => {
      const outsideFile = path.join(testDir, 'sensitive.txt');

      const result = await writeFile(outsideFile, 'sensitive', createOptions());

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside the project directory');
      expect(fs.existsSync(outsideFile)).toBe(false);
    });

    it('应该允许写入项目目录根路径下的文件', async () => {
      const rootFile = path.join(projectDir, 'root.txt');
      const result = await writeFile(rootFile, 'root', createOptions());

      expect(result.success).toBe(true);
      expect(fs.readFileSync(rootFile, 'utf-8')).toBe('root');
    });

    it('应该允许写入项目子目录中的文件', async () => {
      const subDir = path.join(projectDir, 'sub', 'deep');
      fs.mkdirSync(subDir, { recursive: true });
      const deepFile = path.join(subDir, 'deep.txt');
      const result = await writeFile(deepFile, 'deep content', createOptions());

      expect(result.success).toBe(true);
      expect(fs.readFileSync(deepFile, 'utf-8')).toBe('deep content');
    });
  });

  describe('备份功能', () => {
    it('应该在启用备份时创建备份文件', async () => {
      const filePath = path.join(projectDir, 'important.txt');
      fs.writeFileSync(filePath, 'original');

      const result = await writeFile(filePath, 'modified', createOptions({ backup: true }));

      expect(result.success).toBe(true);
      expect(result.backupPath).toBeDefined();

      const backupExists = result.backupPath ? fs.existsSync(result.backupPath) : false;
      expect(backupExists).toBe(true);

      if (result.backupPath) {
        expect(fs.readFileSync(result.backupPath, 'utf-8')).toBe('original');
      }
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('modified');
    });

    it('应该在不启用备份时不创建备份文件', async () => {
      const filePath = path.join(projectDir, 'nobackup.txt');
      fs.writeFileSync(filePath, 'original');

      const result = await writeFile(filePath, 'modified', createOptions({ backup: false }));

      expect(result.success).toBe(true);
      expect(result.backupPath).toBeUndefined();
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('modified');
    });

    it('应该在写入新文件时不创建备份（文件不存在）', async () => {
      const filePath = path.join(projectDir, 'newfile.txt');

      const result = await writeFile(filePath, 'content', createOptions({ backup: true }));

      expect(result.success).toBe(true);
      expect(result.backupPath).toBeUndefined();
      expect(fs.readFileSync(filePath, 'utf-8')).toBe('content');
    });
  });

  describe('内容大小限制', () => {
    it('应该在内容超过最大大小时返回错误', async () => {
      const filePath = path.join(projectDir, 'large.txt');
      const largeContent = 'x'.repeat(2000);

      const result = await writeFile(filePath, largeContent, createOptions({ maxFileSize: 1024 }));

      expect(result.success).toBe(false);
      expect(result.error).toContain('exceeds maximum allowed size');
      expect(fs.existsSync(filePath)).toBe(false);
    });

    it('应该允许内容大小等于限制时写入', async () => {
      const filePath = path.join(projectDir, 'exact.txt');
      const exactContent = 'x'.repeat(1024);

      const result = await writeFile(filePath, exactContent, createOptions({ maxFileSize: 1024 }));

      expect(result.success).toBe(true);
      expect(result.size).toBe(1024);
      expect(fs.readFileSync(filePath, 'utf-8')).toBe(exactContent);
    });
  });

  describe('错误处理', () => {
    it('应该在权限不足时返回错误', async () => {
      if (process.platform === 'win32') {
        return;
      }

      const parentDir = path.join(projectDir, 'readonly');
      fs.mkdirSync(parentDir);
      const filePath = path.join(parentDir, 'cantwrite.txt');
      fs.chmodSync(parentDir, 0o500);

      try {
        const result = await writeFile(filePath, 'content', createOptions());
        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
      } finally {
        fs.chmodSync(parentDir, 0o755);
      }
    });
  });
});