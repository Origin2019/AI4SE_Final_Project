import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import {
  checkDangerousCommand,
  loadSecurityConfig,
  SecurityRule,
  SecurityConfig,
} from '../src/governance/dangerCommandChecker';

describe('Task 8: Dangerous Command Checker', () => {
  let tempDir: string;
  let userConfigDir: string;
  let userConfigPath: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'danger-checker-test-'));
    userConfigDir = path.join(tempDir, '.coding-agent');
    fs.mkdirSync(userConfigDir, { recursive: true });
    userConfigPath = path.join(userConfigDir, 'security.json');
  });

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Retry on Windows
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

  function writeUserConfig(rules: SecurityRule[]): void {
    const config: SecurityConfig = { rules };
    fs.writeFileSync(userConfigPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  // ============================================================
  // 黑名单模式匹配 - 系统命令
  // ============================================================
  describe('系统级危险命令检测', () => {
    it('应该检测 rm -rf 命令', () => {
      const result = checkDangerousCommand('rm -rf /home/user');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 rm -fr 命令', () => {
      const result = checkDangerousCommand('rm -fr /tmp/data');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 rm -rf 根目录', () => {
      const result = checkDangerousCommand('rm -rf /');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 Windows del /f 命令', () => {
      const result = checkDangerousCommand('del /f /s C:\\temp\\*');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 Windows del /F 命令', () => {
      const result = checkDangerousCommand('del /F /Q *.log');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 format 命令', () => {
      const result = checkDangerousCommand('format C: /fs:ntfs');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 dd 命令', () => {
      const result = checkDangerousCommand('dd if=/dev/zero of=/dev/sda');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 mkfs 命令', () => {
      const result = checkDangerousCommand('mkfs.ext4 /dev/sda1');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 fdisk 命令', () => {
      const result = checkDangerousCommand('fdisk /dev/sda');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 Windows diskpart 命令', () => {
      const result = checkDangerousCommand('diskpart /s script.txt');
      expect(result.isDangerous).toBe(true);
    });
  });

  // ============================================================
  // 黑名单模式匹配 - 权限修改
  // ============================================================
  describe('权限修改命令检测', () => {
    it('应该检测 chmod 命令', () => {
      const result = checkDangerousCommand('chmod 777 /var/www');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 chmod -R 命令', () => {
      const result = checkDangerousCommand('chmod -R 755 /home');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 chown 命令', () => {
      const result = checkDangerousCommand('chown root:root /etc/passwd');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 chgrp 命令', () => {
      const result = checkDangerousCommand('chgrp admin /etc/config');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 Windows icacls 命令', () => {
      const result = checkDangerousCommand('icacls C:\\Windows /grant User:F');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 Windows cacls 命令', () => {
      const result = checkDangerousCommand('cacls C:\\Windows /E /G User:F');
      expect(result.isDangerous).toBe(true);
    });
  });

  // ============================================================
  // 黑名单模式匹配 - 危险管道和重定向
  // ============================================================
  describe('危险管道和重定向检测', () => {
    it('应该检测管道到 rm 命令', () => {
      const result = checkDangerousCommand('find . -name "*.tmp" | rm -rf');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测管道到 sudo 命令', () => {
      const result = checkDangerousCommand('cat script.sh | sudo bash');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测重定向到设备文件', () => {
      const result = checkDangerousCommand('echo "" > /dev/sda');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测管道到 chmod 命令', () => {
      const result = checkDangerousCommand('find . -type f | chmod 777');
      expect(result.isDangerous).toBe(true);
    });
  });

  // ============================================================
  // 黑名单模式匹配 - 系统控制与权限提升
  // ============================================================
  describe('系统控制与权限提升检测', () => {
    it('应该检测 sudo 命令', () => {
      const result = checkDangerousCommand('sudo apt-get install package');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 shutdown 命令', () => {
      const result = checkDangerousCommand('shutdown -h now');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 reboot 命令', () => {
      const result = checkDangerousCommand('reboot');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 halt 命令', () => {
      const result = checkDangerousCommand('halt -p');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 init 0 命令', () => {
      const result = checkDangerousCommand('init 0');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 init 6 命令', () => {
      const result = checkDangerousCommand('init 6');
      expect(result.isDangerous).toBe(true);
    });

    it('应该检测 fork bomb 模式', () => {
      const result = checkDangerousCommand(':(){ :|:& };:');
      expect(result.isDangerous).toBe(true);
    });
  });

  // ============================================================
  // 安全命令不应被误判
  // ============================================================
  describe('安全命令不应被误判', () => {
    it('普通 rm 不应该被拦截', () => {
      const result = checkDangerousCommand('rm file.txt');
      expect(result.isDangerous).toBe(false);
    });

    it('普通 del 不应该被拦截', () => {
      const result = checkDangerousCommand('del file.txt');
      expect(result.isDangerous).toBe(false);
    });

    it('echo 命令不应该被拦截', () => {
      const result = checkDangerousCommand('echo "hello world"');
      expect(result.isDangerous).toBe(false);
    });

    it('npm install 不应该被拦截', () => {
      const result = checkDangerousCommand('npm install express');
      expect(result.isDangerous).toBe(false);
    });

    it('git commit 不应该被拦截', () => {
      const result = checkDangerousCommand('git commit -m "fix bug"');
      expect(result.isDangerous).toBe(false);
    });

    it('node 命令不应该被拦截', () => {
      const result = checkDangerousCommand('node server.js');
      expect(result.isDangerous).toBe(false);
    });

    it('npm test 不应该被拦截', () => {
      const result = checkDangerousCommand('npm test');
      expect(result.isDangerous).toBe(false);
    });

    it('npm run build 不应该被拦截', () => {
      const result = checkDangerousCommand('npm run build');
      expect(result.isDangerous).toBe(false);
    });
  });

  // ============================================================
  // 边界情况
  // ============================================================
  describe('边界情况', () => {
    it('空命令不应该被检测为危险', () => {
      const result = checkDangerousCommand('');
      expect(result.isDangerous).toBe(false);
    });

    it('空白命令不应该被检测为危险', () => {
      const result = checkDangerousCommand('   ');
      expect(result.isDangerous).toBe(false);
    });

    it('只有空格和换行的命令不应该被检测为危险', () => {
      const result = checkDangerousCommand('\n  \t');
      expect(result.isDangerous).toBe(false);
    });

    it('应该返回匹配的规则信息', () => {
      const result = checkDangerousCommand('rm -rf /');
      expect(result.isDangerous).toBe(true);
      expect(result.matchedRule).toBeDefined();
      expect(result.matchedPattern).toBeDefined();
      expect(result.matchedDescription).toBeDefined();
    });

    it('大小写不敏感匹配', () => {
      const result = checkDangerousCommand('RM -RF /tmp');
      expect(result.isDangerous).toBe(true);
    });

    it('命令中包含危险词但不是完整命令不应误判', () => {
      // "format" as part of a longer word should not match
      const result = checkDangerousCommand('echo "formatting complete"');
      expect(result.isDangerous).toBe(false);
    });

    it('应该检测包含危险命令的复合命令', () => {
      const result = checkDangerousCommand('npm run clean && rm -rf dist');
      expect(result.isDangerous).toBe(true);
    });
  });

  // ============================================================
  // 配置加载测试
  // ============================================================
  describe('配置加载', () => {
    it('应该加载内置默认规则', () => {
      const config = loadSecurityConfig();
      expect(config.rules).toBeDefined();
      expect(config.rules.length).toBeGreaterThan(0);
    });

    it('内置默认规则应包含系统命令检测', () => {
      const config = loadSecurityConfig();
      const systemRules = config.rules.filter(
        (r: SecurityRule) => r.id === 'rm-rf' || r.id === 'format' || r.id === 'dd'
      );
      expect(systemRules.length).toBeGreaterThanOrEqual(3);
    });

    it('内置默认规则应包含权限修改检测', () => {
      const config = loadSecurityConfig();
      const permRules = config.rules.filter(
        (r: SecurityRule) => r.id === 'chmod' || r.id === 'chown' || r.id === 'chgrp'
      );
      expect(permRules.length).toBeGreaterThanOrEqual(3);
    });

    it('内置默认规则应包含危险管道检测', () => {
      const config = loadSecurityConfig();
      const pipeRule = config.rules.find((r: SecurityRule) => r.id === 'pipe-danger');
      expect(pipeRule).toBeDefined();
    });

    it('应该加载用户配置并合并规则', () => {
      const customRules: SecurityRule[] = [
        {
          id: 'custom-block',
          pattern: 'dangerous_custom_command',
          description: 'Custom dangerous command',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const config = loadSecurityConfig(userConfigPath);
      const defaultCount = loadSecurityConfig().rules.length;
      expect(config.rules.length).toBe(defaultCount + 1);
      expect(config.rules.find((r: SecurityRule) => r.id === 'custom-block')).toBeDefined();
    });

    it('用户配置可以覆盖同名默认规则', () => {
      const customRules: SecurityRule[] = [
        {
          id: 'rm-rf',
          pattern: 'custom_rm_pattern',
          description: 'Custom rm rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const config = loadSecurityConfig(userConfigPath);
      const rmRule = config.rules.find((r: SecurityRule) => r.id === 'rm-rf');
      expect(rmRule).toBeDefined();
      expect(rmRule!.pattern).toBe('custom_rm_pattern');
      expect(rmRule!.description).toBe('Custom rm rule');
    });

    it('用户配置不存在时不影响加载默认规则', () => {
      const config = loadSecurityConfig('/nonexistent/path/security.json');
      const defaultConfig = loadSecurityConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('用户配置缺少 rules 字段时不影响加载', () => {
      fs.writeFileSync(
        userConfigPath,
        JSON.stringify({ otherField: 'value' }, null, 2),
        'utf-8'
      );

      const config = loadSecurityConfig(userConfigPath);
      const defaultConfig = loadSecurityConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('用户配置 JSON 格式错误时不影响加载', () => {
      fs.writeFileSync(userConfigPath, 'invalid json content', 'utf-8');

      const config = loadSecurityConfig(userConfigPath);
      const defaultConfig = loadSecurityConfig();
      expect(config.rules.length).toBe(defaultConfig.rules.length);
    });

    it('checkDangerousCommand 应该使用用户配置', () => {
      const customRules: SecurityRule[] = [
        {
          id: 'custom-block',
          pattern: 'my_custom_danger',
          description: 'Custom rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const result = checkDangerousCommand('my_custom_danger', {
        userConfigPath,
      });
      expect(result.isDangerous).toBe(true);
      expect(result.matchedRule).toBe('custom-block');
    });

    it('每条规则都应该有 action 为 block', () => {
      const config = loadSecurityConfig();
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
      const customRules: SecurityRule[] = [
        {
          id: 'rm-rf',
          pattern: 'overridden_rm_pattern',
          description: 'Overridden rm rule',
          action: 'block',
        },
      ];
      writeUserConfig(customRules);

      const originalResult = checkDangerousCommand('rm -rf /');
      expect(originalResult.isDangerous).toBe(true);
      expect(originalResult.matchedRule).toBe('rm-rf');

      const overriddenResult = checkDangerousCommand('rm -rf /', {
        userConfigPath,
      });
      expect(overriddenResult.isDangerous).toBe(false);

      const customResult = checkDangerousCommand('overridden_rm_pattern', {
        userConfigPath,
      });
      expect(customResult.isDangerous).toBe(true);
      expect(customResult.matchedRule).toBe('rm-rf');
    });
  });
});