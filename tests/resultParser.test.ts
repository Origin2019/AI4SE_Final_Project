import {
  parseTestOutput,
  formatFeedback,
  detectFramework,
  ParsedTestResult,
  FeedbackReport,
} from '../src/feedback/resultParser';

describe('Task 15: Result Parser', () => {
  describe('parseTestOutput — Jest 成功输出', () => {
    const jestPassOutput = `
PASS src/__tests__/math.test.ts
  Math operations
    √ adds two numbers (3 ms)
    √ subtracts two numbers (1 ms)
    √ multiplies two numbers (2 ms)

Test Suites: 1 passed, 1 total
Tests:       3 passed, 3 total
Snapshots:   0 total
Time:        1.234 s
`.trim();

    it('应该解析成功状态', () => {
      const result = parseTestOutput(jestPassOutput);
      expect(result.success).toBe(true);
    });

    it('应该解析 summary 统计', () => {
      const result = parseTestOutput(jestPassOutput);
      expect(result.summary.total).toBe(3);
      expect(result.summary.passed).toBe(3);
      expect(result.summary.failed).toBe(0);
      expect(result.summary.skipped).toBe(0);
    });

    it('应该解析测试套件', () => {
      const result = parseTestOutput(jestPassOutput);
      expect(result.suites).toHaveLength(1);
      expect(result.suites[0].name).toContain('math.test.ts');
      expect(result.suites[0].status).toBe('passed');
    });

    it('应该解析测试用例', () => {
      const result = parseTestOutput(jestPassOutput);
      expect(result.suites[0].testCases).toHaveLength(3);
      expect(result.suites[0].testCases.every((tc) => tc.status === 'passed')).toBe(true);
    });
  });

  describe('parseTestOutput — Jest 失败输出', () => {
    const jestFailOutput = `
FAIL src/__tests__/math.test.ts
  Math operations
    × adds two numbers (5 ms)
    √ subtracts two numbers (2 ms)
    × multiplies two numbers (3 ms)

  ● Math operations › adds two numbers

    expect(received).toBe(expected)

    Expected: 5
    Received: 4

      3 | test('adds two numbers', () => {
      4 |   const result = add(2, 2);
    > 5 |   expect(result).toBe(5);
        |                  ^
      6 | });

  ● Math operations › multiplies two numbers

    expect(received).toBe(expected)

    Expected: 6
    Received: 0

      9 | test('multiplies two numbers', () => {
      10 |   const result = multiply(2, 3);
    > 11 |   expect(result).toBe(6);
         |                  ^
      12 | });

Test Suites: 1 failed, 1 total
Tests:       2 failed, 1 passed, 3 total
`.trim();

    it('应该解析失败状态', () => {
      const result = parseTestOutput(jestFailOutput);
      expect(result.success).toBe(false);
    });

    it('应该解析 summary 统计', () => {
      const result = parseTestOutput(jestFailOutput);
      expect(result.summary.total).toBe(3);
      expect(result.summary.passed).toBe(1);
      expect(result.summary.failed).toBe(2);
      expect(result.summary.skipped).toBe(0);
    });

    it('应该解析失败的测试用例', () => {
      const result = parseTestOutput(jestFailOutput);
      const failedCases = result.suites[0].testCases.filter((tc) => tc.status === 'failed');
      expect(failedCases).toHaveLength(2);
      expect(failedCases[0].name).toContain('adds two numbers');
      expect(failedCases[1].name).toContain('multiplies two numbers');
    });

    it('应该提取失败测试的错误信息', () => {
      const result = parseTestOutput(jestFailOutput);
      const failedCases = result.suites[0].testCases.filter((tc) => tc.status === 'failed');
      expect(failedCases[0].errorMessage).toBeDefined();
      expect(failedCases[0].errorMessage!).toContain('Expected: 5');
      expect(failedCases[1].errorMessage!).toContain('Expected: 6');
    });

    it('测试套件状态应为 failed', () => {
      const result = parseTestOutput(jestFailOutput);
      expect(result.suites[0].status).toBe('failed');
    });
  });

  describe('parseTestOutput — Jest 混合输出（多套件）', () => {
    const jestMixedOutput = `
PASS src/__tests__/add.test.ts
  Add
    √ positive numbers (2 ms)
    √ negative numbers (1 ms)

FAIL src/__tests__/subtract.test.ts
  Subtract
    √ positive numbers (1 ms)
    × negative numbers (3 ms)

  ● Subtract › negative numbers

    Expected: -1
    Received: 1

Test Suites: 1 failed, 1 passed, 2 total
Tests:       1 failed, 3 passed, 4 total
`.trim();

    it('应该解析多个测试套件', () => {
      const result = parseTestOutput(jestMixedOutput);
      expect(result.suites).toHaveLength(2);
    });

    it('第一个套件应为 passed', () => {
      const result = parseTestOutput(jestMixedOutput);
      expect(result.suites[0].name).toContain('add.test.ts');
      expect(result.suites[0].status).toBe('passed');
    });

    it('第二个套件应为 failed', () => {
      const result = parseTestOutput(jestMixedOutput);
      expect(result.suites[1].name).toContain('subtract.test.ts');
      expect(result.suites[1].status).toBe('failed');
    });

    it('应该正确解析混合的 summary', () => {
      const result = parseTestOutput(jestMixedOutput);
      expect(result.summary.total).toBe(4);
      expect(result.summary.passed).toBe(3);
      expect(result.summary.failed).toBe(1);
      expect(result.success).toBe(false);
    });
  });

  describe('parseTestOutput — 全部通过（多套件）', () => {
    const allPassOutput = `
PASS src/__tests__/a.test.ts
  A
    √ test a1 (1 ms)
    √ test a2 (2 ms)

PASS src/__tests__/b.test.ts
  B
    √ test b1 (1 ms)

Test Suites: 2 passed, 2 total
Tests:       3 passed, 3 total
`.trim();

    it('应该解析全部通过的测试', () => {
      const result = parseTestOutput(allPassOutput);
      expect(result.success).toBe(true);
      expect(result.summary.total).toBe(3);
      expect(result.summary.passed).toBe(3);
      expect(result.summary.failed).toBe(0);
      expect(result.suites).toHaveLength(2);
    });
  });

  describe('parseTestOutput — 全部失败', () => {
    const allFailOutput = `
FAIL src/__tests__/broken.test.ts
  Broken
    × test 1 (1 ms)
    × test 2 (2 ms)

  ● Broken › test 1

    Error: something went wrong

  ● Broken › test 2

    Error: another error

Test Suites: 1 failed, 1 total
Tests:       2 failed, 2 total
`.trim();

    it('应该解析全部失败的测试', () => {
      const result = parseTestOutput(allFailOutput);
      expect(result.success).toBe(false);
      expect(result.summary.total).toBe(2);
      expect(result.summary.passed).toBe(0);
      expect(result.summary.failed).toBe(2);
      expect(result.suites[0].status).toBe('failed');
    });
  });

  describe('parseTestOutput — 空输出', () => {
    it('应该处理空输出', () => {
      const result = parseTestOutput('');
      expect(result.success).toBe(false);
      expect(result.summary.total).toBe(0);
      expect(result.suites).toHaveLength(0);
      expect(result.rawOutput).toBe('');
    });

    it('应该处理只有空白的输出', () => {
      const result = parseTestOutput('   \n  \n   ');
      expect(result.success).toBe(false);
      expect(result.summary.total).toBe(0);
    });
  });

  describe('parseTestOutput — 测试执行崩溃', () => {
    const crashOutput = `
FAIL src/__tests__/crash.test.ts
  ● Test suite failed to run

    SyntaxError: Unexpected token

      1 | import { foo } from './foo';
      2 | const x = ;
        |           ^
      3 |

Test Suites: 1 failed, 1 total
Tests:       0 tests
`.trim();

    it('应该解析测试执行崩溃', () => {
      const result = parseTestOutput(crashOutput);
      expect(result.success).toBe(false);
      expect(result.suites[0].status).toBe('failed');
    });

    it('崩溃时 total 可能为 0', () => {
      const result = parseTestOutput(crashOutput);
      expect(result.summary.total).toBe(0);
    });
  });

  describe('parseTestOutput — 含退出码', () => {
    const outputWithCode = `
FAIL src/__tests__/fail.test.ts
  × failing test (1 ms)

  ● failing test

    Expected: true
    Received: false

Test Suites: 1 failed, 1 total
Tests:       1 failed, 1 total
`.trim();

    it('退出码传入时应该反映在结果中', () => {
      const result = parseTestOutput(outputWithCode, { exitCode: 1 });
      expect(result.exitCode).toBe(1);
      expect(result.success).toBe(false);
    });

    it('退出码为 0 但输出有失败', () => {
      const result = parseTestOutput(outputWithCode, { exitCode: 0 });
      expect(result.exitCode).toBe(0);
    });
  });

  describe('parseTestOutput — 仅 stderr 输出', () => {
    it('应该解析只有 stderr 的测试输出', () => {
      const result = parseTestOutput('', { stderr: 'Error: Cannot find module' });
      expect(result.success).toBe(false);
      expect(result.rawOutput).toContain('Error: Cannot find module');
    });
  });

  describe('parseTestOutput — 跳过测试', () => {
    const skippedOutput = `
PASS src/__tests__/skip.test.ts
  Test suite
    √ normal test (1 ms)
    ○ skipped test

Test Suites: 1 passed, 1 total
Tests:       1 skipped, 1 passed, 2 total
`.trim();

    it('应该解析跳过的测试', () => {
      const result = parseTestOutput(skippedOutput);
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.passed).toBe(1);
      expect(result.summary.total).toBe(2);
    });

    it('跳过的测试用例状态应为 skipped', () => {
      const result = parseTestOutput(skippedOutput);
      const skippedCases = result.suites[0].testCases.filter((tc) => tc.status === 'skipped');
      expect(skippedCases).toHaveLength(1);
      expect(skippedCases[0].name).toContain('skipped test');
    });
  });

  describe('parseTestOutput — 失败案例：无 summary 行的输出', () => {
    const noSummaryOutput = `
FAIL src/test.ts
  × some test
`.trim();

    it('应该处理没有 summary 行的输出', () => {
      const result = parseTestOutput(noSummaryOutput);
      expect(result.success).toBe(false);
      expect(result.suites).toHaveLength(1);
      expect(result.suites[0].status).toBe('failed');
    });
  });

  describe('parseTestOutput — 失败案例：错误详情紧邻测试名', () => {
    const compactErrorOutput = `
FAIL src/test.ts
  × testA (2 ms)

  ● testA

    Expected: 1
    Received: 2

  ● testB

    timeout

Test Suites: 1 failed, 1 total
Tests:       2 failed, 2 total
`.trim();

    it('错误信息应关联到正确的测试用例', () => {
      const result = parseTestOutput(compactErrorOutput);
      const failedCases = result.suites[0].testCases.filter((tc) => tc.status === 'failed');
      expect(failedCases).toHaveLength(2);
      expect(failedCases.find((tc) => tc.name.includes('testA'))?.errorMessage).toContain('Expected: 1');
      expect(failedCases.find((tc) => tc.name.includes('testB'))?.errorMessage).toContain('timeout');
    });
  });

  describe('parseTestOutput — 失败案例：危险输出（stack trace）', () => {
    const stackOutput = `
FAIL src/test.ts
  × error test

  ● error test

    TypeError: Cannot read property 'foo' of undefined
        at Object.<anonymous> (src/test.ts:5:10)
        at TestScheduler.scheduleTests (node_modules/@jest/core/build/TestScheduler.js:317:13)

Test Suites: 1 failed, 1 total
Tests:       1 failed, 1 total
`.trim();

    it('应该保留 stack trace 信息', () => {
      const result = parseTestOutput(stackOutput);
      const failedCase = result.suites[0].testCases[0];
      expect(failedCase.errorMessage).toContain('TypeError');
      expect(failedCase.errorMessage).toContain('src/test.ts:5:10');
    });
  });

  describe('detectFramework', () => {
    it('应该检测 Jest 框架', () => {
      const output = 'PASS src/test.ts\nTest Suites: 1 passed';
      expect(detectFramework(output)).toBe('jest');
    });

    it('应该检测 jest 中的 FAIL 模式', () => {
      const output = 'FAIL src/test.ts\nTest Suites: 1 failed';
      expect(detectFramework(output)).toBe('jest');
    });

    it('未知框架应该返回 null', () => {
      const output = 'Running tests...\nEverything is OK';
      expect(detectFramework(output)).toBeNull();
    });

    it('空输出应该返回 null', () => {
      expect(detectFramework('')).toBeNull();
    });
  });

  describe('formatFeedback — 全部通过', () => {
    const result: ParsedTestResult = {
      success: true,
      summary: { total: 5, passed: 5, failed: 0, skipped: 0 },
      suites: [
        {
          name: 'add.test.ts',
          status: 'passed',
          testCases: [
            { name: 'test1', status: 'passed' },
            { name: 'test2', status: 'passed' },
          ],
        },
        {
          name: 'sub.test.ts',
          status: 'passed',
          testCases: [
            { name: 'testA', status: 'passed' },
            { name: 'testB', status: 'passed' },
            { name: 'testC', status: 'passed' },
          ],
        },
      ],
      rawOutput: 'All tests passed',
      framework: 'jest',
    };

    it('应该报告通过', () => {
      const report = formatFeedback(result);
      expect(report.passed).toBe(true);
    });

    it('应该包含测试数量', () => {
      const report = formatFeedback(result);
      expect(report.testCount).toBe(5);
      expect(report.failedCount).toBe(0);
    });

    it('summary 应该包含成功信息', () => {
      const report = formatFeedback(result);
      expect(report.summary).toContain('5');
      expect(report.summary).toContain('passed');
    });

    it('应有空的 errors 列表', () => {
      const report = formatFeedback(result);
      expect(report.errors).toHaveLength(0);
    });
  });

  describe('formatFeedback — 有失败', () => {
    const result: ParsedTestResult = {
      success: false,
      summary: { total: 5, passed: 3, failed: 2, skipped: 0 },
      suites: [
        {
          name: 'math.test.ts',
          status: 'failed',
          testCases: [
            { name: 'adds numbers', status: 'passed', duration: 2 },
            {
              name: 'divides numbers',
              status: 'failed',
              errorMessage: 'Expected: 2\nReceived: Infinity',
              duration: 1,
            },
            {
              name: 'multiplies numbers',
              status: 'failed',
              errorMessage: 'Expected: 6\nReceived: 0',
              duration: 3,
            },
            { name: 'subtracts numbers', status: 'passed', duration: 1 },
            { name: 'power calculation', status: 'passed', duration: 2 },
          ],
        },
      ],
      rawOutput: 'FAIL math.test.ts\nTests: 2 failed, 3 passed, 5 total',
      framework: 'jest',
    };

    it('应该报告未通过', () => {
      const report = formatFeedback(result);
      expect(report.passed).toBe(false);
    });

    it('应该包含失败的测试数', () => {
      const report = formatFeedback(result);
      expect(report.failedCount).toBe(2);
      expect(report.testCount).toBe(5);
    });

    it('errors 应该包含所有失败用例', () => {
      const report = formatFeedback(result);
      expect(report.errors).toHaveLength(2);
      expect(report.errors[0].name).toBe('divides numbers');
      expect(report.errors[1].name).toBe('multiplies numbers');
    });

    it('每个 error 应该包含错误信息', () => {
      const report = formatFeedback(result);
      expect(report.errors[0].errorMessage).toContain('Expected: 2');
      expect(report.errors[1].errorMessage).toContain('Expected: 6');
    });

    it('summary 应该描述失败', () => {
      const report = formatFeedback(result);
      expect(report.summary).toContain('2 failed');
      expect(report.summary).toContain('5 total');
    });
  });

  describe('formatFeedback — 空结果', () => {
    const emptyResult: ParsedTestResult = {
      success: false,
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      suites: [],
      rawOutput: '',
    };

    it('应该报告测试未执行', () => {
      const report = formatFeedback(emptyResult);
      expect(report.passed).toBe(false);
      expect(report.testCount).toBe(0);
    });

    it('summary 应该提示无测试', () => {
      const report = formatFeedback(emptyResult);
      expect(report.summary).toContain('no tests');
    });
  });

  describe('formatFeedback — 测试执行错误', () => {
    const errorResult: ParsedTestResult = {
      success: false,
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      suites: [],
      rawOutput: 'SyntaxError: Unexpected token',
    };

    it('即使没有测试也应该报告失败', () => {
      const report = formatFeedback(errorResult);
      expect(report.passed).toBe(false);
    });

    it('details 应该包含原始输出', () => {
      const report = formatFeedback(errorResult);
      expect(report.rawOutput).toContain('SyntaxError');
    });
  });

  describe('formatFeedback — 失败案例：无 failed 测试但有错误', () => {
    const noFailedResult: ParsedTestResult = {
      success: false,
      summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      suites: [],
      rawOutput: 'Build failed',
    };

    it('构建失败应报告', () => {
      const report = formatFeedback(noFailedResult);
      expect(report.passed).toBe(false);
      expect(report.summary).toContain('Build failed');
    });
  });

  describe('parseTestOutput — 选项：framework 参数', () => {
    it('指定 framework 时应该设置', () => {
      const result = parseTestOutput('PASS test.ts\nTest Suites: 1 passed', { framework: 'jest' });
      expect(result.framework).toBe('jest');
    });

    it('不指定 framework 且可检测时应该自动检测', () => {
      const result = parseTestOutput('PASS test.ts\nTest Suites: 1 passed');
      expect(result.framework).toBe('jest');
    });
  });

  describe('parseTestOutput — 选项：stderr 合并', () => {
    it('stderr 应该合并到 rawOutput', () => {
      const result = parseTestOutput('stdout line', { stderr: 'stderr line' });
      expect(result.rawOutput).toContain('stdout line');
      expect(result.rawOutput).toContain('stderr line');
    });
  });

  describe('parseTestOutput — 边界情况：输出仅含 Test Suites 行', () => {
    const onlySuiteSummary = `
Test Suites: 2 passed, 2 total
Tests:       5 passed, 5 total
`.trim();

    it('仅含 summary 行时也应该解析', () => {
      const result = parseTestOutput(onlySuiteSummary);
      expect(result.summary.total).toBe(5);
      expect(result.summary.passed).toBe(5);
      expect(result.summary.failed).toBe(0);
    });
  });

  describe('parseTestOutput — 边界情况：部分测试名含特殊字符', () => {
    const specialNamesOutput = `
PASS src/__tests__/special.test.ts
  Special
    √ test with spaces (1 ms)
    √ test/with/slashes (2 ms)
    √ test.with.dots (1 ms)

Test Suites: 1 passed, 1 total
Tests:       3 passed, 3 total
`.trim();

    it('测试名含特殊字符时应正常解析', () => {
      const result = parseTestOutput(specialNamesOutput);
      expect(result.suites).toHaveLength(1);
      expect(result.suites[0].testCases).toHaveLength(3);
      expect(result.suites[0].testCases[0].name).toContain('test with spaces');
      expect(result.suites[0].testCases[1].name).toContain('test/with/slashes');
    });
  });

  describe('parseTestOutput — 边界情况：summary 行含 skipped 无 total', () => {
    const summaryNoTotal = 'Tests: 2 passed, 1 failed, 1 skipped';

    it('无 total 字段时由 parsed 字段计算', () => {
      const result = parseTestOutput(summaryNoTotal);
      expect(result.summary.passed).toBe(2);
      expect(result.summary.failed).toBe(1);
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.total).toBe(4);
    });
  });

  describe('parseTestOutput — 失败案例：summary 行格式异常', () => {
    const badSummary = 'Tests: ???';

    it('格式异常的 summary 行不应崩溃', () => {
      const result = parseTestOutput(badSummary);
      expect(result.summary.total).toBe(0);
    });
  });
});