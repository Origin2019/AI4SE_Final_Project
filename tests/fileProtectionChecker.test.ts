import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import {
  checkProtectedFile,
  loadFileProtectionConfig,
  FileProtectionRule,
  FileProtectionConfig,
} from '../src/governance/fileProtectionChecker';

describe('Task 9: Protected File Checker', () => {
  let tempDir: string;
  let userConfigDir: string;
  let userConfigPath: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'file-protection-test-'));
    userConfigDir = path.join(tempDir, '.coding-agent');
    fs.mkdirSync(userConfigDir, { recursive: true });
    userConfigPath = path.join(userConfigDir, 'fileProtection.json');
  });

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      try {
        const { execSync } = require('child_process');
        if (process.platform === 'win32') {
          execSync('timeout /t 1 /nobreak >nul 2>&1', { windowsHide: true });
        }
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // harmless
      }
    }
  });

  function writeUserConfig(rules: FileProtectionRule[]): void {
    const config: FileProtectionConfig = { rules };
    fs.writeFileSync(userConfigPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  // ============================================================
  // 受保护文件路径验证 - 配置文件
  // ============================================================
  describe('配置文件保护检测', () => {
    it('package.json 应该被保护', () => {
      const result = checkProtectedFile('package.json');
      expect(result.isProtected).toBe(true);
    });

    it('子目录下的 package.json 应该被保护', () => {
      const result = checkProtectedFile('subdir/package.json');
      expect(result.isProtected).toBe(true);
    });

    it('深层嵌套的 package.json 应该被保护', () => {
      const result = checkProtectedFile('a/b/c/package.json');
      expect(result.isProtected).toBe(true);
    });

    it('Windows 路径下的 package.json 应该被保护', () => {
      const result = checkProtectedFile('C:\\project\\package.json');
      expect(result.isProtected).toBe(true);
    });

    it('tsconfig.json 应该被保护', () => {
      const result = checkProtectedFile('tsconfig.json');
      expect(result.isProtected).toBe(true);
    });

    it('tsconfig.build.json 应该被保护', () => {
      const result = checkProtectedFile('tsconfig.build.json');
      expect(result.isProtected).toBe(true);
    });

    it('tsconfig.node.json 应该被保护', () => {
      const result = checkProtectedFile('tsconfig.node.json');
      expect(result.isProtected).toBe(true);
    });

    it('.eslintrc.json 应该被保护', () => {
      const result = checkProtectedFile('.eslintrc.json');
      expect(result.isProtected).toBe(true);
    });

    it('.eslintrc.js 应该被保护', () => {
      const result = checkProtectedFile('.eslintrc.js');
      expect(result.isProtected).toBe(true);
    });

    it('.eslintrc 应该被保护', () => {
      const result = checkProtectedFile('.eslintrc');
      expect(result.isProtected).toBe(true);
    });

    it('.prettierrc 应该被保护', () => {
      const result = checkProtectedFile('.prettierrc');
      expect(result.isProtected).toBe(true);
    });

    it('.prettierrc.json 应该被保护', () => {
      const result = checkProtectedFile('.prettierrc.json');
      expect(result.isProtected).toBe(true);
    });

    it('jest.config.js 应该被保护', () => {
      const result = checkProtectedFile('jest.config.js');
      expect(result.isProtected).toBe(true);
    });

    it('jest.config.ts 应该被保护', () => {
      const result = checkProtectedFile('jest.config.ts');
      expect(result.isProtected).toBe(true);
    });

    it('webpack.config.js 应该被保护', () => {
      const result = checkProtectedFile('webpack.config.js');
      expect(result.isProtected).toBe(true);
    });

    it('vite.config.ts 应该被保护', () => {
      const result = checkProtectedFile('vite.config.ts');
      expect(result.isProtected).toBe(true);
    });

    it('.babelrc 应该被保护', () => {
      const result = checkProtectedFile('.babelrc');
      expect(result.isProtected).toBe(true);
    });

    it('.babelrc.json 应该被保护', () => {
      const result = checkProtectedFile('.babelrc.json');
      expect(result.isProtected).toBe(true);
    });
  });

  // ============================================================
  // 受保护文件路径验证 - 依赖文件
  // ============================================================
  describe('依赖文件保护检测', () => {
    it('package-lock.json 应该被保护', () => {
      const result = checkProtectedFile('package-lock.json');
      expect(result.isProtected).toBe(true);
    });

    it('yarn.lock 应该被保护', () => {
      const result = checkProtectedFile('yarn.lock');
      expect(result.isProtected).toBe(true);
    });

    it('pnpm-lock.yaml 应该被保护', () => {
      const result = checkProtectedFile('pnpm-lock.yaml');
      expect(result.isProtected).toBe(true);
    });

    it('npm-shrinkwrap.json 应该被保护', () => {
      const result = checkProtectedFile('npm-shrinkwrap.json');
      expect(result.isProtected).toBe(true);
    });
  });

  // ============================================================
  // 受保护文件路径验证 - 版本控制文件
  // ============================================================
  describe('版本控制文件保护检测', () => {
    it('.gitignore 应该被保护', () => {
      const result = checkProtectedFile('.gitignore');
      expect(result.isProtected).toBe(true);
    });

    it('.gitattributes 应该被保护', () => {
      const result = checkProtectedFile('.gitattributes');
      expect(result.isProtected).toBe(true);
    });

    it('.gitmodules 应该被保护', () => {
      const result = checkProtectedFile('.gitmodules');
      expect(result.isProtected).toBe(true);
    });

    it('.git/config 应该被保护', () => {
      const result = checkProtectedFile('.git/config');
      expect(result.isProtected).toBe(true);
    });

    it('.git/HEAD 应该被保护', () => {
      const result = checkProtectedFile('.git/HEAD');
      expect(result.isProtected).toBe(true);
    });

    it('.git/objects/ab/cdef1234 应该被保护', () => {
      const result = checkProtectedFile('.git/objects/ab/cdef1234');
      expect(result.isProtected).toBe(true);
    });

    it('子目录下的 .gitignore 应该被保护', () => {
      const result = checkProtectedFile('src/.gitignore');
      expect(result.isProtected).toBe(true);
    });
  });

  // ============================================================
  // 受保护文件路径验证 - 环境变量和构建文件
  // ============================================================
  describe('环境变量和构建文件保护检测', () => {
    it('.env 应该被保护', () => {
      const result = checkProtectedFile('.env');
      expect(result.isProtected).toBe(true);
    });

    it('.env.local 应该被保护', () => {
      const result = checkProtectedFile('.env.local');
      expect(result.isProtected).toBe(true);
    });

    it('.env.production 应该被保护', () => {
      const result = checkProtectedFile('.env.production');
      expect(result.isProtected).toBe(true);
    });

    it('.env.development 应该被保护', () => {
      const result = checkProtectedFile('.env.development');
      expect(result.isProtected).toBe(true);
    });

    it('Dockerfile 应该被保护', () => {
      const result = checkProtectedFile('Dockerfile');
      expect(result.isProtected).toBe(true);
    });

    it('Dockerfile.prod 应该被保护', () => {
      const result = checkProtectedFile('Dockerfile.prod');
      expect(result.isProtected).toBe(true);
    });

    it('docker-compose.yml 应该被保护', () => {
      const result = checkProtectedFile('docker-compose.yml');
      expect(result.isProtected).toBe(true);
    });

    it('docker-compose.yaml 应该被保护', () => {
      const result = checkProtectedFile('docker-compose.yaml');
      expect(result.isProtected).toBe(true);
    });

    it('docker-compose.override.yml 应该被保护', () => {
      const result = checkProtectedFile('docker-compose.override.yml');
      expect(result.isProtected).toBe(true);
    });

    it('Makefile 应该被保护', () => {
      const result = checkProtectedFile('Makefile');
      expect(result.isProtected).toBe(true);
    });

    it('CMakeLists.txt 应该被保护', () => {
      const result = checkProtectedFile('CMakeLists.txt');
      expect(result.isProtected).toBe(true);
    });

    it('.github/workflows/ci.yml 应该被保护', () => {
      const result = checkProtectedFile('.github/workflows/ci.yml');
      expect(result.isProtected).toBe(true);
    });

    it('.gitlab-ci.yml 应该被保护', () => {
      const result = checkProtectedFile('.gitlab-ci.yml');
      expect(result.isProtected).toBe(true);
    });

    it('Jenkinsfile 应该被保护', () => {
      const result = checkProtectedFile('Jenkinsfile');
      expect(result.isProtected).toBe(true);
    });
  });

  // ============================================================
  // 安全文件不应被误判
  // ============================================================
  describe('安全文件不应被误判', () => {
    it('普通源文件不应该被保护', () => {
      const result = checkProtectedFile('src/index.ts');
      expect(result.isProtected).toBe(false);
    });

    it('普通测试文件不应该被保护', () => {
      const result = checkProtectedFile('tests/foo.test.ts');
      expect(result.isProtected).toBe(false);
    });

    it('普通 CSS 文件不应该被保护', () => {
      const result = checkProtectedFile('styles/main.css');
      expect(result.isProtected).toBe(false);
    });

    it('普通 HTML 文件不应该被保护', () => {
      const result = checkProtectedFile('public/index.html');
      expect(result.isProtected).toBe(false);
    });

    it('普通 JSON 数据文件不应该被保护', () => {
      const result = checkProtectedFile('data/config.json');
      expect(result.isProtected).toBe(false);
    });

    it('package.json 的子字符串匹配不应误判', () => {
      const result = checkProtectedFile('package-info.json');
      expect(result.isProtected).toBe(false);
    });

    it('README.md 不应该被保护', () => {
      const result = checkProtectedFile('README.md');
      expect(result.isProtected).toBe(false);
    });

    it('node_modules 中的文件不应该被保护', () => {
      const result = checkProtectedFile('node_modules/foo/index.js');
      expect(result.isProtected).toBe(false);
    });

    it('dist 中的文件不应该被保护', () => {
      const result = checkProtectedFile('dist/bundle.js');
      expect(result.isProtected).toBe(false);
    });
  });

  // ============================================================
  // 边界情况
  // ============================================================
  describe('边界情况', () => {
    it('空路径不应该被检测为受保护', () => {
      const result = checkProtectedFile('');
      expect(result.isProtected).toBe(false);
    });

    it('空白路径不应该被检测为受保护', () => {
      const result = checkProtectedFile('   ');
      expect(result.isProtected).toBe(false);
    });

    it('应该返回匹配的规则信息', () => {
      const result = checkProtectedFile('package.json');
      expect(result.isProtected).toBe(true);
      expect(result.matchedRule).toBeDefined();
      expect(result.matchedPattern).toBeDefined();
      expect(result.matchedDescription).toBeDefined();
    });

    it('大小写不敏感匹配（Windows 路径）', () => {
      const result = checkProtectedFile('PACKAGE.JSON');
      expect(result.isProtected).toBe(true);
    });

    it('完整绝对路径应该正确匹配', () => {
      const result = checkProtectedFile('/home/user/project/package.json');
      expect(result.isProtected).toBe(true);
    });

    it('Windows 完整绝对路径应该正确匹配', () => {
      const result = checkProtectedFile('C:\\Users\\user\\project\\package.json');
      expect(result.isProtected).toBe(true);
    });

    it('相对路径 .gitignore 应该正确匹配', () => {
      const result = checkProtectedFile('./.gitignore');
      expect(result.isProtected).toBe(true);
    });
  });

  // ============================================================
  // 配置加载测试
  // ============================================================
  describe('配置加载', () => {
    it('应该加载内置默认规则', () => {
      const config = loadFileProtectionConfig();
      expect(config.rules).toBeDefined();
      expect(config.rules.length).toBeGreaterThan(0);
    });

    it('内置默认规则应包含配置文件检测', () => {
      const config = loadFileProtectionConfig();
      const configRules = config.rules.filter(
        (r: FileProtectionRule) =>
          r.id === 'package-json' || r.id === 'tsconfig' || r.id === 'eslintrc'
      );
      expect(configRules.length).toBeGreaterThanOrEqual(3);
    });

    it('内置默认规则应包含版本控制文件检测', () => {
      const config = loadFileProtectionConfig();
      const vcsRules = config.rules.filter(
        (r: FileProtectionRule) =>
          r.id === 'gitignore' || r.id === 'git-dir' || r.id === 'gitattributes'
      );
      expect(vcsRules.length).toBeGreaterThanOrEqual(3);
    });

    it('内置默认规则应包含依赖文件检测', () => {
      const config = loadFileProtectionConfig();
      const depRules = config.rules.filter(
        (r: FileProtectionRule) =>
          r.id === 'package-lock' || r.id === 'yarn-lock' || r.id === 'pnpm-lock'
      );
      expect(depRules.length).toBeGreaterThanOrEqual(3);
    });

    it('内置默认规则应包含环境变量文件检测', () => {
      const config = loadFileProtectionConfig();
      const envRule = config.rules.find((r: FileProtectionRule) => r.id === 'env-file');
      expect(envRule).toBeDefined();
    });

    it('应该加载用户配置并合并规则', () => {
      const customRules: FileProtectionRule[] = [
        {
          id: 'custom-protected',
          pattern: 'custom_file\\.secret',
          description: 'Custom protected file',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const config = loadFileProtectionConfig(userConfigPath);
      const defaultCount = loadFileProtectionConfig().rules.length;
      expect(config.rules.length).toBe(defaultCount + 1);
      expect(config.rules.find((r: FileProtectionRule) => r.id === 'custom-protected')).toBeDefined();
    });

    it('用户配置可以覆盖同名默认规则', () => {
      const customRules: FileProtectionRule[] = [
        {
          id: 'package-json',
          pattern: 'custom_package_pattern',
          description: 'Custom package rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const config = loadFileProtectionConfig(userConfigPath);
      const rule = config.rules.find((r: FileProtectionRule) => r.id === 'package-json');
      expect(rule).toBeDefined();
      expect(rule!.pattern).toBe('custom_package_pattern');
      expect(rule!.description).toBe('Custom package rule');
    });

    it('用户配置不存在时不影响加载默认规则', () => {
      const config = loadFileProtectionConfig('/nonexistent/path/fileProtection.json');
      const defaultConfig = loadFileProtectionConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('用户配置缺少 rules 字段时不影响加载', () => {
      fs.writeFileSync(
        userConfigPath,
        JSON.stringify({ otherField: 'value' }, null, 2),
        'utf-8'
      );

      const config = loadFileProtectionConfig(userConfigPath);
      const defaultConfig = loadFileProtectionConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('用户配置 JSON 格式错误时不影响加载', () => {
      fs.writeFileSync(userConfigPath, 'invalid json content', 'utf-8');

      const config = loadFileProtectionConfig(userConfigPath);
      const defaultConfig = loadFileProtectionConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('checkProtectedFile 应该使用用户配置', () => {
      const customRules: FileProtectionRule[] = [
        {
          id: 'custom-protected',
          pattern: 'my_secret_file\\.dat',
          description: 'Custom rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const result = checkProtectedFile('my_secret_file.dat', {
        userConfigPath,
      });
      expect(result.isProtected).toBe(true);
      expect(result.matchedRule).toBe('custom-protected');
    });

    it('每条规则都应该有 action 为 block', () => {
      const config = loadFileProtectionConfig();
      for (const rule of config.rules) {
        expect(rule.action).toBe('block');
      }
    });
  });

  // ============================================================
  // 用户配置覆盖后检测行为
  // ============================================================
  describe('用户配置覆盖后检测行为', () => {
    it('覆盖规则后应使用新规则检测', () => {
      const customRules: FileProtectionRule[] = [
        {
          id: 'package-json',
          pattern: 'overridden_package_pattern',
          description: 'Overridden package rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const originalResult = checkProtectedFile('package.json');
      expect(originalResult.isProtected).toBe(true);
      expect(originalResult.matchedRule).toBe('package-json');

      const overriddenResult = checkProtectedFile('package.json', {
        userConfigPath,
      });
      expect(overriddenResult.isProtected).toBe(false);

      const customResult = checkProtectedFile('overridden_package_pattern', {
        userConfigPath,
      });
      expect(customResult.isProtected).toBe(true);
      expect(customResult.matchedRule).toBe('package-json');
    });
  });
});