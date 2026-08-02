import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createLLMProvider, LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine, GovernanceEngine } from '../src/governance';
import { createMemorySystem, MemorySystem } from '../src/memory';
import { createAgent, AgentSystem } from '../src/agent';
import { parseArgs, showHelp, formatResult, run, CLIRunOptions } from '../src/cli';

// ============================================================
// parseArgs 测试
// ============================================================
describe('Task 26: CLI - parseArgs', () => {
  it('无参数应返回help命令', () => {
    const result = parseArgs([]);
    expect(result.command).toBe('help');
  });

  it('--help 应返回help命令', () => {
    const result = parseArgs(['--help']);
    expect(result.command).toBe('help');
    expect(result.showHelp).toBe(true);
  });

  it('-h 应返回help命令', () => {
    const result = parseArgs(['-h']);
    expect(result.command).toBe('help');
    expect(result.showHelp).toBe(true);
  });

  it('help 子命令应返回help命令', () => {
    const result = parseArgs(['help']);
    expect(result.command).toBe('help');
  });

  it('repair --project <path> 应正确解析', () => {
    const result = parseArgs(['repair', '--project', '/tmp/myproject']);
    expect(result.command).toBe('repair');
    expect(result.projectPath).toBe('/tmp/myproject');
  });

  it('repair 缺少 --project 应返回unknown错误', () => {
    const result = parseArgs(['repair']);
    expect(result.command).toBe('unknown');
    expect(result.error).toBeDefined();
    expect(result.error).toContain('--project');
  });

  it('repair --project 后缺少值应返回unknown', () => {
    const result = parseArgs(['repair', '--project']);
    expect(result.command).toBe('unknown');
    expect(result.error).toBeDefined();
  });

  it('repair --test-output <file> 应正确解析', () => {
    const result = parseArgs(['repair', '--project', '/tmp/p', '--test-output', 'tests.txt']);
    expect(result.command).toBe('repair');
    expect(result.projectPath).toBe('/tmp/p');
    expect(result.testOutputPath).toBe('tests.txt');
  });

  it('repair --max-iterations <n> 应正确解析', () => {
    const result = parseArgs(['repair', '--project', '/tmp/p', '--max-iterations', '5']);
    expect(result.command).toBe('repair');
    expect(result.maxIterations).toBe(5);
  });

  it('repair --max-iterations 非数字应返回unknown', () => {
    const result = parseArgs(['repair', '--project', '/tmp/p', '--max-iterations', 'abc']);
    expect(result.command).toBe('unknown');
    expect(result.error).toContain('max-iterations');
  });

  it('repair --timeout <n> 应正确解析', () => {
    const result = parseArgs(['repair', '--project', '/tmp/p', '--timeout', '60000']);
    expect(result.command).toBe('repair');
    expect(result.timeoutMs).toBe(60000);
  });

  it('setup 应正确解析', () => {
    const result = parseArgs(['setup']);
    expect(result.command).toBe('setup');
  });

  it('config status 应正确解析', () => {
    const result = parseArgs(['config', 'status']);
    expect(result.command).toBe('config');
    expect(result.subcommand).toBe('status');
  });

  it('config set-key 应正确解析', () => {
    const result = parseArgs(['config', 'set-key']);
    expect(result.command).toBe('config');
    expect(result.subcommand).toBe('set-key');
  });

  it('config clear-key 应正确解析', () => {
    const result = parseArgs(['config', 'clear-key']);
    expect(result.command).toBe('config');
    expect(result.subcommand).toBe('clear-key');
  });

  it('config 无子命令应返回unknown', () => {
    const result = parseArgs(['config']);
    expect(result.command).toBe('unknown');
    expect(result.error).toContain('config');
  });

  it('config 未知子命令应返回unknown', () => {
    const result = parseArgs(['config', 'unknown-cmd']);
    expect(result.command).toBe('unknown');
    expect(result.error).toContain('unknown-cmd');
  });

  it('未知命令应返回unknown', () => {
    const result = parseArgs(['foo']);
    expect(result.command).toBe('unknown');
    expect(result.error).toContain('foo');
  });
});

// ============================================================
// showHelp 测试
// ============================================================
describe('Task 26: CLI - showHelp', () => {
  it('应返回包含命令列表的帮助文本', () => {
    const help = showHelp();
    expect(help).toContain('coding-agent');
    expect(help).toContain('repair');
    expect(help).toContain('setup');
    expect(help).toContain('config');
    expect(help).toContain('--project');
    expect(help).toContain('--help');
  });

  it('应包含每个命令的说明', () => {
    const help = showHelp();
    expect(help).toContain('repair');
    expect(help).toContain('setup');
    expect(help).toContain('config status');
    expect(help).toContain('config set-key');
    expect(help).toContain('config clear-key');
  });
});

// ============================================================
// formatResult 测试
// ============================================================
describe('Task 26: CLI - formatResult', () => {
  it('成功结果应包含成功标识', () => {
    const result = {
      success: true,
      status: 'completed' as const,
      iterations: 3,
      taskId: 'task-123',
      actions: [],
    };
    const formatted = formatResult(result);
    expect(formatted).toContain('成功');
    expect(formatted).toContain('task-123');
    expect(formatted).toContain('3');
  });

  it('失败结果应包含失败标识', () => {
    const result = {
      success: false,
      status: 'max_iterations' as const,
      iterations: 10,
      taskId: 'task-456',
      actions: [],
      error: '达到最大迭代次数',
    };
    const formatted = formatResult(result);
    expect(formatted).toContain('失败');
    expect(formatted).toContain('task-456');
    expect(formatted).toContain('达到最大迭代次数');
  });

  it('应包含动作统计信息', () => {
    const result = {
      success: true,
      status: 'completed' as const,
      iterations: 5,
      taskId: 'task-789',
      actions: [
        { id: '1', taskId: 'task-789', type: 'read' as const, payload: {}, result: { success: true }, timestamp: new Date() },
        { id: '2', taskId: 'task-789', type: 'write' as const, payload: {}, result: { success: true }, timestamp: new Date() },
        { id: '3', taskId: 'task-789', type: 'test' as const, payload: {}, result: { success: true }, timestamp: new Date() },
      ],
    };
    const formatted = formatResult(result);
    expect(formatted).toContain('3');
    expect(formatted).toContain('read');
    expect(formatted).toContain('write');
    expect(formatted).toContain('test');
  });

  it('timeout 状态应包含超时信息', () => {
    const result = {
      success: false,
      status: 'timeout' as const,
      iterations: 2,
      taskId: 'task-111',
      actions: [],
      error: '主循环超时',
    };
    const formatted = formatResult(result);
    expect(formatted).toContain('超时');
  });

  it('user_rejected 状态应包含拒绝信息', () => {
    const result = {
      success: false,
      status: 'user_rejected' as const,
      iterations: 1,
      taskId: 'task-222',
      actions: [],
      error: '用户拒绝审批',
    };
    const formatted = formatResult(result);
    expect(formatted).toContain('拒绝');
  });
});

// ============================================================
// run 测试
// ============================================================
describe('Task 26: CLI - run', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;

  function createTestProject(baseDir: string): string {
    const dir = path.join(baseDir, 'project');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } })
    );
    fs.writeFileSync(
      path.join(dir, 'test.js'),
      'console.log("All tests passed"); process.exit(0);'
    );
    fs.writeFileSync(
      path.join(dir, 'src', 'app.js'),
      'module.exports = { value: 42 };'
    );
    return dir;
  }

  function createMockLLM(): LLMProvider {
    return {
      chat: async (_messages: LLMMessage[]): Promise<LLMResponse> => {
        return { role: 'assistant', content: JSON.stringify({ action: 'test' }) };
      },
    };
  }

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-test-'));
    projectDir = createTestProject(testDir);
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('无参数应显示帮助并返回退出码0', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: (s: string) => { errors.push(s); } },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: (opts: any) => createAgent(opts),
    };

    const exitCode = await run([], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('coding-agent');
  });

  it('--help 应显示帮助并返回退出码0', async () => {
    const output: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
    };

    const exitCode = await run(['--help'], opts);
    expect(exitCode).toBe(0);
    expect(output.join('')).toContain('coding-agent');
  });

  it('未知命令应返回退出码1并输出错误', async () => {
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: () => {} },
      stderr: { write: (s: string) => { errors.push(s); } },
    };

    const exitCode = await run(['unknown-command'], opts);
    expect(exitCode).toBe(1);
    const allErrors = errors.join('');
    expect(allErrors).toContain('unknown-command');
  });

  it('repair 缺少 --project 应返回退出码1', async () => {
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: () => {} },
      stderr: { write: (s: string) => { errors.push(s); } },
    };

    const exitCode = await run(['repair'], opts);
    expect(exitCode).toBe(1);
    expect(errors.join('')).toContain('--project');
  });

  it('repair 应执行修复并输出结果', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: (s: string) => { errors.push(s); } },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: (opts: any) => createAgent(opts),
    };

    const exitCode = await run(['repair', '--project', projectDir], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('成功');
  });

  it('repair 失败应返回退出码1', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: (s: string) => { errors.push(s); } },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: () => ({
        async run() {
          return {
            success: false,
            status: 'max_iterations' as const,
            iterations: 10,
            taskId: 'task-fail',
            actions: [],
            error: '达到最大迭代次数',
          };
        },
      }),
    };

    const exitCode = await run(['repair', '--project', projectDir], opts);
    expect(exitCode).toBe(1);
    const allOutput = output.join('');
    expect(allOutput).toContain('失败');
  });

  it('repair 应接受 --test-output 参数', async () => {
    const testOutputPath = path.join(testDir, 'failures.txt');
    fs.writeFileSync(testOutputPath, 'FAIL: test failed');

    const capturedArgs: any[] = [];
    const output: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: (opts: any) => {
        capturedArgs.push(opts);
        return {
          async run() {
            return {
              success: true,
              status: 'completed' as const,
              iterations: 1,
              taskId: 'task-1',
              actions: [],
            };
          },
        };
      },
    };

    const exitCode = await run(
      ['repair', '--project', projectDir, '--test-output', testOutputPath],
      opts
    );
    expect(exitCode).toBe(0);
    expect(capturedArgs.length).toBe(1);
    expect(capturedArgs[0].failingTestOutput).toContain('FAIL: test failed');
  });

  it('repair --test-output 文件不存在应返回退出码1', async () => {
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: () => {} },
      stderr: { write: (s: string) => { errors.push(s); } },
    };

    const exitCode = await run(
      ['repair', '--project', projectDir, '--test-output', '/nonexistent/file.txt'],
      opts
    );
    expect(exitCode).toBe(1);
    expect(errors.join('')).toContain('不存在');
  });

  it('repair 应接受 --max-iterations 参数', async () => {
    const capturedArgs: any[] = [];
    const output: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: (opts: any) => {
        capturedArgs.push(opts);
        return {
          async run() {
            return {
              success: true,
              status: 'completed' as const,
              iterations: 1,
              taskId: 'task-1',
              actions: [],
            };
          },
        };
      },
    };

    await run(['repair', '--project', projectDir, '--max-iterations', '5'], opts);
    expect(capturedArgs[0].maxIterations).toBe(5);
  });

  it('repair 应接受 --timeout 参数', async () => {
    const capturedArgs: any[] = [];
    const output: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createLLMProvider: () => createMockLLM(),
      createGovernanceEngine: () => createGovernanceEngine(),
      createMemorySystem: () => createMemorySystem(),
      createAgent: (opts: any) => {
        capturedArgs.push(opts);
        return {
          async run() {
            return {
              success: true,
              status: 'completed' as const,
              iterations: 1,
              taskId: 'task-1',
              actions: [],
            };
          },
        };
      },
    };

    await run(['repair', '--project', projectDir, '--timeout', '120000'], opts);
    expect(capturedArgs[0].timeoutMs).toBe(120000);
  });

  it('repair --max-iterations 非数字应返回退出码1', async () => {
    const errors: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: () => {} },
      stderr: { write: (s: string) => { errors.push(s); } },
    };

    const exitCode = await run(
      ['repair', '--project', projectDir, '--max-iterations', 'not-a-number'],
      opts
    );
    expect(exitCode).toBe(1);
    expect(errors.join('')).toContain('max-iterations');
  });

  it('setup 命令应显示配置提示', async () => {
    const output: string[] = [];
    const storageDir = path.join(testDir, '.coding-agent');
    const ms = createMemorySystem({ storageDir });
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createMemorySystem: () => ms,
      promptFn: async () => 'sk-test-setup',
    };

    const exitCode = await run(['setup'], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('API Key');
    expect(allOutput).toContain('.coding-agent');
  });

  it('config status 应显示配置状态', async () => {
    const output: string[] = [];
    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createMemorySystem: () => {
        const ms = createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') });
        return ms;
      },
    };

    const exitCode = await run(['config', 'status'], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('配置');
  });

  it('config clear-key 应清除密钥', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const storageDir = path.join(testDir, '.coding-agent');
    const ms = createMemorySystem({ storageDir });
    const envPath = path.join(storageDir, '.env');
    fs.mkdirSync(storageDir, { recursive: true });
    fs.writeFileSync(envPath, 'CODING_AGENT_API_KEY=sk-test-key\n', { mode: 0o600 });

    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: (s: string) => { errors.push(s); } },
      createMemorySystem: () => ms,
      homeDir: testDir,
    };

    const exitCode = await run(['config', 'clear-key'], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('已清除');

    expect(fs.existsSync(envPath)).toBe(false);
  });

  it('config set-key 应设置密钥（模拟输入）', async () => {
    const output: string[] = [];
    const storageDir = path.join(testDir, '.coding-agent');
    const ms = createMemorySystem({ storageDir });

    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createMemorySystem: () => ms,
      promptFn: async () => 'sk-my-new-key',
      homeDir: testDir,
    };

    const exitCode = await run(['config', 'set-key'], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('已保存');

    const envPath = path.join(storageDir, '.env');
    expect(fs.existsSync(envPath)).toBe(true);
    const content = fs.readFileSync(envPath, 'utf-8');
    expect(content).toContain('CODING_AGENT_API_KEY=sk-my-new-key');
  });

  it('setup 应设置API Key（模拟输入）', async () => {
    const output: string[] = [];
    const storageDir = path.join(testDir, '.coding-agent');
    const ms = createMemorySystem({ storageDir });

    const opts: CLIRunOptions = {
      stdout: { write: (s: string) => { output.push(s); } },
      stderr: { write: () => {} },
      createMemorySystem: () => ms,
      promptFn: async () => 'sk-setup-key',
      homeDir: testDir,
    };

    const exitCode = await run(['setup'], opts);
    expect(exitCode).toBe(0);
    const allOutput = output.join('');
    expect(allOutput).toContain('配置完成');

    const envPath = path.join(storageDir, '.env');
    expect(fs.existsSync(envPath)).toBe(true);
    const content = fs.readFileSync(envPath, 'utf-8');
    expect(content).toContain('CODING_AGENT_API_KEY=sk-setup-key');
  });
});