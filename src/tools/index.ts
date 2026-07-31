export { readFile, ReadFileResult, ReadFileOptions } from './readFile';
export { writeFile, WriteFileResult, WriteFileOptions } from './writeFile';
export { runCommand, RunCommandResult, RunCommandOptions } from './runCommand';
export {
  runTests,
  RunTestsResult,
  TestResult,
  TestSummary,
  RunTestsOptions,
} from './runTests';

export interface ToolDispatchOptions {
  projectPath: string;
  timeout?: number;
  maxFileSize?: number;
  maxOutputSize?: number;
  backup?: boolean;
}

export interface ToolDispatchResult {
  success: boolean;
  actionType: string;
  result: Record<string, unknown>;
  error?: string;
}

function normalizeResult(
  actionType: string,
  result: Record<string, unknown>
): ToolDispatchResult {
  const success = result.success === true;
  return {
    success,
    actionType,
    result,
    ...(result.error ? { error: result.error as string } : {}),
  };
}

export async function dispatchTool(
  actionType: string,
  payload: Record<string, unknown>,
  options: ToolDispatchOptions
): Promise<ToolDispatchResult> {
  if (!actionType || actionType.trim().length === 0) {
    return {
      success: false,
      actionType: actionType || '(empty)',
      result: {},
      error: 'Missing or empty action type',
    };
  }

  const { projectPath, timeout, maxFileSize, maxOutputSize, backup } = options;

  switch (actionType) {
    case 'read': {
      const { readFile } = await import('./readFile');
      const filePath = payload.filePath as string;
      if (!filePath) {
        return {
          success: false,
          actionType: 'read',
          result: {},
          error: 'Missing filePath in payload',
        };
      }
      const readResult = await readFile(filePath, {
        projectPath,
        ...(maxFileSize !== undefined ? { maxFileSize } : {}),
      });
      return normalizeResult('read', readResult as unknown as Record<string, unknown>);
    }

    case 'write': {
      const { writeFile } = await import('./writeFile');
      const filePath = payload.filePath as string;
      const content = payload.content as string;
      if (!filePath) {
        return {
          success: false,
          actionType: 'write',
          result: {},
          error: 'Missing filePath in payload',
        };
      }
      if (content === undefined || content === null) {
        return {
          success: false,
          actionType: 'write',
          result: {},
          error: 'Missing content in payload',
        };
      }
      const writeResult = await writeFile(filePath, content, {
        projectPath,
        ...(maxFileSize !== undefined ? { maxFileSize } : {}),
        ...(backup !== undefined ? { backup } : {}),
      });
      return normalizeResult('write', writeResult as unknown as Record<string, unknown>);
    }

    case 'command': {
      const { runCommand } = await import('./runCommand');
      const command = payload.command as string;
      if (!command) {
        return {
          success: false,
          actionType: 'command',
          result: {},
          error: 'Missing command in payload',
        };
      }
      const cmdResult = await runCommand(command, {
        projectPath,
        ...(timeout !== undefined ? { timeout } : {}),
        ...(maxOutputSize !== undefined ? { maxOutputSize } : {}),
      });
      return normalizeResult('command', cmdResult as unknown as Record<string, unknown>);
    }

    case 'test': {
      const { runTests } = await import('./runTests');
      const command = payload.command as string | undefined;
      const testResult = await runTests({
        projectPath,
        ...(command ? { command } : {}),
        ...(timeout !== undefined ? { timeout } : {}),
        ...(maxOutputSize !== undefined ? { maxOutputSize } : {}),
      });
      return normalizeResult('test', testResult as unknown as Record<string, unknown>);
    }

    default:
      return {
        success: false,
        actionType,
        result: {},
        error: `Unknown action type: ${actionType}`,
      };
  }
}