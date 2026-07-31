export interface TimeoutControllerOptions {
  timeoutMs?: number;
}

export interface TimeoutExecutionResult<T> {
  success: boolean;
  result?: T;
  error?: string;
  timedOut: boolean;
  durationMs: number;
}

export interface TimeoutController {
  execute<T>(fn: () => Promise<T>, operationName?: string): Promise<TimeoutExecutionResult<T>>;
  getTimeoutMs(): number;
  cancel(): void;
}

function resolveTimeoutMs(options?: TimeoutControllerOptions): number {
  if (options?.timeoutMs !== undefined) {
    return options.timeoutMs;
  }
  const envValue = process.env.TOOL_TIMEOUT_MS;
  if (envValue !== undefined) {
    const parsed = parseInt(envValue, 10);
    if (!isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return 30000;
}

export function createTimeoutController(options?: TimeoutControllerOptions): TimeoutController {
  const timeoutMs = resolveTimeoutMs(options);
  let timerId: ReturnType<typeof setTimeout> | null = null;

  return {
    execute<T>(fn: () => Promise<T>, operationName?: string): Promise<TimeoutExecutionResult<T>> {
      const startTime = Date.now();

      return new Promise<TimeoutExecutionResult<T>>((resolve) => {
        timerId = setTimeout(() => {
          timerId = null;
          const opLabel = operationName ? `: ${operationName}` : '';
          resolve({
            success: false,
            timedOut: true,
            error: `操作超时 (${timeoutMs}ms)${opLabel}`,
            durationMs: Date.now() - startTime,
          });
        }, timeoutMs);

        fn()
          .then((result) => {
            if (timerId !== null) {
              clearTimeout(timerId);
              timerId = null;
            }
            resolve({
              success: true,
              result,
              timedOut: false,
              durationMs: Date.now() - startTime,
            });
          })
          .catch((error: unknown) => {
            if (timerId !== null) {
              clearTimeout(timerId);
              timerId = null;
            }
            resolve({
              success: false,
              timedOut: false,
              error: error instanceof Error ? error.message : String(error),
              durationMs: Date.now() - startTime,
            });
          });
      });
    },

    getTimeoutMs(): number {
      return timeoutMs;
    },

    cancel(): void {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    },
  };
}