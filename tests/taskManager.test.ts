import { createTaskManager, TaskManager, TaskExecutor } from '../src/web/taskManager';
import { MainLoopResult, LoopEvent } from '../src/agent/mainLoop';

function okResult(status: string): MainLoopResult {
  return {
    success: true,
    status: status as MainLoopResult['status'],
    iterations: 1,
    taskId: 'task-x',
    actions: [],
  };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('Task 37: taskManager', () => {
  it('串行执行：第二个任务须等第一个完成后才 running', async () => {
    const gate = deferred();
    let firstStart = 0;
    let secondStart = 0;
    let firstDone = false;
    let callCount = 0;

    const executor: TaskExecutor = async (taskId) => {
      callCount++;
      if (callCount === 1) {
        firstStart = Date.now();
        await gate.promise;
        firstDone = true;
        return okResult('completed');
      }
      secondStart = Date.now();
      expect(firstDone).toBe(true);
      return okResult('completed');
    };

    const tm = createTaskManager({ executor, maxActive: 3 });
    const t1 = tm.create('simple-bug');
    const t2 = tm.create('simple-bug');
    if ('error' in t1 || 'error' in t2) throw new Error('unexpected queue_full');
    const t1Id = t1.taskId;
    const t2Id = t2.taskId;

    // 让第一个任务先进入 running
    await new Promise((r) => setTimeout(r, 20));
    expect(tm.get(t1Id)!.status).toBe('running');
    expect(tm.get(t2Id)!.status).toBe('queued');
    expect(secondStart).toBe(0);

    gate.resolve();
    await new Promise((r) => setTimeout(r, 50));

    expect(tm.get(t1Id)!.status).toBe('completed');
    expect(tm.get(t2Id)!.status).toBe('completed');
    expect(secondStart).toBeGreaterThan(0);
  });

  it('N=3：queued + running 总数达到 3 后，第 4 个返回 queue_full', async () => {
    const gate = deferred();
    let callCount = 0;
    const executor: TaskExecutor = async (taskId) => {
      callCount++;
      if (callCount === 1) {
        await gate.promise;
      }
      return okResult('completed');
    };
    const tm = createTaskManager({ executor, maxActive: 3 });
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = tm.create('simple-bug');
      if ('taskId' in r) ids.push(r.taskId);
    }
    const fourth = tm.create('simple-bug');
    expect(fourth).toEqual({ error: 'queue_full' });
    expect(tm.getActiveCount()).toBe(3);
    gate.resolve();
    await new Promise((r) => setTimeout(r, 80));
    for (const id of ids) {
      expect(tm.get(id)!.status).toBe('completed');
    }
  });

  it('executor 抛异常时任务置 failed 并记录 error', async () => {
    const executor: TaskExecutor = async () => {
      throw new Error('boom');
    };
    const tm = createTaskManager({ executor, maxActive: 3 });
    const r = tm.create('simple-bug');
    if ('error' in r) throw new Error('unexpected queue_full');
    const id = r.taskId;
    await new Promise((resolve) => setTimeout(resolve, 30));
    const task = tm.get(id)!;
    expect(task.status).toBe('failed');
    expect(task.error).toContain('boom');
  });

  it('pushEvent 应把事件追加到当前任务并更新 updatedAt', async () => {
    let startedAt = 0;
    const executor: TaskExecutor = async (taskId, projectId, ctx) => {
      ctx.pushEvent({ type: 'started', taskId });
      startedAt = Date.now();
      await new Promise((r) => setTimeout(r, 10));
      ctx.pushEvent({ type: 'llm_response', taskId, content: 'hi' });
      return okResult('completed');
    };
    const tm = createTaskManager({ executor, maxActive: 3 });
    const r = tm.create('simple-bug');
    if ('error' in r) throw new Error('unexpected queue_full');
    const id = r.taskId;
    await new Promise((resolve) => setTimeout(resolve, 40));
    const task = tm.get(id)!;
    expect(task.events.map((e) => e.type)).toEqual(['started', 'llm_response']);
    expect(task.updatedAt.getTime()).toBeGreaterThanOrEqual(startedAt);
  });

  it('get 不存在的任务返回 undefined', () => {
    const tm = createTaskManager({ executor: async () => okResult('completed'), maxActive: 3 });
    expect(tm.get('nope')).toBeUndefined();
  });
});