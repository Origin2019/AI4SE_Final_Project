import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');

describe('Task 1: Project Setup and Configuration', () => {
  describe('项目结构完整性', () => {
    it('package.json 应该存在', () => {
      const exists = fs.existsSync(path.join(PROJECT_ROOT, 'package.json'));
      expect(exists).toBe(true);
    });

    it('tsconfig.json 应该存在', () => {
      const exists = fs.existsSync(path.join(PROJECT_ROOT, 'tsconfig.json'));
      expect(exists).toBe(true);
    });

    it('README.md 应该存在', () => {
      const exists = fs.existsSync(path.join(PROJECT_ROOT, 'README.md'));
      expect(exists).toBe(true);
    });

    it('.gitignore 应该存在', () => {
      const exists = fs.existsSync(path.join(PROJECT_ROOT, '.gitignore'));
      expect(exists).toBe(true);
    });
  });

  describe('package.json 配置验证', () => {
    let pkg: any;

    beforeAll(() => {
      const pkgPath = path.join(PROJECT_ROOT, 'package.json');
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    });

    it('应该包含 name 字段', () => {
      expect(pkg.name).toBeDefined();
      expect(typeof pkg.name).toBe('string');
    });

    it('应该包含 version 字段', () => {
      expect(pkg.version).toBeDefined();
    });

    it('应该包含 build 脚本', () => {
      expect(pkg.scripts).toBeDefined();
      expect(pkg.scripts.build).toBeDefined();
    });

    it('应该包含 test 脚本', () => {
      expect(pkg.scripts).toBeDefined();
      expect(pkg.scripts.test).toBeDefined();
    });
  });

  describe('tsconfig.json 配置验证', () => {
    let tsconfig: any;

    beforeAll(() => {
      const tsconfigPath = path.join(PROJECT_ROOT, 'tsconfig.json');
      tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf-8'));
    });

    it('compilerOptions 应该包含 target', () => {
      expect(tsconfig.compilerOptions).toBeDefined();
      expect(tsconfig.compilerOptions.target).toBeDefined();
    });

    it('compilerOptions 应该包含 module', () => {
      expect(tsconfig.compilerOptions.module).toBeDefined();
    });

    it('compilerOptions 应该包含 outDir', () => {
      expect(tsconfig.compilerOptions.outDir).toBeDefined();
    });

    it('compilerOptions 应该启用 strict 模式', () => {
      expect(tsconfig.compilerOptions.strict).toBe(true);
    });

    it('应该包含 include 或 files 配置', () => {
      const hasInclude = tsconfig.include !== undefined;
      const hasFiles = tsconfig.files !== undefined;
      expect(hasInclude || hasFiles).toBe(true);
    });
  });

  describe('TypeScript 编译验证', () => {
    it('npm run build 应该成功执行', () => {
      const { execSync } = require('child_process');
      try {
        const output = execSync('npm run build', {
          cwd: PROJECT_ROOT,
          encoding: 'utf-8',
          stdio: 'pipe',
        });
        expect(output).toBeDefined();
      } catch (error: any) {
        // 如果编译失败，输出错误信息
        throw new Error(`TypeScript 编译失败:\n${error.stderr || error.stdout || error.message}`);
      }
    });
  });
});