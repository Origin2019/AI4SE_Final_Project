import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');

describe('Task 30: Documentation and Examples', () => {
  describe('文档完整性', () => {
    it('docs/usage.md 应该存在', () => {
      const exists = fs.existsSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'));
      expect(exists).toBe(true);
    });

    it('usage.md 应该包含概述章节', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('概述');
      expect(content).toContain('Coding Agent Harness');
    });

    it('usage.md 应该包含安装说明', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('安装');
      expect(content).toContain('Node.js >= 18');
      expect(content).toContain('npm install');
    });

    it('usage.md 应该包含快速开始章节', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('快速开始');
      expect(content).toContain('coding-agent setup');
      expect(content).toContain('coding-agent repair');
    });

    it('usage.md 应该包含命令参考', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('命令参考');
      expect(content).toContain('repair');
      expect(content).toContain('setup');
      expect(content).toContain('config');
      expect(content).toContain('--project');
      expect(content).toContain('--max-iterations');
      expect(content).toContain('--timeout');
    });

    it('usage.md 应该包含安全机制章节', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('安全机制');
      expect(content).toContain('危险命令');
      expect(content).toContain('文件保护');
      expect(content).toContain('HITL');
      expect(content).toContain('人工审批');
    });

    it('usage.md 应该包含架构概述', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('架构概述');
      expect(content).toContain('Agent主循环');
      expect(content).toContain('治理引擎');
      expect(content).toContain('工具系统');
      expect(content).toContain('反馈系统');
      expect(content).toContain('记忆系统');
    });

    it('usage.md 应该包含配置参考', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('配置参考');
      expect(content).toContain('~/.coding-agent/');
      expect(content).toContain('CODING_AGENT_API_KEY');
    });

    it('usage.md 应该包含 CI/CD 集成示例', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('CI/CD');
      expect(content).toContain('GitHub Actions');
    });

    it('usage.md 应该包含示例项目引用', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('示例项目');
      expect(content).toContain('simple-bug');
      expect(content).toContain('complex-bug');
    });

    it('usage.md 应该包含限制说明', () => {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, 'docs', 'usage.md'), 'utf-8');
      expect(content).toContain('限制');
      expect(content).toContain('Node.js >= 18');
    });
  });

  describe('simple-bug 示例项目', () => {
    const exampleDir = path.join(PROJECT_ROOT, 'examples', 'simple-bug');

    it('package.json 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'package.json'))).toBe(true);
    });

    it('src/calculator.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'src', 'calculator.ts'))).toBe(true);
    });

    it('tests/calculator.test.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'tests', 'calculator.test.ts'))).toBe(true);
    });

    it('package.json 应该包含 test 脚本', () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(exampleDir, 'package.json'), 'utf-8'));
      expect(pkg.scripts.test).toBeDefined();
    });

    it('calculator.ts 应该包含 add 函数中的 bug', () => {
      const content = fs.readFileSync(path.join(exampleDir, 'src', 'calculator.ts'), 'utf-8');
      expect(content).toContain('a - b');
      expect(content).toContain('BUG');
    });

    it('测试应该检测到 add 函数的 bug（测试应失败）', () => {
      const calculator = require(path.join(exampleDir, 'src', 'calculator'));
      expect(calculator.add(1, 2)).not.toBe(3);
      expect(calculator.add(1, 2)).toBe(-1);
    });

    it('subtract 函数应该正确', () => {
      const calculator = require(path.join(exampleDir, 'src', 'calculator'));
      expect(calculator.subtract(5, 3)).toBe(2);
    });

    it('multiply 函数应该正确', () => {
      const calculator = require(path.join(exampleDir, 'src', 'calculator'));
      expect(calculator.multiply(3, 4)).toBe(12);
    });

    it('divide 函数应该正确', () => {
      const calculator = require(path.join(exampleDir, 'src', 'calculator'));
      expect(calculator.divide(10, 2)).toBe(5);
    });
  });

  describe('complex-bug 示例项目', () => {
    const exampleDir = path.join(PROJECT_ROOT, 'examples', 'complex-bug');

    it('package.json 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'package.json'))).toBe(true);
    });

    it('src/types.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'src', 'types.ts'))).toBe(true);
    });

    it('src/validator.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'src', 'validator.ts'))).toBe(true);
    });

    it('src/service.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'src', 'service.ts'))).toBe(true);
    });

    it('tests/service.test.ts 应该存在', () => {
      expect(fs.existsSync(path.join(exampleDir, 'tests', 'service.test.ts'))).toBe(true);
    });

    it('EMAIL_REGEX 应该存在 bug（缺少 @ 符号）', () => {
      const content = fs.readFileSync(path.join(exampleDir, 'src', 'validator.ts'), 'utf-8');
      const regexMatch = content.match(/EMAIL_REGEX\s*=\s*(\/.+\/)/);
      expect(regexMatch).not.toBeNull();
      const regexStr = regexMatch![1];
      expect(regexStr).not.toContain('@');
    });

    it('validateEmail 应该拒绝有效邮箱（bug 表现）', () => {
      const { validateEmail } = require(path.join(exampleDir, 'src', 'validator'));
      expect(validateEmail('user@example.com')).toBe(false);
    });

    it('getActiveUsers 应该返回过多用户（bug 表现）', () => {
      const { createUser, getActiveUsers, resetUsers } = require(path.join(exampleDir, 'src', 'service'));
      resetUsers();
      createUser({ name: 'Active', email: 'a.test', status: 'active' });
      createUser({ name: 'Suspended', email: 's.test', status: 'suspended' });
      const active = getActiveUsers();
      expect(active.length).toBe(2);
    });

    it('getUsersSortedByName 应该按降序排列（bug 表现）', () => {
      const { createUser, getUsersSortedByName, resetUsers } = require(path.join(exampleDir, 'src', 'service'));
      resetUsers();

      createUser({ name: 'Alice', email: 'a.test' });
      createUser({ name: 'Bob', email: 'b.test' });
      createUser({ name: 'Charlie', email: 'c.test' });

      const sorted = getUsersSortedByName();
      expect(sorted[0].name).toBe('Charlie');
      expect(sorted[2].name).toBe('Alice');
    });

    it('createUser 和 getUserById 应该正确工作', () => {
      const { createUser, getUserById, resetUsers } = require(path.join(exampleDir, 'src', 'service'));
      resetUsers();
      const user = createUser({ name: 'Test', email: 't.est' });

      expect(user.id).toBe(1);
      expect(user.name).toBe('Test');
      expect(user.status).toBe('active');

      const found = getUserById(1);
      expect(found).toBeDefined();
      expect(found.name).toBe('Test');
    });

    it('deleteUser 应该正确工作', () => {
      const { createUser, deleteUser, getAllUsers, resetUsers } = require(path.join(exampleDir, 'src', 'service'));
      resetUsers();
      createUser({ name: 'Test', email: 't.est' });
      expect(deleteUser(1)).toBe(true);
      expect(getAllUsers().length).toBe(0);
      expect(deleteUser(999)).toBe(false);
    });
  });
});