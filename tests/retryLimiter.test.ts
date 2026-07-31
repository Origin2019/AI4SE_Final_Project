import {
  createRetryLimiter,
  RetryLimiter,
  RetryLimiterOptions,
  RetryRecord,
} from '../src/governance/retryLimiter';

describe('Task 11: Retry Limiter', () => {
  // ============================================================
  // RetryLimiter 创建和初始化
  // ============================================================
  describe('RetryLimiter 创建和初始化', () => {
    it('应该使用默认参数创建 RetryLimiter', () => {
      const limiter = createRetryLimiter();
      expect(limiter.canRetry()).toBe(true);
      expect(limiter.getAttemptCount()).toBe(0);
      expect(limiter.getMaxAttempts()).toBe(5);
      expect(limiter.getBackoffMs()).toBe(0);
      expect(limiter.getHistory()).toEqual([]);
    });

    it('应该使用自定义 maxAttempts 创建', () => {
      const limiter = createRetryLimiter({ maxAttempts: 3 });
      expect(limiter.getMaxAttempts()).toBe(3);
      expect(limiter.canRetry()).toBe(true);
    });

    it('应该使用自定义 baseDelayMs 创建', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 2000 });
      expect(limiter.canRetry()).toBe(true);
    });

    it('应该使用自定义 maxDelayMs 创建', () => {
      const limiter = createRetryLimiter({ maxDelayMs: 30000 });
      expect(limiter.canRetry()).toBe(true);
    });

    it('应该使用完整自定义配置创建', () => {
      const limiter = createRetryLimiter({
        maxAttempts: 10,
        baseDelayMs: 500,
        maxDelayMs: 10000,
      });
      expect(limiter.getMaxAttempts()).toBe(10);
      expect(limiter.getAttemptCount()).toBe(0);
    });

    it('每次调用 createRetryLimiter 应创建独立实例', () => {
      const limiter1 = createRetryLimiter();
      const limiter2 = createRetryLimiter();
      limiter1.recordAttempt();
      expect(limiter1.getAttemptCount()).toBe(1);
      expect(limiter2.getAttemptCount()).toBe(0);
    });

    it('maxAttempts 为 0 时应该立即无法重试', () => {
      const limiter = createRetryLimiter({ maxAttempts: 0 });
      expect(limiter.canRetry()).toBe(false);
      expect(limiter.getAttemptCount()).toBe(0);
    });
  });

  // ============================================================
  // 重试计数测试
  // ============================================================
  describe('重试计数', () => {
    it('初始尝试次数应为 0', () => {
      const limiter = createRetryLimiter();
      expect(limiter.getAttemptCount()).toBe(0);
    });

    it('每次 recordAttempt 应递增计数', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt();
      expect(limiter.getAttemptCount()).toBe(1);
      limiter.recordAttempt();
      expect(limiter.getAttemptCount()).toBe(2);
      limiter.recordAttempt();
      expect(limiter.getAttemptCount()).toBe(3);
    });

    it('recordAttempt 应记录原因', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt('测试失败: assert error');
      const history = limiter.getHistory();
      expect(history).toHaveLength(1);
      expect(history[0].attempt).toBe(1);
      expect(history[0].reason).toBe('测试失败: assert error');
      expect(history[0].timestamp).toBeInstanceOf(Date);
    });

    it('recordAttempt 不传原因时应记录 undefined', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt();
      const history = limiter.getHistory();
      expect(history[0].reason).toBeUndefined();
    });

    it('多次 recordAttempt 应记录正确顺序', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt('原因1');
      limiter.recordAttempt('原因2');
      limiter.recordAttempt('原因3');
      const history = limiter.getHistory();
      expect(history).toHaveLength(3);
      expect(history[0].attempt).toBe(1);
      expect(history[1].attempt).toBe(2);
      expect(history[2].attempt).toBe(3);
      expect(history[0].reason).toBe('原因1');
      expect(history[1].reason).toBe('原因2');
      expect(history[2].reason).toBe('原因3');
    });
  });

  // ============================================================
  // 限制执行测试
  // ============================================================
  describe('限制执行', () => {
    it('未达到限制时 canRetry 应返回 true', () => {
      const limiter = createRetryLimiter({ maxAttempts: 3 });
      expect(limiter.canRetry()).toBe(true);
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(true);
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(true);
    });

    it('达到限制时 canRetry 应返回 false', () => {
      const limiter = createRetryLimiter({ maxAttempts: 3 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(false);
      expect(limiter.getAttemptCount()).toBe(3);
    });

    it('超过限制后 recordAttempt 仍可调用但 canRetry 返回 false', () => {
      const limiter = createRetryLimiter({ maxAttempts: 2 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(false);
      limiter.recordAttempt();
      expect(limiter.getAttemptCount()).toBe(3);
      expect(limiter.canRetry()).toBe(false);
    });

    it('默认 maxAttempts 为 5', () => {
      const limiter = createRetryLimiter();
      expect(limiter.getMaxAttempts()).toBe(5);
      for (let i = 0; i < 5; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.canRetry()).toBe(false);
    });

    it('maxAttempts 为 1 时第一次记录后应禁止重试', () => {
      const limiter = createRetryLimiter({ maxAttempts: 1 });
      expect(limiter.canRetry()).toBe(true);
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(false);
    });
  });

  // ============================================================
  // 重置功能测试
  // ============================================================
  describe('重置功能', () => {
    it('reset 应将尝试次数归零', () => {
      const limiter = createRetryLimiter({ maxAttempts: 3 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.getAttemptCount()).toBe(2);
      limiter.reset();
      expect(limiter.getAttemptCount()).toBe(0);
    });

    it('reset 后 canRetry 应恢复为 true', () => {
      const limiter = createRetryLimiter({ maxAttempts: 2 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.canRetry()).toBe(false);
      limiter.reset();
      expect(limiter.canRetry()).toBe(true);
    });

    it('reset 应清空历史记录', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt('原因1');
      limiter.recordAttempt('原因2');
      expect(limiter.getHistory()).toHaveLength(2);
      limiter.reset();
      expect(limiter.getHistory()).toEqual([]);
    });

    it('reset 后 getBackoffMs 应返回 0', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBeGreaterThan(0);
      limiter.reset();
      expect(limiter.getBackoffMs()).toBe(0);
    });

    it('reset 后可以重新开始完整重试周期', () => {
      const limiter = createRetryLimiter({ maxAttempts: 3 });
      for (let i = 0; i < 3; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.canRetry()).toBe(false);
      limiter.reset();
      expect(limiter.canRetry()).toBe(true);
      for (let i = 0; i < 3; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.canRetry()).toBe(false);
    });
  });

  // ============================================================
  // 指数退避测试
  // ============================================================
  describe('指数退避', () => {
    it('尝试次数为 0 时 backoff 应为 0', () => {
      const limiter = createRetryLimiter();
      expect(limiter.getBackoffMs()).toBe(0);
    });

    it('第 1 次尝试后 backoff 应为 baseDelayMs', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 1000 });
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(1000);
    });

    it('第 2 次尝试后 backoff 应为 baseDelayMs * 2', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 1000 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(2000);
    });

    it('第 3 次尝试后 backoff 应为 baseDelayMs * 4', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 1000 });
      limiter.recordAttempt();
      limiter.recordAttempt();
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(4000);
    });

    it('第 4 次尝试后 backoff 应为 baseDelayMs * 8', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 1000 });
      for (let i = 0; i < 4; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.getBackoffMs()).toBe(8000);
    });

    it('第 5 次尝试后 backoff 应为 baseDelayMs * 16', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 1000 });
      for (let i = 0; i < 5; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.getBackoffMs()).toBe(16000);
    });

    it('backoff 不应超过 maxDelayMs', () => {
      const limiter = createRetryLimiter({
        baseDelayMs: 1000,
        maxDelayMs: 5000,
      });
      for (let i = 0; i < 10; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.getBackoffMs()).toBe(5000);
    });

    it('自定义 baseDelayMs 应正确计算退避', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 500 });
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(500);
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(1000);
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(2000);
    });

    it('默认 baseDelayMs 为 1000', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt();
      expect(limiter.getBackoffMs()).toBe(1000);
    });

    it('默认 maxDelayMs 为 60000', () => {
      const limiter = createRetryLimiter({ baseDelayMs: 10000 });
      for (let i = 0; i < 10; i++) {
        limiter.recordAttempt();
      }
      expect(limiter.getBackoffMs()).toBeLessThanOrEqual(60000);
    });
  });

  // ============================================================
  // 历史记录测试
  // ============================================================
  describe('历史记录', () => {
    it('getHistory 应返回历史记录的副本', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt('原因1');
      const history1 = limiter.getHistory();
      const history2 = limiter.getHistory();
      expect(history1).toEqual(history2);
      expect(history1).not.toBe(history2);
    });

    it('历史记录应包含时间戳', () => {
      const before = new Date();
      const limiter = createRetryLimiter();
      limiter.recordAttempt('测试');
      const after = new Date();
      const history = limiter.getHistory();
      expect(history[0].timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(history[0].timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('历史记录 attempt 编号应从 1 开始', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt();
      limiter.recordAttempt();
      const history = limiter.getHistory();
      expect(history[0].attempt).toBe(1);
      expect(history[1].attempt).toBe(2);
    });
  });

  // ============================================================
  // 边界条件测试
  // ============================================================
  describe('边界条件', () => {
    it('maxAttempts 为负数时应正常处理', () => {
      const limiter = createRetryLimiter({ maxAttempts: -1 });
      expect(limiter.canRetry()).toBe(false);
    });

    it('recordAttempt 应始终保持历史记录与计数一致', () => {
      const limiter = createRetryLimiter();
      for (let i = 0; i < 10; i++) {
        limiter.recordAttempt(`第${i + 1}次`);
      }
      expect(limiter.getAttemptCount()).toBe(10);
      expect(limiter.getHistory()).toHaveLength(10);
    });

    it('空原因字符串应正常记录', () => {
      const limiter = createRetryLimiter();
      limiter.recordAttempt('');
      const history = limiter.getHistory();
      expect(history[0].reason).toBe('');
    });
  });
});