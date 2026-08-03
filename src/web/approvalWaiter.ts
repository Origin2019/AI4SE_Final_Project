import { HITLRequest } from '../types';
import { LoopEvent } from '../agent/mainLoop';

export interface PendingApproval {
  actionId: string;
  request: HITLRequest;
  resolve: (value: string) => void;
  taskId: string;
  expiresAt: number;
}

export interface ApprovalWaiter {
  register(request: HITLRequest, taskId: string, timeoutMs: number): Promise<string>;
  resolve(actionId: string, approved: boolean): boolean;
  getPending(taskId?: string): HITLRequest[];
}

export function createApprovalWaiter(): ApprovalWaiter {
  const pending = new Map<string, PendingApproval>();

  function register(request: HITLRequest, taskId: string, timeoutMs: number): Promise<string> {
    return new Promise<string>((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(request.actionId);
        resolve('n');
      }, timeoutMs);
      pending.set(request.actionId, {
        actionId: request.actionId,
        request,
        taskId,
        expiresAt: Date.now() + timeoutMs,
        resolve: (value: string) => {
          clearTimeout(timer);
          pending.delete(request.actionId);
          resolve(value);
        },
      });
    });
  }

  function resolve(actionId: string, approved: boolean): boolean {
    const entry = pending.get(actionId);
    if (!entry) return false;
    entry.resolve(approved ? 'y' : 'n');
    return true;
  }

  function getPending(taskId?: string): HITLRequest[] {
    return Array.from(pending.values())
      .filter((e) => taskId === undefined || e.taskId === taskId)
      .map((e) => e.request);
  }

  return { register, resolve, getPending };
}

export function createApprovalWaiterPromptFn(
  waiter: ApprovalWaiter,
  opts: { taskId: string; emit?: (event: LoopEvent) => void; timeoutMs?: number }
): (request: HITLRequest) => Promise<string> {
  return async (request: HITLRequest): Promise<string> => {
    const timeoutMs = opts.timeoutMs ?? 30000;
    const p = waiter.register(request, opts.taskId, timeoutMs);
    if (opts.emit) {
      opts.emit({
        type: 'approval_pending',
        taskId: opts.taskId,
        actionId: request.actionId,
        request,
        description: request.description,
      });
    }
    return p;
  };
}