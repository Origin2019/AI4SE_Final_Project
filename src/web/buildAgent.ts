import * as path from 'path';
import { createSandbox } from './sandbox';
import { ApprovalWaiter, createApprovalWaiterPromptFn } from './approvalWaiter';
import { TaskExecutor } from './taskManager';
import { createAgent } from '../agent';
import { createLLMProvider, LLMProvider } from '../llm';
import { createGovernanceEngine } from '../governance';
import { createMemorySystem } from '../memory';
import { runTests } from '../tools/runTests';
import { createDemoMockLLM } from './demoMock';

export interface BuildAgentOptions {
  templatesRoot: string;
  workRoot?: string;
  waiter: ApprovalWaiter;
  llmProvider?: LLMProvider;
  acquireFailingTestOutput?: (sandboxPath: string) => Promise<string>;
  hitlTimeoutMs?: number;
  testCommand?: string;
  maxIterations?: number;
}

async function defaultAcquireFailingTestOutput(sandboxPath: string): Promise<string> {
  const result = await runTests({ projectPath: sandboxPath });
  return (result.stdout || result.stderr || 'no test output').trim();
}

export function createTaskExecutor(options: BuildAgentOptions): TaskExecutor {
  return async (taskId, projectId, ctx) => {
    const templateDir = path.join(options.templatesRoot, projectId);
    const sandbox = await createSandbox(templateDir, options.workRoot);
    try {
      const acquire = options.acquireFailingTestOutput ?? defaultAcquireFailingTestOutput;
      const failingTestOutput = await acquire(sandbox.path);

      const llmProvider =
        options.llmProvider ??
        (process.env.CODING_AGENT_API_KEY
          ? createLLMProvider({ type: 'openai', openai: { apiKey: process.env.CODING_AGENT_API_KEY } })
          : createDemoMockLLM(projectId));

      const governanceEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: createApprovalWaiterPromptFn(options.waiter, {
            taskId,
            emit: (e) => ctx.pushEvent(e),
            timeoutMs: options.hitlTimeoutMs ?? 30000,
          }),
          timeoutMs: options.hitlTimeoutMs ?? 30000,
        },
      });

      const memorySystem = createMemorySystem({
        storageDir: path.join(sandbox.path, '.coding-agent'),
      });

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: sandbox.path,
        failingTestOutput,
        onEvent: (e) => ctx.pushEvent(e),
        testCommand: options.testCommand,
        maxIterations: options.maxIterations,
      });

      return await agent.run();
    } finally {
      await sandbox.cleanup();
    }
  };
}