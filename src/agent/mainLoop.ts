import { LLMProvider, LLMMessage } from '../llm';
import { GovernanceEngine } from '../governance';
import { MemorySystem } from '../memory';
import { parseAction } from './actionParser';
import { dispatchTool, ToolDispatchOptions } from '../tools';
import { runFeedbackLoop } from '../feedback';
import { RepairAction } from '../types';

export interface MainLoopOptions {
  projectPath: string;
  failingTestOutput: string;
  llmProvider: LLMProvider;
  governanceEngine: GovernanceEngine;
  memorySystem: MemorySystem;
  maxIterations?: number;
  taskDescription?: string;
  timeoutMs?: number;
  testCommand?: string;
}

export type MainLoopStatus =
  | 'completed'
  | 'failed'
  | 'max_iterations'
  | 'timeout'
  | 'user_rejected'
  | 'finish_action'
  | 'error';

export interface MainLoopResult {
  success: boolean;
  status: MainLoopStatus;
  iterations: number;
  taskId: string;
  actions: RepairAction[];
  error?: string;
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function buildSystemPrompt(options: MainLoopOptions): string {
  const { projectPath, failingTestOutput, taskDescription } = options;
  const lines: string[] = [
    'You are a coding agent tasked with fixing bugs in a software project.',
    '',
    `Project path: ${projectPath}`,
  ];
  if (taskDescription) {
    lines.push(`Task: ${taskDescription}`);
  }
  lines.push(
    '',
    'The following test failures need to be fixed:',
    failingTestOutput,
    '',
    'You can perform the following actions:',
    '- read: Read a file. Provide: {"action": "read", "filePath": "path/to/file"}',
    '- write: Write to a file. Provide: {"action": "write", "filePath": "path/to/file", "content": "file content"}',
    '- command: Run a command. Provide: {"action": "command", "command": "command to run"}',
    '- test: Run the test suite. Provide: {"action": "test", "command": "test command (optional)"}',
    '- finish: Finish the repair. Provide: {"action": "finish", "reason": "reason for finishing"}',
    '',
    'Respond with a JSON object containing the action to perform.',
  );
  return lines.join('\n');
}

export async function runMainLoop(options: MainLoopOptions): Promise<MainLoopResult> {
  const {
    projectPath,
    failingTestOutput,
    llmProvider,
    governanceEngine,
    memorySystem,
    maxIterations = 10,
    taskDescription,
    timeoutMs = 300000,
    testCommand,
  } = options;

  const taskId = `task-${generateId()}`;
  const actions: RepairAction[] = [];
  const startTime = Date.now();

  const systemPrompt = buildSystemPrompt(options);
  const messages: LLMMessage[] = [
    { role: 'system', content: systemPrompt },
  ];

  const retryLimiter = governanceEngine.getRetryLimiter();
  let iterations = 0;

  while (iterations < maxIterations) {
    if (Date.now() - startTime >= timeoutMs) {
      return {
        success: false,
        status: 'timeout',
        iterations,
        taskId,
        actions,
        error: `主循环超时 (${timeoutMs}ms)`,
      };
    }

    iterations++;

    let llmResponse: string;
    try {
      const response = await llmProvider.chat(messages);
      llmResponse = response.content;
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        status: 'error',
        iterations,
        taskId,
        actions,
        error: `LLM调用失败: ${errorMsg}`,
      };
    }

    const parseResult = parseAction(llmResponse, taskId);
    if (!parseResult.success || !parseResult.action) {
      messages.push({ role: 'assistant', content: llmResponse });
      messages.push({
        role: 'user',
        content: `Error parsing action: ${parseResult.error}. Please provide a valid JSON action.`,
      });
      continue;
    }

    const parsedAction = parseResult.action;

    if (parsedAction.type === 'finish') {
      try {
        const feedbackResult = await runFeedbackLoop({
          projectPath,
          ...(testCommand ? { command: testCommand } : {}),
        });
        const testsPassed = feedbackResult.success;
        return {
          success: testsPassed,
          status: testsPassed ? 'completed' : 'finish_action',
          iterations,
          taskId,
          actions,
          ...(testsPassed ? {} : { error: 'LLM返回finish但测试未通过' }),
        };
      } catch (error: unknown) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        return {
          success: false,
          status: 'finish_action',
          iterations,
          taskId,
          actions,
          error: `测试执行失败: ${errorMsg}`,
        };
      }
    }

    const govRequest = {
      actionType: parsedAction.type,
      ...(parsedAction.payload.command ? { command: parsedAction.payload.command as string } : {}),
      ...(parsedAction.payload.filePath ? { filePath: parsedAction.payload.filePath as string } : {}),
      description: `Agent action: ${parsedAction.type}`,
    };

    const govResult = await governanceEngine.checkAction(govRequest);

    if (govResult.blocked) {
      if (govResult.approvalResult && !govResult.approvalResult.approved) {
        return {
          success: false,
          status: 'user_rejected',
          iterations,
          taskId,
          actions,
          error: govResult.approvalResult.reason || '用户拒绝审批',
        };
      }

      const retryCheck = govResult.checks.find(
        (c) => c.checkName === 'retryLimit' && !c.passed
      );
      if (retryCheck) {
        return {
          success: false,
          status: 'max_iterations',
          iterations,
          taskId,
          actions,
          error: retryCheck.reason || '达到最大重试次数',
        };
      }

      const blockedReasons = govResult.checks
        .filter((c) => !c.passed)
        .map((c) => `${c.checkName}: ${c.reason || 'blocked'}`)
        .join('; ');

      messages.push({ role: 'assistant', content: llmResponse });
      messages.push({
        role: 'user',
        content: `Action blocked: ${blockedReasons}. Please try a different approach.`,
      });
      continue;
    }

    const toolOptions: ToolDispatchOptions = {
      projectPath,
    };

    const dispatchResult = await dispatchTool(
      parsedAction.type,
      parsedAction.payload,
      toolOptions
    );

    const repairAction: RepairAction = {
      id: `action-${generateId()}`,
      taskId,
      type: parsedAction.type as RepairAction['type'],
      payload: parsedAction.payload,
      result: dispatchResult.result,
      timestamp: new Date(),
    };
    actions.push(repairAction);

    retryLimiter.recordAttempt(
      dispatchResult.success ? undefined : dispatchResult.error || 'Action failed'
    );

    messages.push({ role: 'assistant', content: llmResponse });
    messages.push({
      role: 'user',
      content: `Tool result (${parsedAction.type}): ${JSON.stringify(dispatchResult.result)}`,
    });

    if (parsedAction.type === 'test' && dispatchResult.success) {
      return {
        success: true,
        status: 'completed',
        iterations,
        taskId,
        actions,
      };
    }
  }

  return {
    success: false,
    status: 'max_iterations',
    iterations,
    taskId,
    actions,
    error: `达到最大迭代次数 (${maxIterations})`,
  };
}