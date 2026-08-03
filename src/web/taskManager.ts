import * as crypto from 'crypto';
import { MainLoopResult, LoopEvent } from '../agent/mainLoop';

export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface Task {
  id: string;
  projectId: string;
  status: TaskStatus;
  events: LoopEvent[];
  result?: MainLoopResult;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type TaskExecutor = (
  taskId: string,
  projectId: string,
  ctx: { pushEvent(event: LoopEvent): void }
) => Promise<MainLoopResult>;

export interface TaskManagerOptions {
  executor: TaskExecutor;
  maxActive?: number;
}

export interface TaskManager {
  create(projectId: string): { taskId: string } | { error: 'queue_full' };
  get(taskId: string): Task | undefined;
  getActiveCount(): number;
}

export function createTaskManager(options: TaskManagerOptions): TaskManager {
  const maxActive = options.maxActive ?? 3;
  const tasks = new Map<string, Task>();
  const queue: string[] = [];
  let runningId: string | null = null;

  function touch(task: Task): void {
    task.updatedAt = new Date();
  }

  function activeCount(): number {
    return queue.length + (runningId !== null ? 1 : 0);
  }

  async function pump(): Promise<void> {
    if (runningId !== null) return;
    const nextId = queue.shift();
    if (!nextId) return;

    const task = tasks.get(nextId);
    if (!task) { pump(); return; }

    task.status = 'running';
    touch(task);
    runningId = nextId;

    const pushEvent = (event: LoopEvent): void => {
      task.events.push(event);
      touch(task);
    };

    try {
      const result = await options.executor(task.id, task.projectId, { pushEvent });
      task.result = result;
      task.status = result.success ? 'completed' : 'failed';
      if (!result.success && result.error) {
        task.error = result.error;
      }
    } catch (error) {
      task.status = 'failed';
      task.error = error instanceof Error ? error.message : String(error);
    } finally {
      touch(task);
      runningId = null;
      void pump();
    }
  }

  return {
    create(projectId: string): { taskId: string } | { error: 'queue_full' } {
      if (activeCount() >= maxActive) {
        return { error: 'queue_full' };
      }
      const id = `task-${crypto.randomUUID()}`;
      const now = new Date();
      const task: Task = {
        id,
        projectId,
        status: 'queued',
        events: [],
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(id, task);
      queue.push(id);
      void pump();
      return { taskId: id };
    },

    get(taskId: string): Task | undefined {
      return tasks.get(taskId);
    },

    getActiveCount(): number {
      return activeCount();
    },
  };
}