import * as fs from 'fs';
import * as path from 'path';

export interface SecurityRule {
  id: string;
  pattern: string;
  description: string;
  action: 'block';
}

export interface SecurityConfig {
  rules: SecurityRule[];
}

export interface DangerCheckResult {
  isDangerous: boolean;
  matchedPattern?: string;
  matchedRule?: string;
  matchedDescription?: string;
}

export interface DangerCommandCheckerOptions {
  userConfigPath?: string;
}

const DEFAULT_RULES_PATH = path.resolve(__dirname, '..', '..', 'config', 'defaultSecurityRules.json');

function loadDefaultRules(): SecurityRule[] {
  try {
    const raw = fs.readFileSync(DEFAULT_RULES_PATH, 'utf-8');
    const config: SecurityConfig = JSON.parse(raw);
    if (config.rules && Array.isArray(config.rules)) {
      return config.rules;
    }
  } catch {
    // fall through to hardcoded fallback
  }
  return [];
}

const DEFAULT_RULES: SecurityRule[] = [
  { id: 'rm-rf', pattern: 'rm\\s+-rf', description: 'Force recursive remove command', action: 'block' },
  { id: 'rm-fr', pattern: 'rm\\s+-fr', description: 'Force recursive remove command (alternate flags)', action: 'block' },
  { id: 'del-force', pattern: 'del\\s+/[fF]', description: 'Force delete on Windows', action: 'block' },
  { id: 'format', pattern: '\\bformat\\s+[a-zA-Z]', description: 'Disk format command', action: 'block' },
  { id: 'dd', pattern: '\\bdd\\s+if=', description: 'Disk destroyer command', action: 'block' },
  { id: 'mkfs', pattern: '\\bmkfs\\.', description: 'Make filesystem command', action: 'block' },
  { id: 'fdisk', pattern: '\\bfdisk\\s', description: 'Partition table manipulation', action: 'block' },
  { id: 'diskpart', pattern: '\\bdiskpart\\b', description: 'Windows disk partition tool', action: 'block' },
  { id: 'chmod', pattern: '\\bchmod\\s', description: 'Permission change command', action: 'block' },
  { id: 'chown', pattern: '\\bchown\\s', description: 'Ownership change command', action: 'block' },
  { id: 'chgrp', pattern: '\\bchgrp\\s', description: 'Group change command', action: 'block' },
  { id: 'icacls', pattern: '\\bicacls\\s', description: 'Windows ACL modification', action: 'block' },
  { id: 'cacls', pattern: '\\bcacls\\s', description: 'Windows ACL modification (legacy)', action: 'block' },
  { id: 'sudo', pattern: '\\bsudo\\s', description: 'Privilege escalation command', action: 'block' },
  { id: 'su-switch', pattern: '\\bsu\\s+-', description: 'Switch user command', action: 'block' },
  { id: 'shutdown', pattern: '\\b(shutdown|reboot|halt|poweroff|init\\s+[06])\\b', description: 'System control command', action: 'block' },
  { id: 'pipe-danger', pattern: '\\|\\s*(rm|sh|bash|sudo|chmod|chown)', description: 'Dangerous pipe to privileged command', action: 'block' },
  { id: 'redirect-dev', pattern: '>\\s*/dev/', description: 'Redirect to device file', action: 'block' },
  { id: 'fork-bomb', pattern: ':\\(\\)\\s*\\{', description: 'Fork bomb pattern', action: 'block' },
];

function loadUserRules(userConfigPath: string): SecurityRule[] {
  try {
    const raw = fs.readFileSync(userConfigPath, 'utf-8');
    const userConfig: SecurityConfig = JSON.parse(raw);
    if (userConfig.rules && Array.isArray(userConfig.rules)) {
      return userConfig.rules;
    }
  } catch {
    // ignore invalid or missing user config
  }
  return [];
}

export function loadSecurityConfig(userConfigPath?: string): SecurityConfig {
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

export function checkDangerousCommand(
  command: string,
  options?: DangerCommandCheckerOptions
): DangerCheckResult {
  if (!command || command.trim().length === 0) {
    return { isDangerous: false };
  }

  const config = loadSecurityConfig(options?.userConfigPath);

  for (const rule of config.rules) {
    try {
      const regex = new RegExp(rule.pattern, 'i');
      if (regex.test(command)) {
        return {
          isDangerous: true,
          matchedPattern: rule.pattern,
          matchedRule: rule.id,
          matchedDescription: rule.description,
        };
      }
    } catch {
      continue;
    }
  }

  return { isDangerous: false };
}