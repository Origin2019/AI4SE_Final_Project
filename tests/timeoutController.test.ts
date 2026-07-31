import {
  createTimeoutController,
  TimeoutController,
  TimeoutControllerOptions,
  TimeoutExecutionResult,
} from '../src/governance/timeoutController';

describe('Task 12: Timeout Controller', () => {
  // ============================================================
  // TimeoutController 创建和初始化
  // ============================================================
  describe('TimeoutController 创建和初始化', () => {
    it('应该使用默认参数创建 TimeoutController', () => {
      const controller = createTimeoutController();
      expect(controller.getTimeoutMs()).toBe(30000);
    });

    it('应该使用自定义 timeoutMs 创建', () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      expect(controller.getTimeoutMs()).toBe(5000);
    });

    it('每次调用 createTimeoutController 应创建独立实例', () => {
      const c1 = createTimeoutController({ timeoutMs: 1000 });
      const c2 = createTimeoutController({ timeoutMs: 5000 });
      expect(c1.getTimeoutMs()).toBe(1000);
      expect(c2.getTimeoutMs()).toBe(5000);
    });

    it('timeoutMs 为 0 时应该立即超时', async () => {
      const controller = createTimeoutController({ timeoutMs: 0 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('done'), 1000));
      const result = await controller.execute(fn);
      expect(result.timedOut).toBe(true);
      expect(result.success).toBe(false);
    });
  });

  // ============================================================
  // 超时执行测试
  // ============================================================
  describe('超时执行', () => {
    it('操作在超时前完成应返回成功结果', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.resolve('hello');
      const result = await controller.execute(fn);
      expect(result.success).toBe(true);
      expect(result.result).toBe('hello');
      expect(result.timedOut).toBe(false);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('操作超时应返回 timedOut 结果', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200));
      const result = await controller.execute(fn);
      expect(result.timedOut).toBe(true);
      expect(result.success).toBe(false);
      expect(result.error).toContain('超时');
    });

    it('超时结果应包含 durationMs', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200));
      const result = await controller.execute(fn);
      expect(result.timedOut).toBe(true);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('成功结果应包含 durationMs', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.resolve('fast');
      const result = await controller.execute(fn);
      expect(result.success).toBe(true);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('操作名称应出现在超时错误信息中', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200));
      const result = await controller.execute(fn, '读取配置文件');
      expect(result.timedOut).toBe(true);
      expect(result.error).toContain('读取配置文件');
    });

    it('不提供操作名称时超时错误信息应正常', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200));
      const result = await controller.execute(fn);
      expect(result.timedOut).toBe(true);
      expect(result.error).toContain('超时');
    });

    it('异步操作返回对象类型结果', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const obj = { name: 'test', value: 42 };
      const fn = () => Promise.resolve(obj);
      const result = await controller.execute(fn);
      expect(result.success).toBe(true);
      expect(result.result).toEqual(obj);
    });
  });

  // ============================================================
  // 资源清理测试
  // ============================================================
  describe('资源清理', () => {
    it('cancel 应阻止超时触发', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('done'), 100));
      const promise = controller.execute(fn);
      controller.cancel();
      const result = await promise;
      expect(result.timedOut).toBe(false);
      expect(result.success).toBe(true);
      expect(result.result).toBe('done');
    });

    it('cancel 后再执行应正常工作', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn1 = () => new Promise<string>((resolve) => setTimeout(() => resolve('first'), 100));
      const promise1 = controller.execute(fn1);
      controller.cancel();
      const result1 = await promise1;
      expect(result1.timedOut).toBe(false);

      const fn2 = () => Promise.resolve('second');
      const result2 = await controller.execute(fn2);
      expect(result2.success).toBe(true);
      expect(result2.result).toBe('second');
    });

    it('操作完成后定时器应被清理', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.resolve('done');
      await controller.execute(fn);
      // 如果定时器未清理，后续操作不会受影响
      const fn2 = () => Promise.resolve('done2');
      const result = await controller.execute(fn2);
      expect(result.success).toBe(true);
      expect(result.result).toBe('done2');
    });

    it('超时后定时器应被清理', async () => {
      const controller = createTimeoutController({ timeoutMs: 50 });
      const fn = () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200));
      await controller.execute(fn);
      const fn2 = () => Promise.resolve('after-timeout');
      const result = await controller.execute(fn2);
      expect(result.success).toBe(true);
      expect(result.result).toBe('after-timeout');
    });
  });

  // ============================================================
  // 错误处理测试
  // ============================================================
  describe('错误处理', () => {
    it('函数抛出错误应返回失败结果', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.reject(new Error('测试错误'));
      const result = await controller.execute(fn);
      expect(result.success).toBe(false);
      expect(result.timedOut).toBe(false);
      expect(result.error).toBe('测试错误');
    });

    it('函数抛出非 Error 对象应转换为字符串', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.reject('字符串错误');
      const result = await controller.execute(fn);
      expect(result.success).toBe(false);
      expect(result.timedOut).toBe(false);
      expect(result.error).toBe('字符串错误');
    });

    it('函数抛出 null 应正常处理', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.reject(null);
      const result = await controller.execute(fn);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('错误结果应包含 durationMs', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const fn = () => Promise.reject(new Error('error'));
      const result = await controller.execute(fn);
      expect(result.success).toBe(false);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });
  });

  // ============================================================
  // 配置测试
  // ============================================================
  describe('配置', () => {
    const originalEnv = process.env.TOOL_TIMEOUT_MS;

    afterEach(() => {
      if (originalEnv === undefined) {
        delete process.env.TOOL_TIMEOUT_MS;
      } else {
        process.env.TOOL_TIMEOUT_MS = originalEnv;
      }
    });

    it('TOOL_TIMEOUT_MS 环境变量应作为默认值', () => {
      process.env.TOOL_TIMEOUT_MS = '10000';
      const controller = createTimeoutController();
      expect(controller.getTimeoutMs()).toBe(10000);
    });

    it('显式传入 timeoutMs 应优先于环境变量', () => {
      process.env.TOOL_TIMEOUT_MS = '10000';
      const controller = createTimeoutController({ timeoutMs: 5000 });
      expect(controller.getTimeoutMs()).toBe(5000);
    });

    it('TOOL_TIMEOUT_MS 为无效值时应使用默认值', () => {
      process.env.TOOL_TIMEOUT_MS = 'invalid';
      const controller = createTimeoutController();
      expect(controller.getTimeoutMs()).toBe(30000);
    });

    it('TOOL_TIMEOUT_MS 为负数时应使用默认值', () => {
      process.env.TOOL_TIMEOUT_MS = '-100';
      const controller = createTimeoutController();
      expect(controller.getTimeoutMs()).toBe(30000);
    });

    it('TOOL_TIMEOUT_MS 为 0 时应使用默认值', () => {
      process.env.TOOL_TIMEOUT_MS = '0';
      const controller = createTimeoutController();
      expect(controller.getTimeoutMs()).toBe(30000);
    });
  });

  // ============================================================
  // 边界条件测试
  // ============================================================
  describe('边界条件', () => {
    it('execute 多次调用应独立计时', async () => {
      const controller = createTimeoutController({ timeoutMs: 5000 });
      const r1 = await controller.execute(() => Promise.resolve('a'));
      const r2 = await controller.execute(() => Promise.resolve('b'));
      expect(r1.success).toBe(true);
      expect(r2.success).toBe(true);
      expect(r1.result).toBe('a');
      expect(r2.result).toBe('b');
    });

    it('大超时值应正常接受', () => {
      const controller = createTimeoutController({ timeoutMs: 3600000 });
      expect(controller.getTimeoutMs()).toBe(3600000);
    });
  });
});