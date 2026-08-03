# WebUI 与线上部署实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Coding Agent Harness CLI 增加 Web 服务层与单页前端，实现网页审批（HITL）流程，并改造为多阶段 Docker 镜像部署到 Render，满足交付清单"线上 WebUI 接口 + 公网 URL + CI/CD"要求。

**Architecture:** 最小侵入扩展现有内核：`mainLoop` 增加可选 `onEvent` 回调（默认不传零行为变化），`agent/index.ts` 透传；新增 `src/web/` 模块（Express 服务、Bearer Token 鉴权、内存任务队列、审批等待器、沙箱副本、依赖装配），复用现有治理引擎与工具系统；Dockerfile 改为多阶段构建，运行时预装示例模板依赖。

**Tech Stack:** TypeScript, Express, Node 18, Jest + ts-jest（现有）, Docker（多阶段）, Render（部署）。

## Global Constraints

- TypeScript `strict: true`（`tsconfig.json`）；`target ES2020`、`module commonjs`。
- 所有 `/api/*` 端点（轮询、审批、启动任务）必须校验 `Authorization: Bearer <WEB_AUTH_TOKEN>`；`/healthz` 不鉴权。
- `CODING_AGENT_API_KEY` 缺失时**必须**使用 mock LLM，不尝试外部调用、不进入交互式输入。
- 单实例、单任务串行；`queued + running` 任务总数 ≤ 3（N=3），第 4 个创建请求返回 429。
- 任务/事件/审批状态全部内存存储，进程重启即丢失；禁止多实例扩容。
- 容器内不注入高价值凭据；Docker 构建期不引用敏感 build args。
- `approval_pending` 事件的 `request` 字段类型为 `HITLRequest`（非 `ParsedAction`）。
- `actionId` 与 `taskId` 统一用 `crypto.randomUUID()`，保留 `task-` / `action-` 前缀。
- Web 服务监听 `0.0.0.0` + `process.env.PORT`（Render 注入）。
- 模板（`examples/simple-bug`、`complex-bug`）无 lockfile；镜像内用 `npm install` 保留 devDependencies（jest 在沙箱内运行 `npm test` 所需），根应用 runtime 仍用 `npm ci --omit=dev`（README 已标明模板安装非确定性）。
- 现有 29 个单元测试必须保持全绿（onEvent/UUID 改动零破坏）。

---

### Task 1: mainLoop 事件回调（onEvent + safeEmit + finish 辅助）

**Files:**
- Modify: `src/agent/mainLoop.ts`
- Test: `tests/mainLoopEvent.test.ts`（新建）

**Interfaces:**
- Produces: `export type LoopEvent = ...`（见下）、`MainLoopOptions.onEvent?: (event: LoopEvent) => void`。事件类型：
  ```ts
  type LoopEvent =
    | { type: 'started'; taskId: string }
    | { type: 'llm_response'; taskId: string; content: string }
    | { type: 'action_proposed'; taskId: string; action: ParsedAction }
    | { type: 'action_result'; taskId: string; action: ParsedAction; result: ToolDispatchResult }
    | { type: 'approval_pending'; taskId: string; actionId: string; request: HITLRequest; description: string }
    | { type: 'completed'; taskId: string; result: MainLoopResult }
    | { type: 'failed'; taskId: string; result: MainLoopResult };
  ```
  从 `./actionParser` 导入 `ParsedAction`、从 `../tools` 导入 `ToolDispatchResult`、从 `../types` 导入 `HITLRequest`。

- [ ] **Step 1: 写失败测试**

新建 `tests/mainLoopEvent.test.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { runMainLoop, MainLoopOptions, MainLoopResult, LoopEvent } from '../src/agent/mainLoop';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine, GovernanceEngine } from '../src/governance';
import { createMemorySystem, MemorySystem } from '../src/memory';

function createSimpleProject(baseDir: string): string {
  const projectDir = path.join(baseDir, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'package.json'),
    JSON.stringify({ name: 'test-project', scripts: { test: 'node test.js' } }));
  fs.writeFileSync(path.join(projectDir, 'test.js'),
    'console.log("All tests passed"); process.exit(0);');
  fs.writeFileSync(path.join(projectDir, 'src', 'app.js'),
    'module.exports = { value: 42 };');
  return projectDir;
}

function createSequentialLLM(responses: string[]): LLMProvider {
  let callIndex = 0;
  return {
    chat: async (_m: LLMMessage[]): Promise<LLMResponse> => {
      const content = responses[callIndex] !== undefined
        ? responses[callIndex]
        : responses[responses.length - 1];
      callIndex++;
      return { role: 'assistant', content };
    },
  };
}

describe('Task 31: mainLoop onEvent', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;
  let governanceEngine: GovernanceEngine;
  let memorySystem: MemorySystem;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mainloop-event-'));
    projectDir = createSimpleProject(testDir);
    governanceEngine = createGovernanceEngine();
    memorySystem = createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') });
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('不传 onEvent 时行为不变，事件列表为空', async () => {
    const responses = [JSON.stringify({ action: 'test' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      testCommand: 'node test.js',
    });
    expect(result.status).toBe('completed');
    expect(result.success).toBe(true);
  });

  it('应收集 started / llm_response / action_proposed / action_result / completed 事件', async () => {
    const events: LoopEvent[] = [];
    const responses = [
      JSON.stringify({ action: 'read', filePath: 'src/app.js' }),
      JSON.stringify({ action: 'test' }),
    ];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.success).toBe(true);
    const types = events.map((e) => e.type);
    expect(types[0]).toBe('started');
    expect(types).toContain('llm_response');
    expect(types).toContain('action_proposed');
    expect(types).toContain('action_result');
    expect(types[types.length - 1]).toBe('completed');

    const started = events.find((e) => e.type === 'started');
    expect(started && started.type === 'started' ? started.taskId : '').toBe(result.taskId);
    const completed = events.find((e) => e.type === 'completed');
    expect(completed && completed.type === 'completed' ? completed.result : null).toEqual(result);
  });

  it('LLM 调用失败应发送 failed 事件并携带完整结果', async () => {
    const events: LoopEvent[] = [];
    const llmProvider: LLMProvider = {
      chat: async (_m: LLMMessage[]): Promise<LLMResponse> => { throw new Error('LLM boom'); },
    };
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider,
      governanceEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.status).toBe('error');
    const failed = events[events.length - 1];
    expect(failed && failed.type === 'failed' ? failed.result : null).toEqual(result);
  });

  it('onEvent 回调抛异常不应中断 agent 执行（safeEmit）', async () => {
    const responses = [JSON.stringify({ action: 'test' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine,
      memorySystem,
      onEvent: () => { throw new Error('handler bug'); },
      testCommand: 'node test.js',
    });
    expect(result.success).toBe(true);
    expect(result.status).toBe('completed');
  });

  it('用户拒绝审批应发送 failed 事件（user_rejected）', async () => {
    const events: LoopEvent[] = [];
    const govEngine = createGovernanceEngine({ hitlOptions: { promptFn: async () => 'N' } });
    const responses = [JSON.stringify({ action: 'command', command: 'rm -rf /' })];
    const result = await runMainLoop({
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      llmProvider: createSequentialLLM(responses),
      governanceEngine: govEngine,
      memorySystem,
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    expect(result.status).toBe('user_rejected');
    const last = events[events.length - 1];
    expect(last && last.type === 'failed' ? last.result.status : '').toBe('user_rejected');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/mainLoopEvent.test.ts`
Expected: FAIL — `LoopEvent` / `onEvent` 不存在。

- [ ] **Step 3: 实现**

在 `src/agent/mainLoop.ts` 中：

1. 顶部新增导入与类型（放在现有 import 之后）：
```ts
import { ParsedAction } from './actionParser';
import { ToolDispatchResult } from '../tools';
import { HITLRequest } from '../types';

export type LoopEvent =
  | { type: 'started'; taskId: string }
  | { type: 'llm_response'; taskId: string; content: string }
  | { type: 'action_proposed'; taskId: string; action: ParsedAction }
  | { type: 'action_result'; taskId: string; action: ParsedAction; result: ToolDispatchResult }
  | { type: 'approval_pending'; taskId: string; actionId: string; request: HITLRequest; description: string }
  | { type: 'completed'; taskId: string; result: MainLoopResult }
  | { type: 'failed'; taskId: string; result: MainLoopResult };
```

2. `MainLoopOptions` 增加 `onEvent?: (event: LoopEvent) => void`。

3. 在 `runMainLoop` 内、`MainLoopOptions` 解构处加入 `onEvent`，并新增两个内部辅助函数（放在 `runMainLoop` 函数体顶部、`taskId` 生成之后）：
```ts
  const safeEmit = (event: LoopEvent): void => {
    if (!onEvent) return;
    try {
      onEvent(event);
    } catch {
      // 观察型回调：异常仅记录，不影响 agent 执行
    }
  };

  const finish = (result: MainLoopResult): MainLoopResult => {
    safeEmit({
      type: result.success ? 'completed' : 'failed',
      taskId: result.taskId,
      result,
    });
    return result;
  };

  safeEmit({ type: 'started', taskId });
```

4. 埋点位置：
   - 在 `const response = await llmProvider.chat(messages);` 成功之后：`safeEmit({ type: 'llm_response', taskId, content: llmResponse });`
   - 在 `const parsedAction = parseResult.action;` 之后（解析成功、治理检查之前）：`safeEmit({ type: 'action_proposed', taskId, action: parsedAction });`
   - 在 `actions.push(repairAction);` 之后：`safeEmit({ type: 'action_result', taskId, action: parsedAction, result: dispatchResult });`
   - **`approval_pending` 不在此处触发**（见 Task 4，由注入的 `createApprovalWaiterPromptFn` 触发）。

5. 将所有 `return { ... };` 停机分支统一改为 `return finish({ ... });`（共 8 处：超时、LLM 失败、finish 测试通过、finish 测试异常、user_rejected、retryLimit max_iterations、test 成功、末尾 max_iterations）。需先声明 `const result = {...}` 再 `return finish(result)`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/mainLoopEvent.test.ts`
Expected: PASS（6 个用例全过）

- [ ] **Step 5: 回归现有测试**

Run: `npm test`
Expected: 全部通过（现有 29 个 + 新增 6 个）。

- [ ] **Step 6: 构建检查**

Run: `npm run build`
Expected: tsc 编译成功，无类型错误。

- [ ] **Step 7: 提交**

```bash
git add src/agent/mainLoop.ts tests/mainLoopEvent.test.ts
git commit -m "feat(mainLoop): add optional onEvent callback with safeEmit"
```

---

### Task 2: taskId / actionId 统一 UUID

**Files:**
- Modify: `src/agent/mainLoop.ts`（`generateId`）
- Modify: `src/governance/index.ts:161`（actionId 生成）
- Test: `tests/uuid.test.ts`（新建）

**Interfaces:**
- Consumes: 无
- Produces: 无外部接口变更；行为变化为 `task-<uuid>` / `action-<uuid>` 格式。

- [ ] **Step 1: 写失败测试**

新建 `tests/uuid.test.ts`：

```ts
import { createGovernanceEngine, GovernanceEngine } from '../src/governance';

describe('Task 32: UUID actionId / taskId', () => {
  it('治理引擎生成的 actionId 应为 UUID 格式', async () => {
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: { promptFn: async () => 'Y' },
    });
    const result = await gov.checkAction({
      actionType: 'command',
      command: 'sudo npm install',
      description: 'test',
    });
    expect(result.allowed).toBe(true);
    const hitl = gov.getHITLModule();
    expect(hitl.getPendingRequests()).toHaveLength(0);
  });

  it('checkAction 返回 requiresApproval 时能拿到 UUID 格式 actionId', async () => {
    let capturedId: string | undefined;
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: {
        promptFn: async (req) => {
          capturedId = req.actionId;
          return 'N';
        },
      },
    });
    const result = await gov.checkAction({
      actionType: 'command',
      command: 'rm -rf /',
      description: 'test',
    });
    expect(result.allowed).toBe(false);
    expect(capturedId).toBeDefined();
    expect(capturedId!).toMatch(/^action-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('两次审批应生成不同的 actionId（不碰撞）', async () => {
    const ids: string[] = [];
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: {
        promptFn: async (req) => {
          ids.push(req.actionId);
          return 'N';
        },
      },
    });
    await gov.checkAction({ actionType: 'command', command: 'rm -rf /', description: 'a' });
    await gov.checkAction({ actionType: 'command', command: 'rm -rf /', description: 'b' });
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/uuid.test.ts`
Expected: FAIL — `actionId` 为 `action-<数字>`，不匹配 UUID 正则。

- [ ] **Step 3: 实现**

`src/governance/index.ts` 顶部新增 `import * as crypto from 'crypto';`（放在其他 import 之后），将第 161 行的：
```ts
actionId: `action-${Date.now()}`,
```
改为：
```ts
actionId: `action-${crypto.randomUUID()}`,
```

`src/agent/mainLoop.ts` 中，`generateId` 改为：
```ts
import * as crypto from 'crypto';

function generateId(): string {
  return crypto.randomUUID();
}
```
（`taskId` 仍为 `task-${generateId()}`，`action.id` 仍为 `action-${generateId()}`。）

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/uuid.test.ts tests/mainLoop.test.ts tests/governanceEngine.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/governance/index.ts src/agent/mainLoop.ts tests/uuid.test.ts
git commit -m "refactor(core): use crypto.randomUUID for actionId and taskId"
```

---

### Task 3: agent 门面透传 onEvent

**Files:**
- Modify: `src/agent/index.ts`
- Test: `tests/agentEventPassthrough.test.ts`（新建）

**Interfaces:**
- Produces: `AgentSystemOptions.onEvent?: (event: LoopEvent) => void`；`createAgent` 将其转发给 `runMainLoop`。`src/agent/index.ts` 需从 `./mainLoop` 导出 `LoopEvent`。

- [ ] **Step 1: 写失败测试**

新建 `tests/agentEventPassthrough.test.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createAgent } from '../src/agent';
import { LoopEvent } from '../src/agent/mainLoop';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';
import { createGovernanceEngine } from '../src/governance';
import { createMemorySystem } from '../src/memory';

describe('Task 33: createAgent onEvent passthrough', () => {
  jest.setTimeout(30000);

  let testDir: string;
  let projectDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-event-'));
    projectDir = path.join(testDir, 'project');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'),
      JSON.stringify({ name: 'p', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(projectDir, 'test.js'),
      'console.log("ok"); process.exit(0);');
  });

  afterEach(() => {
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('createAgent 应把 onEvent 转发给 runMainLoop', async () => {
    const events: LoopEvent[] = [];
    let callIndex = 0;
    const llmProvider: LLMProvider = {
      chat: async (_m: LLMMessage[]): Promise<LLMResponse> => {
        callIndex++;
        const content = callIndex === 1
          ? JSON.stringify({ action: 'test' })
          : JSON.stringify({ action: 'finish', reason: 'done' });
        return { role: 'assistant', content };
      },
    };
    const agent = createAgent({
      llmProvider,
      governanceEngine: createGovernanceEngine(),
      memorySystem: createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') }),
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      onEvent: (e) => events.push(e),
      testCommand: 'node test.js',
    });

    const result = await agent.run();

    expect(result.success).toBe(true);
    const types = events.map((e) => e.type);
    expect(types[0]).toBe('started');
    expect(types[types.length - 1]).toBe('completed');
  });

  it('不传 onEvent 时 createAgent 行为不变', async () => {
    const agent = createAgent({
      llmProvider: {
        chat: async (): Promise<LLMResponse> => ({ role: 'assistant', content: JSON.stringify({ action: 'test' }) }),
      },
      governanceEngine: createGovernanceEngine(),
      memorySystem: createMemorySystem({ storageDir: path.join(testDir, '.coding-agent') }),
      projectPath: projectDir,
      failingTestOutput: 'test failure',
      testCommand: 'node test.js',
    });
    const result = await agent.run();
    expect(result.success).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/agentEventPassthrough.test.ts`
Expected: FAIL — `onEvent` 不在 `AgentSystemOptions` 类型中（ts 编译错误或行为不变导致断言失败）。

- [ ] **Step 3: 实现**

`src/agent/index.ts`：
1. 将 `import { runMainLoop, MainLoopResult } from './mainLoop';` 改为同时导入 `LoopEvent`：
```ts
import { runMainLoop, MainLoopResult, LoopEvent } from './mainLoop';
```
2. `export { LoopEvent } from './mainLoop';`（加到顶部 re-export 行）。
3. `AgentSystemOptions` 增加 `onEvent?: (event: LoopEvent) => void;`
4. `createAgent` 的 `runMainLoop` 调用中增加 `onEvent: options.onEvent,`

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/agentEventPassthrough.test.ts`
Expected: PASS。

- [ ] **Step 5: 回归**

Run: `npm test`
Expected: 全部通过。

- [ ] **Step 6: 提交**

```bash
git add src/agent/index.ts tests/agentEventPassthrough.test.ts
git commit -m "feat(agent): pass onEvent through createAgent facade"
```

---

### Task 4: ApprovalWaiter（审批等待器）

**Files:**
- Create: `src/web/approvalWaiter.ts`
- Test: `tests/approvalWaiter.test.ts`（新建）

**Interfaces:**
- Produces:
  ```ts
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

  export function createApprovalWaiter(): ApprovalWaiter;

  export function createApprovalWaiterPromptFn(
    waiter: ApprovalWaiter,
    opts: { taskId: string; emit?: (event: LoopEvent) => void }
  ): (request: HITLRequest) => Promise<string>;
  ```
  从 `../types` 导入 `HITLRequest`；从 `../agent/mainLoop` 导入 `LoopEvent`。
  `register` 返回 `Promise<string>`，由 `resolve(actionId, approved)` 真正 resolve 为 `'y'` / `'n'`；超时（`timeoutMs`）后删除条目并 resolve `'n'`（避免死条目）。`resolve` 在条目不存在时返回 `false`（幂等）。

- [ ] **Step 1: 写失败测试**

新建 `tests/approvalWaiter.test.ts`：

```ts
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
    // register-before-emit：事件发出时条目必须已注册，前端收到事件即可立即通过接口 resolve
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/approvalWaiter.test.ts`
Expected: FAIL — 模块不存在。

- [ ] **Step 3: 实现**

新建 `src/web/approvalWaiter.ts`：

```ts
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
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/approvalWaiter.test.ts`
Expected: PASS（7 个用例）。

- [ ] **Step 5: 构建检查**

Run: `npm run build`
Expected: 成功。

- [ ] **Step 6: 提交**

```bash
git add src/web/approvalWaiter.ts tests/approvalWaiter.test.ts
git commit -m "feat(web): add ApprovalWaiter and approval_pending promptFn"
```

---

### Task 5: Bearer Token 鉴权中间件

**Files:**
- Create: `src/web/auth.ts`
- Test: `tests/auth.test.ts`（新建）

**Interfaces:**
- Produces: `export function createAuthMiddleware(expectedToken: string): (req: express.Request, res: express.Response, next: express.NextFunction) => void`。`expectedToken` 为空时拒绝所有请求（安全默认）。

- [ ] **Step 1: 安装依赖并写失败测试**

先安装 express 类型（运行时依赖在 Task 9 安装；类型可先装）：
```bash
npm install --save-dev @types/express
```

新建 `tests/auth.test.ts`：

```ts
import express from 'express';
import request from 'supertest';
import { createAuthMiddleware } from '../src/web/auth';

function buildApp(token: string): express.Express {
  const app = express();
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.use(createAuthMiddleware(token));
  app.get('/api/ping', (_req, res) => res.json({ ok: true }));
  return app;
}

describe('Task 35: Bearer Token auth middleware', () => {
  it('/healthz 不鉴权', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
  });

  it('无 token 访问 /api/* 返回 401', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping');
    expect(res.status).toBe(401);
  });

  it('错误 token 返回 401', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer wrong');
    expect(res.status).toBe(401);
  });

  it('正确 token 返回 200', async () => {
    const app = buildApp('secret-token');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer secret-token');
    expect(res.status).toBe(200);
  });

  it('expectedToken 为空时拒绝所有 /api/* 请求', async () => {
    const app = buildApp('');
    const res = await request(app).get('/api/ping').set('Authorization', 'Bearer anything');
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/auth.test.ts`
Expected: FAIL — `src/web/auth.ts` 不存在，supertest 未安装。

若报 supertest 缺失，先安装：
```bash
npm install --save-dev supertest @types/supertest
```

- [ ] **Step 3: 实现**

新建 `src/web/auth.ts`：

```ts
import { Request, Response, NextFunction } from 'express';

export function createAuthMiddleware(
  expectedToken: string
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization;
    if (expectedToken && auth === `Bearer ${expectedToken}`) {
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/auth.test.ts`
Expected: PASS（5 个用例）。

- [ ] **Step 5: 提交**

```bash
git add package.json package-lock.json src/web/auth.ts tests/auth.test.ts
git commit -m "feat(web): add Bearer Token auth middleware"
```

---

### Task 6: 沙箱副本模块

**Files:**
- Create: `src/web/sandbox.ts`
- Test: `tests/sandbox.test.ts`（新建）

**Interfaces:**
- Produces:
  ```ts
  export interface Sandbox {
    path: string;
    cleanup(): Promise<void>;
  }
  export async function createSandbox(templateDir: string, workRoot?: string): Promise<Sandbox>;
  ```
  复制 `templateDir` 到 `workRoot ?? os.tmpdir()` 下新建的唯一目录（如 `coding-agent-web-<uuid>`）；`cleanup()` 递归删除。复制失败必须保证不残留（先建 target 再复制，失败时清理）。

- [ ] **Step 1: 写失败测试**

新建 `tests/sandbox.test.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createSandbox } from '../src/web/sandbox';

describe('Task 36: sandbox', () => {
  let workRoot: string;
  let templateDir: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-work-'));
    templateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-tpl-'));
    fs.mkdirSync(path.join(templateDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(templateDir, 'package.json'), '{}');
    fs.writeFileSync(path.join(templateDir, 'src', 'app.js'), 'module.exports = 1;');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templateDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('应复制模板内容到沙箱目录', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    expect(fs.existsSync(path.join(sb.path, 'package.json'))).toBe(true);
    expect(fs.existsSync(path.join(sb.path, 'src', 'app.js'))).toBe(true);
    expect(fs.readFileSync(path.join(sb.path, 'src', 'app.js'), 'utf-8')).toBe('module.exports = 1;');
    expect(sb.path.startsWith(workRoot)).toBe(true);
    await sb.cleanup();
  });

  it('cleanup 应删除沙箱目录', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    expect(fs.existsSync(sb.path)).toBe(true);
    await sb.cleanup();
    expect(fs.existsSync(sb.path)).toBe(false);
  });

  it('模板不存在的目录应报错且不残留', async () => {
    await expect(createSandbox(path.join(templateDir, 'nope'), workRoot)).rejects.toThrow();
    const leftovers = fs.readdirSync(workRoot).filter((n) => n.startsWith('coding-agent-web-'));
    expect(leftovers).toHaveLength(0);
  });

  it('模板内容修改不影响原模板', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    fs.writeFileSync(path.join(sb.path, 'src', 'app.js'), 'changed');
    expect(fs.readFileSync(path.join(templateDir, 'src', 'app.js'), 'utf-8')).toBe('module.exports = 1;');
    await sb.cleanup();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/sandbox.test.ts`
Expected: FAIL — 模块不存在。

- [ ] **Step 3: 实现**

新建 `src/web/sandbox.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';

export interface Sandbox {
  path: string;
  cleanup(): Promise<void>;
}

export async function createSandbox(templateDir: string, workRoot?: string): Promise<Sandbox> {
  const root = workRoot ?? os.tmpdir();
  const target = path.join(root, `coding-agent-web-${crypto.randomUUID()}`);
  try {
    await fs.promises.mkdir(root, { recursive: true });
    await fs.promises.cp(templateDir, target, { recursive: true });
  } catch (error) {
    try {
      await fs.promises.rm(target, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure on error path
    }
    throw error;
  }

  return {
    path: target,
    async cleanup(): Promise<void> {
      try {
        await fs.promises.rm(target, { recursive: true, force: true });
      } catch {
        // ignore cleanup failure
      }
    },
  };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/sandbox.test.ts`
Expected: PASS（4 个用例）。

- [ ] **Step 5: 提交**

```bash
git add src/web/sandbox.ts tests/sandbox.test.ts
git commit -m "feat(web): add sandbox copy/cleanup module"
```

---

### Task 7: 内存任务队列与状态机

**Files:**
- Create: `src/web/taskManager.ts`
- Test: `tests/taskManager.test.ts`（新建）

**Interfaces:**
- Produces:
  ```ts
  import { MainLoopResult } from '../agent/mainLoop';
  import { LoopEvent } from '../agent/mainLoop';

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
    maxActive?: number; // 默认 3
  }

  export interface TaskManager {
    create(projectId: string): { taskId: string } | { error: 'queue_full' };
    get(taskId: string): Task | undefined;
    getActiveCount(): number;
  }

  export function createTaskManager(options: TaskManagerOptions): TaskManager;
  ```
  语义：`create` 时若 `queued + running` 总数 ≥ `maxActive` 返回 `{ error: 'queue_full' }`；否则创建 `queued` 任务入 FIFO，随后自动 pump：取出队首置 `running`，执行 executor，完成后置 `completed/failed`，再 pump 下一个。`pushEvent` 把事件追加到当前任务的 `events` 并更新 `updatedAt`。executor 抛异常时任务置 `failed` 且 `error` 记录。

- [ ] **Step 1: 写失败测试**

新建 `tests/taskManager.test.ts`：

```ts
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

    const executor: TaskExecutor = async (taskId) => {
      if (taskId === 'task-1') {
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
    const t1Id = t1.taskId!;
    const t2Id = t2.taskId!;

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
    const executor: TaskExecutor = async (taskId) => {
      if (taskId === 'task-1') {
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
    const id = r.taskId!;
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
    const id = r.taskId!;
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/taskManager.test.ts`
Expected: FAIL — 模块不存在。

- [ ] **Step 3: 实现**

新建 `src/web/taskManager.ts`：

```ts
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
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/taskManager.test.ts`
Expected: PASS（5 个用例）。

- [ ] **Step 5: 提交**

```bash
git add src/web/taskManager.ts tests/taskManager.test.ts
git commit -m "feat(web): add in-memory serial task manager"
```

---

### Task 8: buildAgent 依赖装配（LLM 选择 + 沙箱 + failingTestOutput）

**Files:**
- Create: `src/web/buildAgent.ts`
- Test: `tests/buildAgent.test.ts`（新建）

**Interfaces:**
- Consumes: `createSandbox`（Task 6）、`createApprovalWaiter` / `createApprovalWaiterPromptFn`（Task 4）、`createTaskManager` 的 `TaskExecutor`（Task 7）。
- Produces:
  ```ts
  export interface BuildAgentOptions {
    templatesRoot: string;      // 指向 examples/ 目录
    workRoot?: string;          // 沙箱根目录（测试注入临时目录）
    waiter: ApprovalWaiter;     // 由 server.ts 创建并注入的唯一审批等待器
    llmProvider?: LLMProvider;  // 测试注入 mock；生产默认仅读 CODING_AGENT_API_KEY，缺失 → mock
    acquireFailingTestOutput?: (sandboxPath: string) => Promise<string>; // 测试注入；生产默认执行 npm test
    hitlTimeoutMs?: number;     // 默认 30000
    testCommand?: string;       // 默认 'npm test'
    maxIterations?: number;     // 默认 10
  }
  export function createTaskExecutor(options: BuildAgentOptions): TaskExecutor;
  ```
  行为：按 `projectId` 找到 `templatesRoot/<projectId>`，`createSandbox` 复制；用 `acquireFailingTestOutput`（默认在沙箱内 `runTests({ projectPath })` 取 stdout）得到 `failingTestOutput`；LLM 选择：注入的优先，否则 `process.env.CODING_AGENT_API_KEY` 存在 → `createLLMProvider({ type: 'openai', openai: { apiKey } })`，否则 **必须** `createLLMProvider({ type: 'mock' })`（**只读 `CODING_AGENT_API_KEY`，绝不回退 `OPENAI_API_KEY`**）；用 `createApprovalWaiterPromptFn(waiter, ...)` 注入 HITL；`createAgent({ ..., onEvent })`；执行 `agent.run()`；finally 中 `sandbox.cleanup()`。
  **审批等待器唯一性约束**：`ApprovalWaiter` 由 `server.ts` 创建，通过 `BuildAgentOptions.waiter` 注入 `createTaskExecutor()`。`createTaskExecutor` 内部**不得**再 `createApprovalWaiter()`，否则 Web `/api/approvals/:id` 与 agent 等待的 Promise 不是同一对象，审批不生效。

- [ ] **Step 1: 安装运行时依赖并写失败测试**

安装 express 运行时依赖（buildAgent 不直接用，但 Task 9 server 需要，先统一安装避免后续多次 npm ci）：
```bash
npm install express
```

新建 `tests/buildAgent.test.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createTaskExecutor } from '../src/web/buildAgent';
import { createApprovalWaiter } from '../src/web/approvalWaiter';
import { LLMProvider, LLMMessage, LLMResponse } from '../src/llm';

describe('Task 38: buildAgent createTaskExecutor', () => {
  jest.setTimeout(30000);

  let workRoot: string;
  let templatesRoot: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'buildagent-work-'));
    templatesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'buildagent-tpl-'));
    // 模板：simple-bug
    const tpl = path.join(templatesRoot, 'simple-bug');
    fs.mkdirSync(path.join(tpl, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tpl, 'package.json'),
      JSON.stringify({ name: 'simple-bug', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(tpl, 'test.js'),
      'const a = require("./src/app"); if (a.value !== 42) { console.error("FAIL"); process.exit(1); } console.log("PASS"); process.exit(0);');
    fs.writeFileSync(path.join(tpl, 'src', 'app.js'), 'module.exports = { value: 0 };');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templatesRoot, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function sequentialLLM(responses: string[]): LLMProvider {
    let i = 0;
    return {
      chat: async (): Promise<LLMResponse> => {
        const content = responses[i] !== undefined ? responses[i] : responses[responses.length - 1];
        i++;
        return { role: 'assistant', content };
      },
    };
  }

  it('应复制模板到沙箱、执行 mock LLM 流程并完成', async () => {
    const llm = sequentialLLM([
      JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' }),
      JSON.stringify({ action: 'test' }),
    ]);
    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter: createApprovalWaiter(),
      llmProvider: llm,
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
    const events: string[] = [];
    const result = await executor('task-1', 'simple-bug', {
      pushEvent: (e) => events.push(e.type),
    });

    expect(result.success).toBe(true);
    expect(events[0]).toBe('started');
    expect(events[events.length - 1]).toBe('completed');
    // 沙箱已清理，模板未污染
    const sandboxLeftovers = fs.readdirSync(workRoot).filter((n) => n.startsWith('coding-agent-web-'));
    expect(sandboxLeftovers).toHaveLength(0);
  });

  it('治理拦截危险命令时发出 approval_pending，批准后继续', async () => {
    const waiter = createApprovalWaiter();
    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter,
      hitlTimeoutMs: 5000,
      llmProvider: sequentialLLM([
        JSON.stringify({ action: 'write', filePath: 'package.json', content: '{}' }),
        JSON.stringify({ action: 'test' }),
      ]),
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
    const events: string[] = [];
    let pendingActionId: string | undefined;

    const runPromise = executor('task-2', 'simple-bug', {
      pushEvent: (e) => {
        events.push(e.type);
        if (e.type === 'approval_pending') {
          pendingActionId = e.actionId;
        }
      },
    });

    // 等待 approval_pending 出现（包 protected file 的 write 需要审批）
    for (let i = 0; i < 50 && !pendingActionId; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(pendingActionId).toBeDefined();
    expect(events).toContain('approval_pending');
    const approved = waiter.resolve(pendingActionId!, true);
    expect(approved).toBe(true);

    const result = await runPromise;
    expect(result.success).toBe(true);
    expect(events[events.length - 1]).toBe('completed');
  });

  it('未配置 key 且未注入 LLM 时应使用 mock（确定性，不发起外部调用）', async () => {
    const prevKey = process.env.CODING_AGENT_API_KEY;
    delete process.env.CODING_AGENT_API_KEY;

    const executor = createTaskExecutor({
      templatesRoot,
      workRoot,
      waiter: createApprovalWaiter(),
      acquireFailingTestOutput: async () => 'FAIL: x',
      testCommand: 'node test.js',
    });
    // mock LLM 默认返回非 JSON，主循环会持续解析失败直至 max_iterations
    const result = await executor('task-3', 'simple-bug', { pushEvent: () => {} });
    expect(result.status).toBe('max_iterations');

    if (prevKey !== undefined) process.env.CODING_AGENT_API_KEY = prevKey;
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/buildAgent.test.ts`
Expected: FAIL — `src/web/buildAgent.ts` 不存在。

- [ ] **Step 3: 实现**

新建 `src/web/buildAgent.ts`：

```ts
import * as path from 'path';
import { createSandbox } from './sandbox';
import { ApprovalWaiter, createApprovalWaiterPromptFn } from './approvalWaiter';
import { createTaskManager, TaskExecutor } from './taskManager';
import { createAgent } from '../agent';
import { createLLMProvider, LLMProvider } from '../llm';
import { createGovernanceEngine } from '../governance';
import { createMemorySystem } from '../memory';
import { runTests } from '../tools/runTests';

export interface BuildAgentOptions {
  templatesRoot: string;
  workRoot?: string;
  waiter: ApprovalWaiter; // server.ts 创建并注入的唯一审批等待器，createTaskExecutor 内部不得再创建
  llmProvider?: LLMProvider;
  acquireFailingTestOutput?: (sandboxPath: string) => Promise<string>;
  hitlTimeoutMs?: number;
  testCommand?: string;
  maxIterations?: number;
}

async function defaultAcquireFailingTestOutput(sandboxPath: string): Promise<string> {
  const result = await runTests({ projectPath: sandboxPath });
  return (result.stdout || result.stderr || 'no test output').trim();
}

export function createTaskExecutor(options: BuildAgentOptions): TaskExecutor {
  return async (taskId, projectId, ctx): ReturnType<TaskExecutor> => {
    const templateDir = path.join(options.templatesRoot, projectId);
    const sandbox = await createSandbox(templateDir, options.workRoot);
    try {
      const acquire = options.acquireFailingTestOutput ?? defaultAcquireFailingTestOutput;
      const failingTestOutput = await acquire(sandbox.path);

      // 只读 CODING_AGENT_API_KEY；缺失一律 mock，绝不回退 OPENAI_API_KEY
      const llmProvider =
        options.llmProvider ??
        (process.env.CODING_AGENT_API_KEY
          ? createLLMProvider({ type: 'openai', openai: { apiKey: process.env.CODING_AGENT_API_KEY } })
          : createLLMProvider({ type: 'mock' }));

      const governanceEngine = createGovernanceEngine({
        hitlOptions: {
          promptFn: createApprovalWaiterPromptFn(options.waiter, {
            taskId,
            emit: (e) => ctx.pushEvent(e),
            timeoutMs: options.hitlTimeoutMs ?? 30000,
          }),
          timeoutMs: options.hitlTimeoutMs ?? 30000,
        },
      });

      const memorySystem = createMemorySystem({
        storageDir: path.join(sandbox.path, '.coding-agent'),
      });

      const agent = createAgent({
        llmProvider,
        governanceEngine,
        memorySystem,
        projectPath: sandbox.path,
        failingTestOutput,
        onEvent: (e) => ctx.pushEvent(e),
        testCommand: options.testCommand,
        maxIterations: options.maxIterations,
      });

      return await agent.run();
    } finally {
      await sandbox.cleanup();
    }
  };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/buildAgent.test.ts`
Expected: PASS（3 个用例）。

- [ ] **Step 5: 构建检查 + 回归**

Run: `npm run build && npm test`
Expected: 构建成功，全部测试通过。

- [ ] **Step 6: 提交**

```bash
git add package.json package-lock.json src/web/buildAgent.ts tests/buildAgent.test.ts
git commit -m "feat(web): add buildAgent task executor with sandbox + LLM selection"
```

---

### Task 9: Express 服务（server.ts）

**Files:**
- Create: `src/web/server.ts`
- Create: `src/web/index.ts`（导出）
- Modify: `src/index.ts`（可选导出 web 入口）
- Test: `tests/server.test.ts`（新建）

**Interfaces:**
- Consumes: `createAuthMiddleware`（Task 5）、`createTaskManager`（Task 7）、`createTaskExecutor`（Task 8）、`createApprovalWaiter`（Task 4）、静态 `src/web/public/index.html`（Task 10，先用占位文件）。
- Produces:
  ```ts
  export interface ServerOptions {
    authToken: string;
    templatesRoot: string;
    workRoot?: string;
    maxActive?: number;
    hitlTimeoutMs?: number;
    llmProvider?: LLMProvider;
    acquireFailingTestOutput?: (sandboxPath: string) => Promise<string>;
    testCommand?: string;
    maxIterations?: number;
    publicDir: string;
  }
  export function createApp(options: ServerOptions): express.Express;
  export function startServer(): void; // 读 env，监听 0.0.0.0:${PORT}
  ```
  路由：
  - `GET /healthz` → `{ ok: true }`（不鉴权）
  - `app.use('/api', createAuthMiddleware(authToken))` 之后：
    - `POST /api/tasks`：body `{ projectId }`；projectId 不在白名单（`simple-bug` / `complex-bug`）→ 400；`create` 返回 `queue_full` → 429；成功 → 201 `{ taskId }`
    - `GET /api/tasks/:id`：任务不存在 → 404；返回任务对象（含 events）
    - `POST /api/approvals/:id`：body `{ approved: boolean }`；`waiter.resolve(id, approved)` 返回 false → 404（已过期/不存在）；成功 → 200 `{ ok: true }`
  - 静态：`express.static(publicDir)`

- [ ] **Step 1: 准备占位静态页并写失败测试**

创建 `src/web/public/index.html`（最小占位，Task 10 完整实现）：
```html
<!DOCTYPE html>
<html lang="zh">
<head><meta charset="UTF-8"><title>Coding Agent Harness</title></head>
<body><h1>Coding Agent Harness WebUI</h1><div id="app">placeholder</div></body>
</html>
```

新建 `tests/server.test.ts`：

```ts
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/web/server';
import { LLMProvider, LLMResponse } from '../src/llm';

describe('Task 39: web server', () => {
  jest.setTimeout(60000);

  let workRoot: string;
  let templatesRoot: string;
  let publicDir: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'server-work-'));
    templatesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'server-tpl-'));
    publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-pub-'));
    const tpl = path.join(templatesRoot, 'simple-bug');
    fs.mkdirSync(path.join(tpl, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tpl, 'package.json'),
      JSON.stringify({ name: 'simple-bug', scripts: { test: 'node test.js' } }));
    fs.writeFileSync(path.join(tpl, 'test.js'),
      'const a = require("./src/app"); if (a.value !== 42) { console.error("FAIL"); process.exit(1); } console.log("PASS"); process.exit(0);');
    fs.writeFileSync(path.join(tpl, 'src', 'app.js'), 'module.exports = { value: 0 };');
    fs.writeFileSync(path.join(publicDir, 'index.html'), '<h1>hi</h1>');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templatesRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(publicDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function mockLLM(): LLMProvider {
    let i = 0;
    return {
      chat: async (): Promise<LLMResponse> => {
        i++;
        const content = i === 1
          ? JSON.stringify({ action: 'write', filePath: 'src/app.js', content: 'module.exports = { value: 42 };' })
          : JSON.stringify({ action: 'test' });
        return { role: 'assistant', content };
      },
    };
  }

  function buildApp() {
    return createApp({
      authToken: 'secret-token',
      templatesRoot,
      workRoot,
      publicDir,
      llmProvider: mockLLM(),
      acquireFailingTestOutput: async () => 'FAIL: expected 42 but got 0',
      testCommand: 'node test.js',
    });
  }

  it('GET /healthz 返回 200（不鉴权）', async () => {
    const app = buildApp();
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('无 token 创建任务返回 401', async () => {
    const app = buildApp();
    const res = await request(app).post('/api/tasks').send({ projectId: 'simple-bug' });
    expect(res.status).toBe(401);
  });

  it('非法 projectId 返回 400', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', 'Bearer secret-token')
      .send({ projectId: 'not-a-project' });
    expect(res.status).toBe(400);
  });

  it('应完成创建 → 轮询 → 审批 → 完成 全流程', async () => {
    const app = buildApp();
    const auth = { Authorization: 'Bearer secret-token' };

    const createRes = await request(app).post('/api/tasks').set(auth).send({ projectId: 'simple-bug' });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.taskId;

    // 轮询到 completed 或 approval_pending
    let pendingActionId: string | undefined;
    let finalTask: any;
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      expect(getRes.status).toBe(200);
      const task = getRes.body;
      if (!pendingActionId) {
        const ev = (task.events || []).find((e: any) => e.type === 'approval_pending');
        if (ev) pendingActionId = ev.actionId;
      }
      if (task.status === 'completed' || task.status === 'failed') {
        finalTask = task;
        break;
      }
    }
    // 审批
    expect(pendingActionId).toBeDefined();
    const approveRes = await request(app)
      .post(`/api/approvals/${pendingActionId}`)
      .set(auth)
      .send({ approved: true });
    expect(approveRes.status).toBe(200);

    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const getRes = await request(app).get(`/api/tasks/${taskId}`).set(auth);
      finalTask = getRes.body;
      if (finalTask.status === 'completed' || finalTask.status === 'failed') break;
    }
    expect(finalTask.status).toBe('completed');
    expect(finalTask.result.success).toBe(true);
    const types = finalTask.events.map((e: any) => e.type);
    expect(types[0]).toBe('started');
    expect(types).toContain('approval_pending');
    expect(types[types.length - 1]).toBe('completed');
  });

  it('审批不存在的 actionId 返回 404', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/approvals/nope')
      .set('Authorization', 'Bearer secret-token')
      .send({ approved: true });
    expect(res.status).toBe(404);
  });

  it('GET / 返回静态页', async () => {
    const app = buildApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<h1>hi</h1>');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx jest tests/server.test.ts`
Expected: FAIL — `src/web/server.ts` 不存在。

- [ ] **Step 3: 实现**

新建 `src/web/server.ts`：

```ts
import * as path from 'path';
import express, { Request, Response } from 'express';
import { createAuthMiddleware } from './auth';
import { createTaskManager, TaskManager } from './taskManager';
import { createTaskExecutor, BuildAgentOptions } from './buildAgent';
import { createApprovalWaiter, ApprovalWaiter } from './approvalWaiter';
import { LLMProvider } from '../llm';

const ALLOWED_PROJECTS = new Set(['simple-bug', 'complex-bug']);

export interface ServerOptions extends Omit<BuildAgentOptions, 'waiter'> {
  authToken: string;
  publicDir: string;
}

export function createApp(options: ServerOptions): express.Express {
  const waiter: ApprovalWaiter = createApprovalWaiter();
  const taskManager: TaskManager = createTaskManager({
    executor: createTaskExecutor({ ...options, waiter }), // 同一 waiter 注入 executor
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
    const task = taskManager.get(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  });

  app.post('/api/approvals/:id', (req: Request, res: Response) => {
    const approved = req.body?.approved === true;
    const resolved = waiter.resolve(req.params.id, approved);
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
    // eslint-disable-next-line no-console
    console.log(`Coding Agent Harness WebUI listening on port ${port}`);
  });
}
```

新建 `src/web/index.ts`：
```ts
export { createApp, startServer, ServerOptions } from './server';
export { createTaskExecutor, BuildAgentOptions } from './buildAgent';
export { createTaskManager, TaskManager, Task, TaskExecutor } from './taskManager';
export { createApprovalWaiter, ApprovalWaiter, createApprovalWaiterPromptFn } from './approvalWaiter';
export { createAuthMiddleware } from './auth';
export { createSandbox, Sandbox } from './sandbox';
```

`src/index.ts`（现有主入口）末尾追加：
```ts
export * from './web';
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx jest tests/server.test.ts`
Expected: PASS（6 个用例）。

- [ ] **Step 5: 构建检查**

Run: `npm run build`
Expected: 成功（注意 `src/web/public` 是 HTML，不参与 tsc 编译，`dist/web/public` 不存在——静态目录需在运行时显式提供，测试已用 `publicDir` 注入；Docker 里用 `PUBLIC_DIR` 指向拷贝位置，见 Task 11）。

- [ ] **Step 6: 提交**

```bash
git add src/web/server.ts src/web/index.ts src/index.ts src/web/public/index.html tests/server.test.ts
git commit -m "feat(web): add Express server with auth, task queue, and approval API"
```

---

### Task 10: 单页前端（index.html）

**Files:**
- Modify: `src/web/public/index.html`（完整实现）

**Interfaces:**
- Consumes: `POST /api/tasks`、`GET /api/tasks/:id`、`POST /api/approvals/:id`、`/healthz`。
- Produces: 单页原生 JS 前端，无构建步骤。

- [ ] **Step 1: 实现（无前置测试，属静态内容；通过手动 + server.test 的静态断言覆盖）**

完整重写 `src/web/public/index.html`：

```html
<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Coding Agent Harness WebUI</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 860px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; }
    h1 { font-size: 1.4rem; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 16px; margin: 12px 0; }
    input, select, button { padding: 8px; border-radius: 6px; border: 1px solid #475569; background: #0f172a; color: #e2e8f0; margin-right: 8px; }
    button { cursor: pointer; background: #2563eb; border: none; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    .ev { border-left: 3px solid #475569; padding-left: 10px; margin: 8px 0; font-size: .9rem; white-space: pre-wrap; word-break: break-word; }
    .ev.approval { border-color: #f59e0b; background: #3b2f10; padding: 10px; border-radius: 6px; }
    .ev.completed { border-color: #22c55e; }
    .ev.failed { border-color: #ef4444; }
    .badge { display: inline-block; font-size: .75rem; padding: 2px 8px; border-radius: 10px; background: #334155; }
    .warn { background: #431407; border: 1px solid #f59e0b; color: #fcd34d; padding: 10px; border-radius: 6px; font-size: .85rem; }
    .status { font-weight: 600; }
  </style>
</head>
<body>
  <h1>Coding Agent Harness WebUI</h1>
  <p>受控演示版：单实例、单任务串行、内存状态（重启即丢）。</p>
  <div class="warn">
    <strong>安全边界：</strong>命令黑名单与 tmp 副本<em>不是安全隔离</em>。请勿在容器内放置高价值凭据，禁止扩为多实例。访问全部 API 需 Bearer Token。
  </div>

  <div class="card">
    <label>访问 Token（存于 localStorage）：</label>
    <input id="token" type="password" placeholder="WEB_AUTH_TOKEN" />
    <button id="saveToken">保存 Token</button>
    <span id="tokenStatus" style="margin-left:8px;font-size:.8rem;"></span>
  </div>

  <div class="card">
    <label>项目：</label>
    <select id="project">
      <option value="simple-bug">simple-bug</option>
      <option value="complex-bug">complex-bug</option>
    </select>
    <button id="start">开始修复</button>
    <span id="queueStatus" class="status"></span>
  </div>

  <div id="timeline"></div>

  <script>
    const tokenInput = document.getElementById('token');
    const saveBtn = document.getElementById('saveToken');
    const startBtn = document.getElementById('start');
    const projectSelect = document.getElementById('project');
    const timeline = document.getElementById('timeline');
    const queueStatus = document.getElementById('queueStatus');
    const tokenStatus = document.getElementById('tokenStatus');

    let token = localStorage.getItem('webui_token') || '';
    let pollTimer = null;
    let currentTaskId = null;

    function setTokenStatus(msg) { tokenStatus.textContent = msg; }
    function authHeaders() {
      return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token };
    }
    function appendEvent(ev) {
      const div = document.createElement('div');
      div.className = 'ev ' + ev.type;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = ev.type;
      div.appendChild(badge);
      const body = document.createElement('div');
      if (ev.type === 'started') body.textContent = '任务开始';
      else if (ev.type === 'llm_response') body.textContent = 'LLM 响应: ' + ev.content;
      else if (ev.type === 'action_proposed') body.textContent = '提议动作: ' + (ev.action ? ev.action.type : '?');
      else if (ev.type === 'action_result') body.textContent = '动作结果: ' + JSON.stringify(ev.result && ev.result.result || ev.result);
      else if (ev.type === 'approval_pending') {
        body.textContent = '⚠ 待审批: ' + (ev.request && ev.request.description || ev.description);
        const approve = document.createElement('button');
        approve.textContent = '批准';
        approve.onclick = () => resolveApproval(ev.actionId, true);
        const reject = document.createElement('button');
        reject.textContent = '拒绝';
        reject.style.background = '#dc2626';
        reject.onclick = () => resolveApproval(ev.actionId, false);
        body.appendChild(approve);
        body.appendChild(reject);
      }
      else if (ev.type === 'completed') {
        const r = ev.result || {};
        body.textContent = '✔ 修复完成: status=' + r.status + ', iterations=' + r.iterations;
      }
      else if (ev.type === 'failed') {
        const r = ev.result || {};
        body.textContent = '✘ 修复失败: status=' + r.status + (r.error ? ', ' + r.error : '');
      }
      div.appendChild(body);
      timeline.appendChild(div);
    }
    async function resolveApproval(actionId, approved) {
      try {
        const res = await fetch('/api/approvals/' + actionId, {
          method: 'POST', headers: authHeaders(), body: JSON.stringify({ approved }),
        });
        if (!res.ok) { const j = await res.json().catch(() => ({})); alert('审批失败: ' + (j.error || res.status)); }
      } catch (e) { alert('审批请求出错: ' + e.message); }
    }
    async function poll() {
      if (!currentTaskId) return;
      try {
        const res = await fetch('/api/tasks/' + currentTaskId, { headers: authHeaders() });
        if (res.status === 401) { stopPolling(); alert('Token 无效，请重新保存'); return; }
        if (!res.ok) return;
        const task = await res.json();
        queueStatus.textContent = '状态: ' + task.status;
        // 重新渲染时间线（简单起见）
        timeline.innerHTML = '';
        (task.events || []).forEach(appendEvent);
        if (task.status === 'completed' || task.status === 'failed') stopPolling();
      } catch (e) { /* transient */ }
    }
    function startPolling(taskId) {
      currentTaskId = taskId;
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = setInterval(poll, 1200);
      poll();
    }
    function stopPolling() {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      currentTaskId = null;
    }
    tokenInput.value = token;
    if (token) setTokenStatus('已保存');
    saveBtn.onclick = () => {
      token = tokenInput.value.trim();
      localStorage.setItem('webui_token', token);
      setTokenStatus(token ? '已保存' : '已清空');
    };
    startBtn.onclick = async () => {
      if (!token) { alert('请先保存访问 Token'); return; }
      timeline.innerHTML = '';
      startBtn.disabled = true;
      try {
        const res = await fetch('/api/tasks', {
          method: 'POST', headers: authHeaders(), body: JSON.stringify({ projectId: projectSelect.value }),
        });
        if (res.status === 401) { alert('Token 无效'); startBtn.disabled = false; return; }
        if (res.status === 429) { alert('队列已满，请稍后再试'); startBtn.disabled = false; return; }
        if (!res.ok) { alert('创建任务失败: ' + res.status); startBtn.disabled = false; return; }
        const data = await res.json();
        startPolling(data.taskId);
      } catch (e) { alert('请求出错: ' + e.message); startBtn.disabled = false; }
    };
  </script>
</body>
</html>
```

- [ ] **Step 2: 验证**

Run: `npx jest tests/server.test.ts`
Expected: PASS（静态页仍被 `/` 路由服务）。

- [ ] **Step 3: 提交**

```bash
git add src/web/public/index.html
git commit -m "feat(web): implement single-page frontend"
```

---

### Task 11: 多阶段 Dockerfile 与部署配置

**Files:**
- Modify: `Dockerfile`
- Create: `render.yaml`
- Modify: `.gitignore`（新增 `dist/` 已在其中，无需改）

**Interfaces:**
- Produces: 多阶段构建镜像；入口 `node dist/web/server.js`；`render.yaml` 提供 Render Blueprint 部署。

- [ ] **Step 1: 重写 Dockerfile**

```dockerfile
# ---- build ----
FROM node:18-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ---- runtime ----
FROM node:18-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist/ ./dist/
COPY bin/ ./bin/
COPY config/ ./config/
COPY examples/ ./examples/
# 模板无 lockfile 且 jest 位于 devDependencies（scripts.test = jest），
# 沙箱内需运行 npm test → 必须保留 devDependencies，故用 npm install 而非 --omit=dev
WORKDIR /app/examples/simple-bug
RUN npm install
WORKDIR /app/examples/complex-bug
RUN npm install
WORKDIR /app
ENV NODE_ENV=production
EXPOSE 3000
ENTRYPOINT ["node", "dist/web/server.js"]
```

说明：`dist/web/server.js` 中 `publicDir` 默认 `path.join(__dirname, 'public')` → `/app/dist/web/public`，而 HTML 未被 tsc 编译进 `dist`。故运行时需显式设置 `PUBLIC_DIR`。Dockerfile 增加一行拷贝并在运行时设置环境变量：

```dockerfile
COPY --from=build /app/src/web/public/ ./dist/web/public/
```

（即上述 Dockerfile 中 `COPY bin/` 前追加一行。）`startServer` 中 `publicDir` 默认值改为 `path.join(__dirname, 'public')` 即可命中 `/app/dist/web/public`。

- [ ] **Step 2: 创建 render.yaml**

```yaml
services:
  - type: web
    name: coding-agent-harness
    runtime: docker
    plan: free
    dockerfilePath: ./Dockerfile
    healthCheckPath: /healthz
    envVars:
      - key: WEB_AUTH_TOKEN
        sync: false
      - key: CODING_AGENT_API_KEY
        sync: false
      - key: PORT
        value: 3000
```

- [ ] **Step 3: 本地构建验证**

Run: `docker build -t coding-agent-harness .`
Expected: 构建成功；`docker run --rm -e WEB_AUTH_TOKEN=test -p 3000:3000 coding-agent-harness` 启动后 `curl http://localhost:3000/healthz` 返回 `{"ok":true}`（若本机无 Docker，则记入 AGENT_LOG 待部署环境验证）。

- [ ] **Step 4: 提交**

```bash
git add Dockerfile render.yaml
git commit -m "chore(docker): multi-stage build and render blueprint"
```

---

### Task 12: GitHub Actions CI + README 文档

**Files:**
- Create: `.github/workflows/ci.yml`
- Delete: `.gitlab-ci.yml`
- Modify: `README.md`

**Interfaces:**
- Produces: GitHub Actions 工作流含 `unit-test`（npm test + build）与 `build`（Docker build 验证）两个 job；README 新增「线上 WebUI」「部署架构与 CI/CD」「安全边界（重要）」章节。

> **仓库/CI 决策（用户确认）**：Render 从 GitHub 自动部署，故 **GitHub 为主仓库**；CI 用 **GitHub Actions**（GitHub 托管 Runner）。删除 `.gitlab-ci.yml` 以免误导——GitLab Runner 只监控 GitLab 仓库，对 GitHub 仓库不生效。若未来需要 GitLab 镜像，另行配置 gitlab.com 镜像 + 独立 GitLab CI，与本文互不影响。

- [ ] **Step 1: 新建 .github/workflows/ci.yml**

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  unit-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 18
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build

  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t coding-agent-harness:${GITHUB_SHA} .
```

说明：**GitHub 托管 Runner（ubuntu-latest）自带 Docker daemon**，`docker build` 直接可用，**不需要 Docker-in-Docker/privileged 模式**。若改用**自托管 Runner**，则须满足：Runner 所在主机已安装 Docker 且当前用户可访问 daemon（docker 组/socket 权限），`docker build` 能直接执行；如需隔离可再引入 dind 容器并设置 `DOCKER_HOST=tcp://docker:2375`、`DOCKER_TLS_CERTDIR=""`（或完整 TLS 证书）。`build` job 只验证镜像可构建，不推送镜像，故无需配置镜像仓库凭据。

- [ ] **Step 2: 删除 .gitlab-ci.yml**

```bash
git rm .gitlab-ci.yml
```

- [ ] **Step 3: 更新 README.md**

在现有「分发与获取」之后新增三个章节（内容见下）；其中「线上部署 URL」留待 Render 部署完成后回填真实 URL。

```markdown
## 线上 WebUI

本项目提供受控演示版 WebUI，公网地址：**<待 Render 部署后回填，如 https://xxx.onrender.com>**

- 功能：选择内置 demo 项目（simple-bug / complex-bug），在网页上发起修复、观看进度时间线、对危险操作进行 HITL 审批、查看最终结果。
- 鉴权：访问 /api/* 需携带 Bearer Token（与部署环境变量 WEB_AUTH_TOKEN 一致）。/healthz 不鉴权。
- 无真实 LLM Key 时自动回退为确定性 mock LLM（演示治理拦截与反馈闭环，零成本零凭据）。

## 部署架构与 CI/CD

- **实例形态**：单实例、单任务串行；任务/事件/审批状态全部存内存，进程重启即丢失（Render 免费层休眠/重启会导致进行中的任务丢失）。
- **架构**：浏览器 → Express（Bearer Token 鉴权）→ 内存任务队列 → 沙箱副本（examples/ 只读模板复制到容器 tmp）→ 现有 harness 内核（Agent 主循环 + 治理 + 反馈）→ LLM。
- **部署**：Render Web Service（Docker），健康检查 /healthz，监听 0.0.0.0:${PORT}。**GitHub 为主仓库**，Render 从 GitHub 自动部署（render.yaml Blueprint 触发）。
- **CI/CD**：GitHub Actions（.github/workflows/ci.yml）含 unit-test（npm test + build）与 build（Docker build 验证）两个 job，确保镜像可在 CI 构建通过。
- **环境变量**（Render Secrets，不进镜像/日志）：WEB_AUTH_TOKEN（必需）、CODING_AGENT_API_KEY（可选）。

## 安全边界（重要）

- 命令黑名单 + tmp 副本**不是安全隔离**：`runCommand` 在容器内执行任意 shell，`readFile`/`writeFile` 仅为路径前缀围栏。
- 请勿在容器内放置高价值凭据；本部署仅含可选 demo key，缺失时回退 mock。
- 禁止扩为多实例（无分布式锁、无共享存储，多实例必然产生竞态）。
```

- [ ] **Step 4: 回归**

Run: `npm test && npm run build`
Expected: 全部通过。

- [ ] **Step 5: 提交**

```bash
git add .github/workflows/ci.yml .gitlab-ci.yml README.md
git commit -m "ci: add GitHub Actions workflow and deployment documentation"
```

---

### Task 13: 线上部署（Render）与机制演示收尾

**Files:**
- Modify: `README.md`（回填公网 URL）
- Modify: `AGENT_LOG.md`（记录部署过程）
- Test: 机制演示脚本（可选，复用现有集成测试）

**Interfaces:**
- Produces: 可访问的公网 URL；README 含最终 URL；AGENT_LOG 记录部署节点。

- [ ] **Step 1: 推送并部署**

```bash
git push origin main
```
Render（render.yaml Blueprint）自动构建部署。在 Render Dashboard 配置 Secrets：`WEB_AUTH_TOKEN`、`CODING_AGENT_API_KEY`（可选）。

- [ ] **Step 2: 验证部署**

用浏览器访问 `/healthz`（期望 `{"ok":true}`）；用带 Token 的请求创建任务并完成一次修复流程。

- [ ] **Step 3: 回填 README 公网 URL**

将 README「线上 WebUI」章节中的占位地址替换为真实 URL。

- [ ] **Step 4: 更新 AGENT_LOG.md**

按现有格式追加一条记录：时间戳、触发的技能、部署操作、公网 URL、CI 结果。

- [ ] **Step 5: 最终验证**

Run: `npm test`（全绿）→ `docker build` 成功 → 线上 /healthz 200 → 提交 README/AGENT_LOG。

```bash
git add README.md AGENT_LOG.md
git commit -m "docs: fill in public deployment URL and deployment log"
```

---

## Self-Review 说明

- 规格 §4.1 API 端点 → Task 9；§4.2 任务状态机/N=3 → Task 7；§4.3 事件模型 → Task 1/4；§6.1 onEvent → Task 1；§6.1.1 门面透传 → Task 3；§6.2 UUID → Task 2；§6.3 审批等待器 → Task 4；§6.4 沙箱 → Task 6；§7 模块结构 → Task 4-9；§8 Docker → Task 11；§9 CI/CD → Task 12/13；§10 测试策略 → Task 1-10 的测试 + Task 9 全流程；§11 验收标准 → Task 13 验证。
- 占位符检查：Task 11 中模板用 `npm install`（保留 devDependencies 供沙箱内 jest 运行）与无 lockfile 的非确定性已在 README 注明；README 公网 URL 占位在 Task 13 回填（属交付时序依赖，非计划缺陷）。
- 类型一致性：`LoopEvent` 全项目唯一（mainLoop.ts 定义，agent/index.ts、approvalWaiter.ts、taskManager.ts、server.ts、buildAgent.ts 引用）；`TaskExecutor` 签名在 taskManager.ts 定义、buildAgent.ts `createTaskExecutor` 返回、server.ts 消费；`approval_pending.request` 为 `HITLRequest`。
