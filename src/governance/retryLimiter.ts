export interface RetryRecord {
  attempt: number;
  timestamp: Date;
  reason?: string;
}

export interface RetryLimiterOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface RetryLimiter {
  canRetry(): boolean;
  recordAttempt(reason?: string): void;
  reset(): void;
  getAttemptCount(): number;
  getMaxAttempts(): number;
  getBackoffMs(): number;
  getHistory(): RetryRecord[];
}

export function createRetryLimiter(options?: RetryLimiterOptions): RetryLimiter {
  const maxAttempts = options?.maxAttempts ?? 5;
  const baseDelayMs = options?.baseDelayMs ?? 1000;
  const maxDelayMs = options?.maxDelayMs ?? 60000;
  let attemptCount = 0;
  const history: RetryRecord[] = [];

  return {
    canRetry(): boolean {
      return attemptCount < maxAttempts;
    },

    recordAttempt(reason?: string): void {
      attemptCount++;
      history.push({
        attempt: attemptCount,
        timestamp: new Date(),
        reason,
      });
    },

    reset(): void {
      attemptCount = 0;
      history.length = 0;
    },

    getAttemptCount(): number {
      return attemptCount;
    },

    getMaxAttempts(): number {
      return maxAttempts;
    },

    getBackoffMs(): number {
      if (attemptCount === 0) return 0;
      const delay = baseDelayMs * Math.pow(2, attemptCount - 1);
      return Math.min(delay, maxDelayMs);
    },

    getHistory(): RetryRecord[] {
      return [...history];
    },
  };
}