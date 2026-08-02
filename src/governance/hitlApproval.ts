import { HITLRequest, HITLResponse, HITLModule } from '../types';
import { HITLHistory } from '../memory/hitlHistory';

export type { HITLRequest, HITLResponse, HITLModule } from '../types';

export interface HITLModuleOptions {
  timeoutMs?: number;
  promptFn?: (request: HITLRequest) => Promise<string>;
  hitlHistory?: HITLHistory;
}

interface HITLModuleInternal extends HITLModule {
  getTimeoutMs(): number;
}

function resolveTimeoutMs(options?: HITLModuleOptions): number {
  if (options?.timeoutMs !== undefined) {
    return options.timeoutMs;
  }
  const envValue = process.env.HITL_TIMEOUT_MS;
  if (envValue !== undefined) {
    const parsed = parseInt(envValue, 10);
    if (!isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return 30000;
}

function defaultPromptFn(request: HITLRequest): Promise<string> {
  return new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const lines = [
      '┌─────────────────────────────────────┐',
      '│  HITL 审批 - 危险操作需要确认        │',
      '├─────────────────────────────────────┤',
      `│  操作类型: ${request.actionType.padEnd(27)}│`,
      `│  描述: ${request.description.padEnd(31)}│`,
    ];

    if (request.command) {
      lines.push(`│  命令: ${request.command.padEnd(31)}│`);
    }
    if (request.filePath) {
      lines.push(`│  文件: ${request.filePath.padEnd(31)}│`);
    }

    lines.push(
      '├─────────────────────────────────────┤',
      '│  输入 Y(是) / N(否) 确认:           │',
      '└─────────────────────────────────────┘'
    );

    console.log(lines.join('\n'));
    rl.question('> ', (answer: string) => {
      rl.close();
      resolve(answer);
    });
  });
}

export function createHITLModule(options?: HITLModuleOptions): HITLModuleInternal {
  const timeoutMs = resolveTimeoutMs(options);
  const promptFn = options?.promptFn ?? defaultPromptFn;
  const hitlHistory = options?.hitlHistory;
  const pendingRequests = new Map<string, HITLRequest>();

  function normalizeInput(input: string): string {
    return input.trim().toLowerCase();
  }

  async function persistResponse(request: HITLRequest, response: HITLResponse): Promise<void> {
    if (!hitlHistory) return;
    try {
      await hitlHistory.addEntry({
        actionId: request.actionId,
        actionType: request.actionType,
        description: request.description,
        command: request.command,
        filePath: request.filePath,
        details: request.details,
        approved: response.approved,
        reason: response.reason,
        timestamp: response.timestamp,
      });
    } catch {
      // 持久化失败静默处理
    }
  }

  const module: HITLModuleInternal = {
    async requestApproval(request: HITLRequest): Promise<HITLResponse> {
      pendingRequests.set(request.actionId, request);

      let timerId: ReturnType<typeof setTimeout> | undefined;

      try {
        const timeoutPromise = new Promise<HITLResponse>((resolve) => {
          timerId = setTimeout(() => {
            timerId = undefined;
            pendingRequests.delete(request.actionId);
            const response: HITLResponse = {
              approved: false,
              reason: `审批超时 (${timeoutMs}ms)`,
              timestamp: new Date(),
            };
            persistResponse(request, response);
            resolve(response);
          }, timeoutMs);
        });

        const promptPromise = promptFn(request).then((input): HITLResponse => {
          if (timerId !== undefined) {
            clearTimeout(timerId);
            timerId = undefined;
          }
          pendingRequests.delete(request.actionId);
          const normalized = normalizeInput(input);
          if (normalized === 'y' || normalized === 'yes') {
            return { approved: true, timestamp: new Date() };
          }
          return {
            approved: false,
            reason: '用户拒绝',
            timestamp: new Date(),
          };
        });

        const response = await Promise.race([promptPromise, timeoutPromise]);
        await persistResponse(request, response);
        return response;
      } catch (error) {
        if (timerId !== undefined) {
          clearTimeout(timerId);
          timerId = undefined;
        }
        pendingRequests.delete(request.actionId);
        const response: HITLResponse = {
          approved: false,
          reason: `审批异常: ${error instanceof Error ? error.message : String(error)}`,
          timestamp: new Date(),
        };
        await persistResponse(request, response);
        return response;
      }
    },

    getPendingRequests(): HITLRequest[] {
      return Array.from(pendingRequests.values());
    },

    cancelRequest(actionId: string): void {
      pendingRequests.delete(actionId);
    },

    getTimeoutMs(): number {
      return timeoutMs;
    },
  };

  return module;
}