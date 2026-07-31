import * as fs from 'fs';
import * as path from 'path';

export interface FileProtectionRule {
  id: string;
  pattern: string;
  description: string;
  action: 'block';
}

export interface FileProtectionConfig {
  rules: FileProtectionRule[];
}

export interface FileProtectionCheckResult {
  isProtected: boolean;
  matchedPattern?: string;
  matchedRule?: string;
  matchedDescription?: string;
}

export interface FileProtectionCheckerOptions {
  userConfigPath?: string;
}

const DEFAULT_RULES_PATH = path.resolve(__dirname, '..', '..', 'config', 'defaultFileProtection.json');

function loadDefaultRules(): FileProtectionRule[] {
  try {
    const raw = fs.readFileSync(DEFAULT_RULES_PATH, 'utf-8');
    const config: FileProtectionConfig = JSON.parse(raw);
    if (config.rules && Array.isArray(config.rules)) {
      return config.rules;
    }
  } catch {
    // fall through to hardcoded fallback
  }
  return [];
}

const DEFAULT_RULES: FileProtectionRule[] = [
  { id: 'package-json', pattern: '(^|[\\\\/])package\\.json$', description: '项目包配置文件', action: 'block' },
  { id: 'package-lock', pattern: '(^|[\\\\/])package-lock\\.json$', description: 'npm 依赖锁定文件', action: 'block' },
  { id: 'yarn-lock', pattern: '(^|[\\\\/])yarn\\.lock$', description: 'yarn 依赖锁定文件', action: 'block' },
  { id: 'pnpm-lock', pattern: '(^|[\\\\/])pnpm-lock\\.yaml$', description: 'pnpm 依赖锁定文件', action: 'block' },
  { id: 'npm-shrinkwrap', pattern: '(^|[\\\\/])npm-shrinkwrap\\.json$', description: 'npm shrinkwrap 文件', action: 'block' },
  { id: 'gitignore', pattern: '(^|[\\\\/])\\.gitignore$', description: 'Git 忽略文件', action: 'block' },
  { id: 'gitattributes', pattern: '(^|[\\\\/])\\.gitattributes$', description: 'Git 属性文件', action: 'block' },
  { id: 'gitmodules', pattern: '(^|[\\\\/])\\.gitmodules$', description: 'Git 子模块配置', action: 'block' },
  { id: 'git-dir', pattern: '(^|[\\\\/])\\.git[\\\\/]', description: 'Git 版本控制目录', action: 'block' },
  { id: 'env-file', pattern: '(^|[\\\\/])\\.env(\\.[^\\\\/]+)?$', description: '环境变量文件', action: 'block' },
  { id: 'tsconfig', pattern: '(^|[\\\\/])tsconfig(\\.[^\\\\/]+)?\\.json$', description: 'TypeScript 配置文件', action: 'block' },
  { id: 'eslintrc', pattern: '(^|[\\\\/])\\.eslintrc(\\.[^\\\\/]+)?$', description: 'ESLint 配置文件', action: 'block' },
  { id: 'prettierrc', pattern: '(^|[\\\\/])\\.prettierrc(\\.[^\\\\/]+)?$', description: 'Prettier 配置文件', action: 'block' },
  { id: 'jest-config', pattern: '(^|[\\\\/])jest\\.config\\.[^\\\\/]+$', description: 'Jest 测试配置文件', action: 'block' },
  { id: 'webpack-config', pattern: '(^|[\\\\/])webpack\\.config\\.[^\\\\/]+$', description: 'Webpack 构建配置文件', action: 'block' },
  { id: 'vite-config', pattern: '(^|[\\\\/])vite\\.config\\.[^\\\\/]+$', description: 'Vite 构建配置文件', action: 'block' },
  { id: 'babelrc', pattern: '(^|[\\\\/])\\.babelrc(\\.json)?$', description: 'Babel 配置文件', action: 'block' },
  { id: 'dockerfile', pattern: '(^|[\\\\/])Dockerfile(\\.[^\\\\/]+)?$', description: 'Docker 构建文件', action: 'block' },
  { id: 'docker-compose', pattern: '(^|[\\\\/])docker-compose(\\.[^\\\\/]+)?\\.ya?ml$', description: 'Docker Compose 配置', action: 'block' },
  { id: 'makefile', pattern: '(^|[\\\\/])Makefile$', description: 'Make 构建文件', action: 'block' },
  { id: 'cmakelists', pattern: '(^|[\\\\/])CMakeLists\\.txt$', description: 'CMake 构建配置', action: 'block' },
  { id: 'github-dir', pattern: '(^|[\\\\/])\\.github[\\\\/]', description: 'GitHub CI/CD 配置目录', action: 'block' },
  { id: 'gitlab-ci', pattern: '(^|[\\\\/])\\.gitlab-ci\\.ya?ml$', description: 'GitLab CI/CD 配置', action: 'block' },
  { id: 'jenkinsfile', pattern: '(^|[\\\\/])Jenkinsfile$', description: 'Jenkins CI/CD 配置', action: 'block' },
];

function loadUserRules(userConfigPath: string): FileProtectionRule[] {
  try {
    const raw = fs.readFileSync(userConfigPath, 'utf-8');
    const userConfig: FileProtectionConfig = JSON.parse(raw);
    if (userConfig.rules && Array.isArray(userConfig.rules)) {
      return userConfig.rules;
    }
  } catch {
    // ignore invalid or missing user config
  }
  return [];
}

export function loadFileProtectionConfig(userConfigPath?: string): FileProtectionConfig {
  const fileRules = loadDefaultRules();
  const defaultRules = fileRules.length > 0 ? fileRules : DEFAULT_RULES;
  const rules = [...defaultRules];

  if (userConfigPath) {
    const userRules = loadUserRules(userConfigPath);
    for (const userRule of userRules) {
      if (userRule.action !== 'block') {
        continue;
      }
      const existingIndex = rules.findIndex((r) => r.id === userRule.id);
      if (existingIndex >= 0) {
        rules[existingIndex] = userRule;
      } else {
        rules.push(userRule);
      }
    }
  }

  return { rules };
}

export function checkProtectedFile(
  filePath: string,
  options?: FileProtectionCheckerOptions
): FileProtectionCheckResult {
  if (!filePath || filePath.trim().length === 0) {
    return { isProtected: false };
  }

  const config = loadFileProtectionConfig(options?.userConfigPath);

  for (const rule of config.rules) {
    try {
      const regex = new RegExp(rule.pattern, 'i');
      if (regex.test(filePath)) {
        return {
          isProtected: true,
          matchedPattern: rule.pattern,
          matchedRule: rule.id,
          matchedDescription: rule.description,
        };
      }
    } catch {
      continue;
    }
  }

  return { isProtected: false };
}