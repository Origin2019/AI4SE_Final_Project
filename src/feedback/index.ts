export {
  executeTests,
  TestExecutorOptions,
  TestExecutorResult,
  ExecutionResult,
} from './testExecutor';

export {
  parseTestOutput,
  formatFeedback,
  detectFramework,
  ParsedTestResult,
  ParsedTestSuite,
  ParsedTestCase,
  TestSummary,
  FeedbackReport,
  ParseOptions,
} from './resultParser';

import { executeTests, TestExecutorOptions, TestExecutorResult } from './testExecutor';
import { parseTestOutput, formatFeedback, ParsedTestResult, FeedbackReport } from './resultParser';

export interface FeedbackOptions {
  projectPath: string;
  command?: string;
  buildCommand?: string;
  timeout?: number;
  buildTimeout?: number;
  maxOutputSize?: number;
  framework?: string;
}

export interface FeedbackResult {
  success: boolean;
  executorResult: TestExecutorResult;
  parsedResult: ParsedTestResult;
  feedback: FeedbackReport;
}

export async function runFeedbackLoop(
  options: FeedbackOptions
): Promise<FeedbackResult> {
  const {
    projectPath,
    command,
    buildCommand,
    timeout,
    buildTimeout,
    maxOutputSize,
    framework,
  } = options;

  const executorOptions: TestExecutorOptions = {
    projectPath,
    ...(command !== undefined ? { command } : {}),
    ...(buildCommand !== undefined ? { buildCommand } : {}),
    ...(timeout !== undefined ? { timeout } : {}),
    ...(buildTimeout !== undefined ? { buildTimeout } : {}),
    ...(maxOutputSize !== undefined ? { maxOutputSize } : {}),
  };

  const executorResult = await executeTests(executorOptions);

  const stdout = executorResult.stdout || '';
  const stderr = executorResult.stderr;

  const parsedResult = parseTestOutput(stdout, {
    ...(framework !== undefined ? { framework } : {}),
    exitCode: executorResult.exitCode,
    ...(stderr ? { stderr } : {}),
  });

  const feedback = formatFeedback(parsedResult);

  return {
    success: executorResult.success,
    executorResult,
    parsedResult,
    feedback,
  };
}