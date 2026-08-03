import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createAgent } from '../src/agent';
import { LoopEvent } from '../src/agent/mainLoop';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine } from '../src/governance';
import { createMemorySystem } from '../src/memory';

describe('Task 33: createAgent onEvent passthrough', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-event-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'),
      JSON.stringify({ name: 'p', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(projectDir, 'test.js'),
      'console.log("ok"); process.exit(0);');
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('createAgent 应把 onEvent 转发给 runMainLoop', async () => {
    const events: LoopEvent[] = [];
    let callIndex = 0;
    const llmProvider: LLMProvider = {
      chat: async (_m: LLMMessage[]): Promise<LLMResponse> => {
        callIndex++;
        const content = callIndex === 1
          ? JSON.stringify({ action: 'test' })
          : JSON.stringify({ action: 'finish', reason: 'done' });
        return { role: 'assistant', content };
      },
    };
    const agent = createAgent({
      llmProvider,
      governanceEngine: createGovernanceEngine(),
      memorySystem: createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') }),
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    const result = await agent.run();

    expect(result.success).toBe(true);
    const types = events.map((e) => e.type);
    expect(types[0]).toBe('started');
    expect(types[types.length - 1]).toBe('completed');
  });

  it('不传 onEvent 时 createAgent 行为不变', async () => {
    const agent = createAgent({
      llmProvider: {
        chat: async (): Promise<LLMResponse> => ({ role: 'assistant', content: JSON.stringify({ action: 'test' }) }),
      },
      governanceEngine: createGovernanceEngine(),
      memorySystem: createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') }),
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      testCommand: 'node test.js',
    });
    const result = await agent.run();
    expect(result.success).toBe(true);
  });
});