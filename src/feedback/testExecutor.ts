import { exec } from 'child_process';

export interface ExecutionResult {
  success: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
  timedOut: boolean;
}

export interface TestExecutorResult {
  success: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
  timedOut: boolean;
  buildResult?: ExecutionResult;
}

export interface TestExecutorOptions {
  projectPath: string;
  command?: string;
  buildCommand?: string;
  timeout?: number;
  buildTimeout?: number;
  maxOutputSize?: number;
}

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX_OUTPUT_SIZE = 1024 * 1024;
const DEFAULT_COMMAND = 'npm test';

function executeCommand(
  command: string,
  projectPath: string,
  timeout: number,
  maxOutputSize: number
): Promise<ExecutionResult> {
  return new Promise((resolve) => {
    const child = exec(command, {
      cwd: projectPath,
      maxBuffer: maxOutputSize,
      timeout,
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    let killed = false;

    child.stdout?.on('data', (data: string) => {
      stdout += data;
    });

    child.stderr?.on('data', (data: string) => {
      stderr += data;
    });

    child.on('error', (err: Error & { killed?: boolean }) => {
      if (settled) return;

      if (err.killed) {
        killed = true;
        return;
      }

      settled = true;
      resolve({
        success: false,
        error: err.message,
        stdout,
        stderr,
        exitCode: undefined,
        timedOut: false,
      });
    });

    child.on('close', (code: number | null, signal: string | null) => {
      if (settled) return;
      settled = true;

      if (killed || signal) {
        resolve({
          success: false,
          error: `Command timed out after ${timeout}ms`,
          stdout,
          stderr,
          exitCode: code ?? undefined,
          timedOut: true,
        });
        return;
      }

      const exitCode = code ?? 1;
      resolve({
        success: exitCode === 0,
        stdout,
        stderr,
        exitCode,
        timedOut: false,
        ...(exitCode !== 0
          ? { error: `Command exited with code ${exitCode}` }
          : {}),
      });
    });
  });
}

export async function executeTests(
  options: TestExecutorOptions
): Promise<TestExecutorResult> {
  const {
    projectPath,
    command = DEFAULT_COMMAND,
    buildCommand,
    timeout = DEFAULT_TIMEOUT,
    buildTimeout = timeout,
    maxOutputSize = DEFAULT_MAX_OUTPUT_SIZE,
  } = options;

  if (!command || command.trim().length === 0) {
    return {
      success: false,
      error: 'Command cannot be empty',
      timedOut: false,
    };
  }

  if (buildCommand && buildCommand.trim().length > 0) {
    const buildResult = await executeCommand(
      buildCommand,
      projectPath,
      buildTimeout,
      maxOutputSize
    );

    if (!buildResult.success) {
      return {
        success: false,
        error: `Build failed: ${buildResult.error || 'build command failed'}`,
        timedOut: false,
        buildResult,
      };
    }

    const testResult = await executeCommand(
      command,
      projectPath,
      timeout,
      maxOutputSize
    );

    return {
      ...testResult,
      buildResult,
    };
  }

  return executeCommand(command, projectPath, timeout, maxOutputSize);
}