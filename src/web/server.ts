import * as path from 'path';
import express, { Request, Response } from 'express';
import { createAuthMiddleware } from './auth';
import { createTaskManager, TaskManager } from './taskManager';
import { createTaskExecutor, BuildAgentOptions } from './buildAgent';
import { createApprovalWaiter, ApprovalWaiter } from './approvalWaiter';

const ALLOWED_PROJECTS = new Set(['simple-bug', 'complex-bug']);

export interface ServerOptions extends Omit<BuildAgentOptions, 'waiter'> {
  authToken: string;
  publicDir: string;
  maxActive?: number;
}

export function createApp(options: ServerOptions): express.Express {
  const waiter: ApprovalWaiter = createApprovalWaiter();
  const taskManager: TaskManager = createTaskManager({
    executor: createTaskExecutor({ ...options, waiter }),
    maxActive: options.maxActive,
  });

  const app = express();
  app.use(express.json());
  app.use('/api', createAuthMiddleware(options.authToken));

  app.get('/healthz', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/tasks', (req: Request, res: Response) => {
    const projectId = req.body?.projectId as string | undefined;
    if (!projectId || !ALLOWED_PROJECTS.has(projectId)) {
      res.status(400).json({ error: 'Invalid projectId' });
      return;
    }
    const result = taskManager.create(projectId);
    if ('error' in result) {
      res.status(429).json({ error: 'Queue full' });
      return;
    }
    res.status(201).json({ taskId: result.taskId });
  });

  app.get('/api/tasks/:id', (req: Request, res: Response) => {
    const task = taskManager.get(req.params.id as string);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  });

  app.post('/api/approvals/:id', (req: Request, res: Response) => {
    const approved = req.body?.approved === true;
    const resolved = waiter.resolve(req.params.id as string, approved);
    if (!resolved) {
      res.status(404).json({ error: 'Approval not found or expired' });
      return;
    }
    res.json({ ok: true });
  });

  app.use(express.static(options.publicDir));

  return app;
}

export function startServer(): void {
  const port = parseInt(process.env.PORT ?? '3000', 10);
  const authToken = process.env.WEB_AUTH_TOKEN ?? '';
  const templatesRoot =
    process.env.EXAMPLES_DIR ?? path.join(__dirname, '..', '..', 'examples');
  const publicDir =
    process.env.PUBLIC_DIR ?? path.join(__dirname, 'public');

  const app = createApp({
    authToken,
    templatesRoot,
    publicDir,
    testCommand: process.env.TEST_COMMAND ?? 'npm test',
  });

  app.listen(port, '0.0.0.0', () => {
    console.log(`Coding Agent Harness WebUI listening on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}