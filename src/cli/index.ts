import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createLLMProvider, LLMProvider } from '../llm';
import { createGovernanceEngine, GovernanceEngine } from '../governance';
import { createMemorySystem, MemorySystem } from '../memory';
import { createAgent, AgentSystem } from '../agent';
import { MainLoopResult } from '../agent/mainLoop';

export interface ParsedArgs {
  command: 'repair' | 'setup' | 'config' | 'help' | 'unknown';
  subcommand?: string;
  projectPath?: string;
  testOutputPath?: string;
  maxIterations?: number;
  timeoutMs?: number;
  showHelp: boolean;
  error?: string;
}

export interface CLIRunOptions {
  stdout?: { write(s: string): void };
  stderr?: { write(s: string): void };
  createLLMProvider?: (options: Parameters<typeof createLLMProvider>[0]) => LLMProvider;
  createGovernanceEngine?: (options?: Parameters<typeof createGovernanceEngine>[0]) => GovernanceEngine;
  createMemorySystem?: (options?: Parameters<typeof createMemorySystem>[0]) => MemorySystem;
  createAgent?: (options: Parameters<typeof createAgent>[0]) => AgentSystem;
  promptFn?: (prompt: string) => Promise<string>;
  homeDir?: string;
}

export function parseArgs(args: string[]): ParsedArgs {
  if (args.length === 0) {
    return { command: 'help', showHelp: true };
  }

  const command = args[0];

  if (command === '--help' || command === '-h' || command === 'help') {
    return { command: 'help', showHelp: true };
  }

  if (command === 'repair') {
    const result: ParsedArgs = { command: 'repair', showHelp: false };
    let i = 1;
    while (i < args.length) {
      const arg = args[i];
      if (arg === '--project') {
        i++;
        if (i >= args.length) {
          return { command: 'unknown', showHelp: false, error: '缺少 --project 参数的值' };
        }
        result.projectPath = args[i];
      } else if (arg === '--test-output') {
        i++;
        if (i >= args.length) {
          return { command: 'unknown', showHelp: false, error: '缺少 --test-output 参数的值' };
        }
        result.testOutputPath = args[i];
      } else if (arg === '--max-iterations') {
        i++;
        if (i >= args.length) {
          return { command: 'unknown', showHelp: false, error: '缺少 --max-iterations 参数的值' };
        }
        const val = parseInt(args[i], 10);
        if (isNaN(val) || val <= 0) {
          return { command: 'unknown', showHelp: false, error: `--max-iterations 必须是正整数: ${args[i]}` };
        }
        result.maxIterations = val;
      } else if (arg === '--timeout') {
        i++;
        if (i >= args.length) {
          return { command: 'unknown', showHelp: false, error: '缺少 --timeout 参数的值' };
        }
        const val = parseInt(args[i], 10);
        if (isNaN(val) || val <= 0) {
          return { command: 'unknown', showHelp: false, error: `--timeout 必须是正整数: ${args[i]}` };
        }
        result.timeoutMs = val;
      } else if (arg.startsWith('-')) {
        return { command: 'unknown', showHelp: false, error: `未知选项: ${arg}` };
      }
      i++;
    }
    if (!result.projectPath) {
      return { command: 'unknown', showHelp: false, error: 'repair 命令需要 --project 参数' };
    }
    return result;
  }

  if (command === 'setup') {
    return { command: 'setup', showHelp: false };
  }

  if (command === 'config') {
    if (args.length < 2) {
      return { command: 'unknown', showHelp: false, error: 'config 命令需要子命令: status, set-key, clear-key' };
    }
    const sub = args[1];
    if (sub === 'status' || sub === 'set-key' || sub === 'clear-key') {
      return { command: 'config', subcommand: sub, showHelp: false };
    }
    return { command: 'unknown', showHelp: false, error: `未知的 config 子命令: ${sub}` };
  }

  return { command: 'unknown', showHelp: false, error: `未知命令: ${command}` };
}

export function showHelp(): string {
  return [
    'Coding Agent Harness - 自动化代码修复工具',
    '',
    '用法:',
    '  coding-agent <command> [options]',
    '  coding-agent --help',
    '',
    '命令:',
    '  repair       执行代码修复',
    '  setup        初始化配置向导',
    '  config       管理配置',
    '  help         显示帮助信息',
    '',
    'repair 选项:',
    '  --project <path>        项目路径（必需）',
    '  --test-output <file>    测试输出文件路径',
    '  --max-iterations <n>    最大迭代次数（默认: 10）',
    '  --timeout <ms>          超时时间（默认: 300000ms）',
    '',
    'config 子命令:',
    '  config status       显示配置状态',
    '  config set-key      设置 API Key',
    '  config clear-key    清除 API Key',
    '',
    '示例:',
    '  coding-agent repair --project ./my-project',
    '  coding-agent repair --project ./my-project --max-iterations 5',
    '  coding-agent setup',
    '  coding-agent config status',
    '',
  ].join('\n');
}

export function formatResult(result: MainLoopResult): string {
  const statusLabel = result.success ? '成功' : '失败';
  const statusMap: Record<string, string> = {
    completed: '完成',
    failed: '失败',
    max_iterations: '达到最大迭代次数',
    timeout: '超时',
    user_rejected: '用户拒绝',
    finish_action: 'LLM完成',
    error: '错误',
  };
  const statusText = statusMap[result.status] || result.status;

  const lines: string[] = [
    '═══════════════════════════════════',
    `  修复结果: ${statusLabel}`,
    `  状态: ${statusText}`,
    `  任务ID: ${result.taskId}`,
    `  迭代次数: ${result.iterations}`,
    `  动作数量: ${result.actions.length}`,
  ];

  if (result.error) {
    lines.push(`  错误: ${result.error}`);
  }

  const actionTypes = result.actions.map((a) => a.type);
  if (actionTypes.length > 0) {
    const counts: Record<string, number> = {};
    for (const t of actionTypes) {
      counts[t] = (counts[t] || 0) + 1;
    }
    lines.push('  动作统计:');
    for (const [type, count] of Object.entries(counts)) {
      lines.push(`    ${type}: ${count}`);
    }
  }

  lines.push('═══════════════════════════════════');
  return lines.join('\n');
}

function maskKey(key: string): string {
  if (key.length <= 8) {
    return '****';
  }
  return `${key.slice(0, 3)}-****-${key.slice(-4)}`;
}

function hiddenInput(query: string): Promise<string> {
  return new Promise<string>((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    if (stdin.isTTY) {
      stdin.setRawMode(true);
      stdin.resume();
      stdout.write(query);

      let buf = '';
      const onData = (data: Buffer) => {
        const chars = data.toString();
        for (const char of chars) {
          if (char === '\r' || char === '\n') {
            stdout.write('\n');
            stdin.setRawMode(false);
            stdin.pause();
            stdin.removeListener('data', onData);
            resolve(buf.trim());
            return;
          }
          if (char === '\x03') {
            stdout.write('^C\n');
            stdin.setRawMode(false);
            stdin.pause();
            stdin.removeListener('data', onData);
            process.exit(1);
          }
          if (char === '\x7f' || char === '\x08') {
            if (buf.length > 0) {
              buf = buf.slice(0, -1);
              stdout.write('\x08 \x08');
            }
          } else if (char >= ' ') {
            buf += char;
            stdout.write('*');
          }
        }
      };
      stdin.on('data', onData);
    } else {
      const readline = require('readline');
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question(query, (answer: string) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

function loadEnvFallback(homeDir: string): void {
  try {
    const envPath = path.join(homeDir, '.coding-agent', '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      const lines = content.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.slice(0, eqIdx).trim();
            const value = trimmed.slice(eqIdx + 1).trim();
            if (!process.env[key]) {
              process.env[key] = value;
            }
          }
        }
      }
    }
  } catch {
    // .env loading failure is non-fatal
  }
}

export async function run(args: string[], options?: CLIRunOptions): Promise<number> {
  const stdout = options?.stdout ?? process.stdout;
  const stderr = options?.stderr ?? process.stderr;
  const homeDir = options?.homeDir ?? os.homedir();
  const parsed = parseArgs(args);

  if (!process.env.CODING_AGENT_API_KEY && !process.env.OPENAI_API_KEY) {
    loadEnvFallback(homeDir);
  }

  if (parsed.command === 'help' || (parsed.command === 'unknown' && args.length === 0)) {
    stdout.write(showHelp() + '\n');
    return 0;
  }

  if (parsed.command === 'unknown') {
    stderr.write(`错误: ${parsed.error || '未知错误'}\n`);
    stderr.write(`使用 'coding-agent --help' 查看帮助\n`);
    return 1;
  }

  const llmFactory = options?.createLLMProvider ?? createLLMProvider;
  const governanceFactory = options?.createGovernanceEngine ?? createGovernanceEngine;
  const memoryFactory = options?.createMemorySystem ?? createMemorySystem;
  const agentFactory = options?.createAgent ?? createAgent;
  const promptFn = options?.promptFn;

  if (parsed.command === 'repair') {
    const projectPath = parsed.projectPath!;
    const resolvedPath = path.resolve(projectPath);

    let failingTestOutput = '';
    if (parsed.testOutputPath) {
      const resolvedTestPath = path.resolve(parsed.testOutputPath);
      try {
        failingTestOutput = fs.readFileSync(resolvedTestPath, 'utf-8');
      } catch {
        stderr.write(`错误: 测试输出文件不存在: ${parsed.testOutputPath}\n`);
        return 1;
      }
    } else {
      try {
        const stdinBuffer = fs.readFileSync(0, 'utf-8');
        failingTestOutput = stdinBuffer.trim();
      } catch {
        failingTestOutput = '';
      }
    }

    const apiKey = process.env.CODING_AGENT_API_KEY || process.env.OPENAI_API_KEY;
    const llmProvider = llmFactory({
      type: apiKey ? 'openai' : 'mock',
      ...(apiKey ? { openai: { apiKey } } : {}),
    });

    const governanceEngine = governanceFactory();
    const memorySystem = memoryFactory();

    const agent = agentFactory({
      llmProvider,
      governanceEngine,
      memorySystem,
      projectPath: resolvedPath,
      failingTestOutput,
      maxIterations: parsed.maxIterations,
      timeoutMs: parsed.timeoutMs,
    });

    try {
      const result = await agent.run();
      stdout.write(formatResult(result) + '\n');
      return result.success ? 0 : 1;
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      stderr.write(`错误: 修复过程异常: ${errorMsg}\n`);
      return 1;
    }
  }

  if (parsed.command === 'setup') {
    const memorySystem = memoryFactory();
    const cm = memorySystem.getConfigManager();

    stdout.write(
      '┌─────────────────────────────────────┐\n' +
      '│  Coding Agent Harness 初始化向导     │\n' +
      '│                                     │\n' +
      '│  API Key 将保存在 ~/.coding-agent/  │\n' +
      '│  不会上传或分享给第三方               │\n' +
      '│                                     │\n' +
      '└─────────────────────────────────────┘\n'
    );

    stdout.write(
      '\n⚠ 安全提示：\n' +
      '  .env 文件为明文存储，任何能读取该文件的人均可获取 Key。\n' +
      '  dotenv 加载后密钥会存在于进程环境变量中，\n' +
      '  同一系统下具有足够权限的进程可读取进程环境。\n' +
      '  文件权限将设为 600（仅 owner 可读）。\n\n'
    );

    let apiKey: string;
    if (promptFn) {
      apiKey = await promptFn('请输入 LLM API Key：');
    } else {
      apiKey = await hiddenInput('请输入 LLM API Key（输入不回显）：');
    }

    if (!apiKey) {
      stderr.write('错误: API Key 不能为空\n');
      return 1;
    }

    await cm.set('model', 'gpt-4');

    const envPath = path.join(homeDir, '.coding-agent', '.env');
    try {
      const dir = path.dirname(envPath);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(envPath, `CODING_AGENT_API_KEY=${apiKey}\n`, { mode: 0o600 });
    } catch {
      // .env write failure is non-fatal
    }

    stdout.write(
      '┌─────────────────────────────────────┐\n' +
      '│  默认模型：gpt-4                    │\n' +
      `│  保存路径：~/.coding-agent/         │\n` +
      `│  Key 脱敏：${maskKey(apiKey)}        │\n` +
      '│                                     │\n' +
      '│  ✔ 配置完成                         │\n' +
      '└─────────────────────────────────────┘\n'
    );
    return 0;
  }

  if (parsed.command === 'config') {
    const memorySystem = memoryFactory();
    const cm = memorySystem.getConfigManager();

    if (parsed.subcommand === 'status') {
      await cm.load();
      const model = (await cm.get('model')) as string | undefined;

      const envPath = path.join(homeDir, '.coding-agent', '.env');
      let apiKey: string | undefined;
      if (fs.existsSync(envPath)) {
        try {
          const content = fs.readFileSync(envPath, 'utf-8');
          for (const line of content.split('\n')) {
            const trimmed = line.trim();
            if (trimmed.startsWith('CODING_AGENT_API_KEY=')) {
              apiKey = trimmed.slice('CODING_AGENT_API_KEY='.length).trim();
              break;
            }
          }
        } catch {
          // read failure is non-fatal
        }
      }
      if (!apiKey) {
        apiKey = process.env.CODING_AGENT_API_KEY || process.env.OPENAI_API_KEY;
      }

      stdout.write('配置状态:\n');
      if (apiKey) {
        stdout.write(`  API Key: ${maskKey(apiKey)} (已配置)\n`);
      } else {
        stdout.write('  API Key: 未配置\n');
      }
      stdout.write(`  模型: ${model || '未设置（默认 gpt-4）'}\n`);
      stdout.write(`  .env 文件: ${fs.existsSync(envPath) ? '存在' : '不存在'}\n`);
      return 0;
    }

    if (parsed.subcommand === 'set-key') {
      stdout.write(
        '\n⚠ 安全提示：\n' +
        '  .env 文件为明文存储，任何能读取该文件的人均可获取 Key。\n' +
        '  dotenv 加载后密钥会存在于进程环境变量中，\n' +
        '  同一系统下具有足够权限的进程可读取进程环境。\n' +
        '  文件权限将设为 600（仅 owner 可读）。\n\n'
      );

      let newKey: string;
      if (promptFn) {
        newKey = await promptFn('请输入新的 API Key：');
      } else {
        newKey = await hiddenInput('请输入新的 API Key（输入不回显）：');
      }

      if (!newKey) {
        stderr.write('错误: API Key 不能为空\n');
        return 1;
      }

      const envPath = path.join(homeDir, '.coding-agent', '.env');
      try {
        const dir = path.dirname(envPath);
        await fs.promises.mkdir(dir, { recursive: true });
        await fs.promises.writeFile(envPath, `CODING_AGENT_API_KEY=${newKey}\n`, { mode: 0o600 });
      } catch {
        // .env write failure is non-fatal
      }

      stdout.write(`API Key 已保存: ${maskKey(newKey)}\n`);
      return 0;
    }

    if (parsed.subcommand === 'clear-key') {
      const envPath = path.join(homeDir, '.coding-agent', '.env');
      try {
        if (fs.existsSync(envPath)) {
          await fs.promises.unlink(envPath);
        }
      } catch {
        // unlinking failure is non-fatal
      }

      stdout.write('API Key 已清除\n');
      return 0;
    }

    return 0;
  }

  return 0;
}