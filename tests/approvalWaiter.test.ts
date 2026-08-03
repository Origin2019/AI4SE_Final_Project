import { createApprovalWaiter, createApprovalWaiterPromptFn } from '../src/web/approvalWaiter';
import { HITLRequest } from '../src/types';
import { LoopEvent } from '../src/agent/mainLoop';

function makeRequest(actionId: string, overrides?: Partial<HITLRequest>): HITLRequest {
  return {
    actionId,
    actionType: 'command',
    description: 'test approval',
    command: 'sudo npm install',
    details: {},
    ...overrides,
  };
}

describe('Task 34: ApprovalWaiter', () => {
  it('register 后 resolve(true) 应返回 "y" 并移除条目', async () => {
    const waiter = createApprovalWaiter();
    const p = waiter.register(makeRequest('a1'), 'task-1', 5000);
    expect(waiter.getPending('task-1')).toHaveLength(1);
    expect(waiter.resolve('a1', true)).toBe(true);
    await expect(p).resolves.toBe('y');
    expect(waiter.getPending('task-1')).toHaveLength(0);
  });

  it('resolve(false) 应返回 "n"', async () => {
    const waiter = createApprovalWaiter();
    const p = waiter.register(makeRequest('a2'), 'task-1', 5000);
    expect(waiter.resolve('a2', false)).toBe(true);
    await expect(p).resolves.toBe('n');
  });

  it('重复 resolve 应幂等（第二次返回 false）', async () => {
    const waiter = createApprovalWaiter();
    const p = waiter.register(makeRequest('a3'), 'task-1', 5000);
    expect(waiter.resolve('a3', true)).toBe(true);
    await p;
    expect(waiter.resolve('a3', true)).toBe(false);
  });

  it('超时后应删除条目并 resolve "n"', async () => {
    const waiter = createApprovalWaiter();
    const p = waiter.register(makeRequest('a4'), 'task-1', 30);
    await expect(p).resolves.toBe('n');
    expect(waiter.getPending('task-1')).toHaveLength(0);
    expect(waiter.resolve('a4', true)).toBe(false);
  });

  it('resolve 不存在的 actionId 应返回 false', () => {
    const waiter = createApprovalWaiter();
    expect(waiter.resolve('nope', true)).toBe(false);
  });

  it('getPending 可按 taskId 过滤', async () => {
    const waiter = createApprovalWaiter();
    const p1 = waiter.register(makeRequest('b1'), 'task-A', 5000);
    const p2 = waiter.register(makeRequest('b2'), 'task-B', 5000);
    void p1; void p2;
    expect(waiter.getPending('task-A').map((r) => r.actionId)).toEqual(['b1']);
    expect(waiter.getPending().map((r) => r.actionId).sort()).toEqual(['b1', 'b2']);
  });

  it('createApprovalWaiterPromptFn 应发出 approval_pending 事件并转发审批', async () => {
    const events: LoopEvent[] = [];
    const waiter = createApprovalWaiter();
    const promptFn = createApprovalWaiterPromptFn(waiter, {
      taskId: 'task-1',
      emit: (e) => events.push(e),
    });
    const req = makeRequest('c1');
    const p = promptFn(req);
    expect(events).toHaveLength(1);
    expect(waiter.getPending('task-1')).toHaveLength(1);
    const ev = events[0];
    expect(ev.type).toBe('approval_pending');
    if (ev.type === 'approval_pending') {
      expect(ev.actionId).toBe('c1');
      expect(ev.request).toEqual(req);
      expect(ev.description).toBe('test approval');
      expect(ev.taskId).toBe('task-1');
    }
    waiter.resolve('c1', true);
    await expect(p).resolves.toBe('y');
  });
});