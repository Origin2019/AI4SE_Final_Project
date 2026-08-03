export { parseAction, ParsedAction, ActionParseResult } from './actionParser';
export { runMainLoop, MainLoopOptions, MainLoopResult, MainLoopStatus, LoopEvent } from './mainLoop';

import { LLMProvider } from '../llm';
import { GovernanceEngine } from '../governance';
import { MemorySystem } from '../memory';
import { runMainLoop, MainLoopResult, LoopEvent } from './mainLoop';

export interface AgentSystemOptions {
  llmProvider: LLMProvider;
  governanceEngine: GovernanceEngine;
  memorySystem: MemorySystem;
  projectPath: string;
  failingTestOutput: string;
  maxIterations?: number;
  taskDescription?: string;
  timeoutMs?: number;
  testCommand?: string;
  onEvent?: (event: LoopEvent) => void;
}

export interface AgentSystem {
  run(): Promise<MainLoopResult>;
}

export function createAgent(options: AgentSystemOptions): AgentSystem {
  return {
    async run(): Promise<MainLoopResult> {
      return runMainLoop({
        llmProvider: options.llmProvider,
        governanceEngine: options.governanceEngine,
        memorySystem: options.memorySystem,
        projectPath: options.projectPath,
        failingTestOutput: options.failingTestOutput,
        maxIterations: options.maxIterations,
        taskDescription: options.taskDescription,
        timeoutMs: options.timeoutMs,
        testCommand: options.testCommand,
        onEvent: options.onEvent,
      });
    },
  };
}