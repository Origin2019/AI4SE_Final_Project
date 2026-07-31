import { TestExecutorResult } from './testExecutor';

export interface ParsedTestCase {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  duration?: number;
  errorMessage?: string;
  filePath?: string;
}

export interface ParsedTestSuite {
  name: string;
  status: 'passed' | 'failed';
  testCases: ParsedTestCase[];
  duration?: number;
  errorMessage?: string;
}

export interface TestSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface ParsedTestResult {
  success: boolean;
  summary: TestSummary;
  suites: ParsedTestSuite[];
  rawOutput: string;
  framework?: string;
  exitCode?: number;
}

export interface FeedbackReport {
  summary: string;
  details: string;
  passed: boolean;
  testCount: number;
  failedCount: number;
  errors: ParsedTestCase[];
  rawOutput: string;
}

export interface ParseOptions {
  framework?: string;
  exitCode?: number;
  stderr?: string;
}

function parseDuration(text: string): number | undefined {
  const match = text.match(/\((\d+)\s*ms\)/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return undefined;
}

function stripDuration(name: string): string {
  return name.replace(/\s*\(\d+\s*ms\)\s*$/, '').trim();
}

function findErrorForTest(
  testName: string,
  errors: Map<string, string>
): string | undefined {
  const cleanName = stripDuration(testName);

  if (errors.has(cleanName)) {
    return errors.get(cleanName)!;
  }

  for (const [key, value] of errors) {
    if (key.includes(cleanName)) {
      return value;
    }
  }

  return undefined;
}

function parseSuiteErrorBlocks(lines: string[]): Map<string, string> {
  const errors = new Map<string, string>();
  let currentName = '';
  let currentErrorLines: string[] = [];
  let inError = false;

  for (const line of lines) {
    const trimmed = line.trim();

    const errorHeaderMatch = trimmed.match(/^●\s+(.+)/);
    if (errorHeaderMatch) {
      if (currentName && currentErrorLines.length > 0) {
        errors.set(currentName, currentErrorLines.join('\n').trim());
      }
      currentName = errorHeaderMatch[1].trim();
      currentErrorLines = [];
      inError = true;
      continue;
    }

    if (inError) {
      if (trimmed === '') {
        if (currentErrorLines.length > 0) {
          currentErrorLines.push('');
        }
        continue;
      }
      if (trimmed.startsWith('● ')) {
        if (currentName && currentErrorLines.length > 0) {
          errors.set(currentName, currentErrorLines.join('\n').trim());
        }
        const newMatch = trimmed.match(/^●\s+(.+)/);
        currentName = newMatch ? newMatch[1].trim() : '';
        currentErrorLines = [];
        continue;
      }
      currentErrorLines.push(line);
    }
  }

  if (currentName && currentErrorLines.length > 0) {
    errors.set(currentName, currentErrorLines.join('\n').trim());
  }

  return errors;
}

function parseSuiteTestCases(
  suiteLines: string[],
  errors: Map<string, string>
): ParsedTestCase[] {
  const cases: ParsedTestCase[] = [];
  const caseNames = new Set<string>();

  for (const line of suiteLines) {
    const trimmed = line.trim();

    const passMatch = trimmed.match(/^√\s+(.+)/);
    if (passMatch) {
      const name = passMatch[1].trim();
      caseNames.add(name);
      cases.push({
        name,
        status: 'passed',
        duration: parseDuration(name),
      });
      continue;
    }

    const failMatch = trimmed.match(/^[×✕]\s+(.+)/);
    if (failMatch) {
      const name = failMatch[1].trim();
      caseNames.add(name);
      const errorMessage = findErrorForTest(name, errors);
      cases.push({
        name,
        status: 'failed',
        duration: parseDuration(name),
        errorMessage,
      });
      continue;
    }

    const skipMatch = trimmed.match(/^○\s+(.+)/);
    if (skipMatch) {
      const name = skipMatch[1].trim();
      caseNames.add(name);
      cases.push({
        name,
        status: 'skipped',
        duration: parseDuration(name),
      });
      continue;
    }
  }

  for (const [errorName, errorMessage] of errors) {
    if (errorName.toLowerCase().includes('test suite failed to run')) {
      continue;
    }
    const isKnown = [...caseNames].some(
      (cn) => stripDuration(cn) === errorName || errorName.includes(stripDuration(cn))
    );
    if (!isKnown) {
      cases.push({
        name: errorName,
        status: 'failed',
        errorMessage,
      });
    }
  }

  return cases;
}

function parseSummaryLine(line: string): TestSummary {
  const summary: TestSummary = { total: 0, passed: 0, failed: 0, skipped: 0 };

  const summaryMatch = line.match(
    /Tests?:\s*(\d+)\s+failed,\s*(\d+)\s+passed,\s*(\d+)\s+skipped,\s*(\d+)\s+total/
  );
  if (summaryMatch) {
    summary.failed = parseInt(summaryMatch[1], 10);
    summary.passed = parseInt(summaryMatch[2], 10);
    summary.skipped = parseInt(summaryMatch[3], 10);
    summary.total = parseInt(summaryMatch[4], 10);
    return summary;
  }

  const fullMatch = line.match(
    /Tests?:\s*(\d+)\s+passed,\s*(\d+)\s+failed,\s*(\d+)\s+skipped,\s*(\d+)\s+total/
  );
  if (fullMatch) {
    summary.passed = parseInt(fullMatch[1], 10);
    summary.failed = parseInt(fullMatch[2], 10);
    summary.skipped = parseInt(fullMatch[3], 10);
    summary.total = parseInt(fullMatch[4], 10);
    return summary;
  }

  const passedFailedMatch = line.match(
    /Tests?:\s*(\d+)\s+failed,\s*(\d+)\s+passed,\s*(\d+)\s+total/
  );
  if (passedFailedMatch) {
    summary.failed = parseInt(passedFailedMatch[1], 10);
    summary.passed = parseInt(passedFailedMatch[2], 10);
    summary.total = parseInt(passedFailedMatch[3], 10);
    return summary;
  }

  const simpleMatch = line.match(
    /Tests?:\s*(\d+)\s+failed,\s*(\d+)\s+total/
  );
  if (simpleMatch) {
    summary.failed = parseInt(simpleMatch[1], 10);
    summary.total = parseInt(simpleMatch[2], 10);
    summary.passed = summary.total - summary.failed;
    return summary;
  }

  const passTotalMatch = line.match(
    /Tests?:\s*(\d+)\s+passed,\s*(\d+)\s+total/
  );
  if (passTotalMatch) {
    summary.passed = parseInt(passTotalMatch[1], 10);
    summary.total = parseInt(passTotalMatch[2], 10);
    summary.failed = summary.total - summary.passed;
    return summary;
  }

  const skippedPassedMatch = line.match(
    /Tests?:\s*(\d+)\s+skipped,\s*(\d+)\s+passed,\s*(\d+)\s+total/
  );
  if (skippedPassedMatch) {
    summary.skipped = parseInt(skippedPassedMatch[1], 10);
    summary.passed = parseInt(skippedPassedMatch[2], 10);
    summary.total = parseInt(skippedPassedMatch[3], 10);
    return summary;
  }

  const altMatch = line.match(
    /Tests?:\s*(\d+)\s+passed,\s*(\d+)\s+failed(?:,\s*(\d+)\s+skipped)?/
  );
  if (altMatch) {
    summary.passed = parseInt(altMatch[1], 10);
    summary.failed = parseInt(altMatch[2], 10);
    summary.skipped = altMatch[3] ? parseInt(altMatch[3], 10) : 0;
    summary.total = summary.passed + summary.failed + summary.skipped;
    return summary;
  }

  return summary;
}

function parseTestSuiteBlocks(lines: string[]): ParsedTestSuite[] {
  const suites: ParsedTestSuite[] = [];
  let currentSuite: ParsedTestSuite | null = null;
  let currentSuiteLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    const suiteMatch = trimmed.match(/^(PASS|FAIL)\s+(.+)/);
    if (suiteMatch) {
      if (currentSuite) {
        const errors = parseSuiteErrorBlocks(currentSuiteLines);
        currentSuite.testCases = parseSuiteTestCases(currentSuiteLines, errors);
        suites.push(currentSuite);
      }

      currentSuite = {
        name: suiteMatch[2].trim(),
        status: suiteMatch[1] === 'PASS' ? 'passed' : 'failed',
        testCases: [],
      };
      currentSuiteLines = [];
      continue;
    }

    if (currentSuite) {
      currentSuiteLines.push(line);
    }
  }

  if (currentSuite) {
    const errors = parseSuiteErrorBlocks(currentSuiteLines);
    currentSuite.testCases = parseSuiteTestCases(currentSuiteLines, errors);
    suites.push(currentSuite);
  }

  return suites;
}

export function detectFramework(output: string): string | null {
  if (output.includes('Test Suites:') || output.includes('Tests:')) {
    return 'jest';
  }
  if (/^(PASS|FAIL)\s+/m.test(output)) {
    return 'jest';
  }
  return null;
}

export function parseTestOutput(
  stdout: string,
  options: ParseOptions = {}
): ParsedTestResult {
  const { framework: specifiedFramework, exitCode, stderr } = options;

  let rawOutput = stdout || '';
  if (stderr) {
    rawOutput = rawOutput + (rawOutput ? '\n' : '') + stderr;
  }

  const trimmedOutput = stdout.trim();
  if (!trimmedOutput) {
    return {
      success: false,
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      suites: [],
      rawOutput,
      framework: specifiedFramework || undefined,
      exitCode,
    };
  }

  const allLines = stdout.split('\n');

  const suites = parseTestSuiteBlocks(allLines);

  let summary: TestSummary = { total: 0, passed: 0, failed: 0, skipped: 0 };
  for (const line of allLines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('Tests:')) {
      const parsed = parseSummaryLine(trimmed);
      if (parsed.total > 0 || parsed.passed > 0 || parsed.failed > 0 || parsed.skipped > 0) {
        summary = parsed;
        break;
      }
    }
  }

  if (summary.total === 0 && summary.passed === 0 && summary.failed === 0 && summary.skipped === 0) {
    for (const suite of suites) {
      for (const tc of suite.testCases) {
        summary.total++;
        if (tc.status === 'passed') summary.passed++;
        if (tc.status === 'failed') summary.failed++;
        if (tc.status === 'skipped') summary.skipped++;
      }
    }
  }

  const detectedFramework = specifiedFramework || detectFramework(stdout);

  const hasFailedSuite = suites.some((s) => s.status === 'failed');
  const success = summary.failed === 0 && !hasFailedSuite && (exitCode === undefined || exitCode === 0);

  return {
    success,
    summary,
    suites,
    rawOutput,
    framework: detectedFramework || undefined,
    exitCode,
  };
}

export function formatFeedback(result: ParsedTestResult): FeedbackReport {
  const { summary, suites, rawOutput } = result;

  const errors: ParsedTestCase[] = [];
  for (const suite of suites) {
    for (const tc of suite.testCases) {
      if (tc.status === 'failed') {
        errors.push(tc);
      }
    }
  }

  if (summary.total === 0 && errors.length === 0) {
    return {
      summary: `Build failed — no tests executed`,
      details: rawOutput || 'No output',
      passed: false,
      testCount: 0,
      failedCount: 0,
      errors: [],
      rawOutput,
    };
  }

  const passed = summary.failed === 0 && errors.length === 0;

  const summaryText = passed
    ? `All ${summary.total} tests passed`
    : `${summary.failed} failed, ${summary.passed} passed, ${summary.total} total`;

  let details = '';
  if (errors.length > 0) {
    details = errors
      .map((e) => {
        const msg = e.errorMessage ? `\n      ${e.errorMessage.split('\n').join('\n      ')}` : '';
        return `  - ${e.name}${msg}`;
      })
      .join('\n');
  } else if (!passed) {
    details = rawOutput || 'No additional details';
  } else {
    details = `All ${summary.total} tests passed successfully.`;
  }

  return {
    summary: summaryText,
    details,
    passed,
    testCount: summary.total,
    failedCount: summary.failed,
    errors,
    rawOutput,
  };
}