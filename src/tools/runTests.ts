import { exec } from 'child_process';

export interface TestResult {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  duration?: number;
  errorMessage?: string;
}

export interface TestSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface RunTestsResult {
  success: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  testResults?: TestResult[];
  error?: string;
  timedOut: boolean;
  summary?: TestSummary;
}

export interface RunTestsOptions {
  projectPath: string;
  command?: string;
  timeout?: number;
  maxOutputSize?: number;
}

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX_OUTPUT_SIZE = 1024 * 1024;
const DEFAULT_COMMAND = 'npm test';

function parseTestOutput(stdout: string): {
  summary: TestSummary;
  testResults: TestResult[];
} {
  const testResults: TestResult[] = [];
  const summary: TestSummary = { total: 0, passed: 0, failed: 0, skipped: 0 };

  const lines = stdout.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    const passMatch = trimmed.match(/^PASS\s+(.+)/i);
    if (passMatch) {
      testResults.push({ name: passMatch[1].trim(), status: 'passed' });
      continue;
    }

    const failMatch = trimmed.match(/^FAIL\s+(.+)/i);
    if (failMatch) {
      testResults.push({ name: failMatch[1].trim(), status: 'failed' });
      continue;
    }

    const skipMatch = trimmed.match(/^SKIP\s+(.+)/i);
    if (skipMatch) {
      testResults.push({ name: skipMatch[1].trim(), status: 'skipped' });
      continue;
    }

    const summaryMatch = trimmed.match(
      /Tests?:\s*(\d+)\s+passed,\s*(\d+)\s+failed(?:,\s*(\d+)\s+skipped)?(?:,\s*(\d+)\s+total)?/
    );
    if (summaryMatch) {
      summary.passed = parseInt(summaryMatch[1], 10);
      summary.failed = parseInt(summaryMatch[2], 10);
      summary.skipped = summaryMatch[3] ? parseInt(summaryMatch[3], 10) : 0;
      summary.total = summaryMatch[4] ? parseInt(summaryMatch[4], 10) : 0;
      continue;
    }

    const altSummaryMatch = trimmed.match(
      /Tests?:\s*(\d+)\s+failed,\s*(\d+)\s+total/
    );
    if (altSummaryMatch) {
      summary.failed = parseInt(altSummaryMatch[1], 10);
      summary.total = parseInt(altSummaryMatch[2], 10);
      continue;
    }

    const altPassedMatch = trimmed.match(
      /Tests?:\s*(\d+)\s+passed,\s*(\d+)\s+total/
    );
    if (altPassedMatch) {
      summary.passed = parseInt(altPassedMatch[1], 10);
      summary.total = parseInt(altPassedMatch[2], 10);
      continue;
    }
  }

  return { summary, testResults };
}

export async function runTests(
  options: RunTestsOptions
): Promise<RunTestsResult> {
  const {
    projectPath,
    command = DEFAULT_COMMAND,
    timeout = DEFAULT_TIMEOUT,
    maxOutputSize = DEFAULT_MAX_OUTPUT_SIZE,
  } = options;

  if (!command || command.trim().length === 0) {
    return {
      success: false,
      error: 'Command cannot be empty',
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
      const parsed = parseTestOutput(stdout);
      resolve({
        success: exitCode === 0,
        stdout,
        stderr,
        exitCode,
        timedOut: false,
        summary: parsed.summary,
        testResults: parsed.testResults,
        ...(exitCode !== 0
          ? { error: `Tests failed with exit code ${exitCode}` }
          : {}),
      });
    });
  });
}