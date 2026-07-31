import { exec } from 'child_process';

export interface RunCommandResult {
  success: boolean;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  error?: string;
  command: string;
  timedOut: boolean;
}

export interface RunCommandOptions {
  projectPath: string;
  timeout?: number;
  maxOutputSize?: number;
}

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX_OUTPUT_SIZE = 1024 * 1024;

export async function runCommand(
  command: string,
  options: RunCommandOptions
): Promise<RunCommandResult> {
  const {
    projectPath,
    timeout = DEFAULT_TIMEOUT,
    maxOutputSize = DEFAULT_MAX_OUTPUT_SIZE,
  } = options;

  if (!command || command.trim().length === 0) {
    return {
      success: false,
      error: 'Command cannot be empty',
      command: '',
      timedOut: false,
    };
  }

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
        command,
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
          command,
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
        command,
        timedOut: false,
        ...(exitCode !== 0 ? { error: `Command exited with code ${exitCode}` } : {}),
      });
    });
  });
}