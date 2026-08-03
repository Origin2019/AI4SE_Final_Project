# AGENT_LOG

## 2026-08-03 — Task 1: mainLoop 事件回调（onEvent + safeEmit + finish 辅助）

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）
- `subagent-driven-development`：加载技能，但 Task 1 由主控制器直接执行（单人单任务，计划中已有完整代码）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 1 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §6.1 内核改动设计
- 全局约束：TypeScript `strict: true`、现有 29 个单元测试必须保持全绿

**实现要点：**
- 新增 `LoopEvent` discriminated union 类型（7 种事件类型）
- `MainLoopOptions` 新增可选 `onEvent` 回调
- `safeEmit` 包装回调：回调抛异常不中断 agent 执行
- `finish` 辅助函数统一所有 return 分支发送 `completed`/`failed` 事件
- 事件埋点：`started`(taskId 创建后)、`llm_response`(LLM 返回后)、`action_proposed`(解析成功后)、`action_result`(工具分发后)
- 8 处 return 语句全部改为 `return finish(result)`

**TDD 流程：**
1. RED：新建 `tests/mainLoopEvent.test.ts`（5 个用例），运行失败 — `LoopEvent` 类型和 `onEvent` 选项不存在
2. GREEN：修改 `src/agent/mainLoop.ts`，5/5 测试通过
3. 回归：`npm test` — 32 suites, 929 tests 全部通过
4. 构建：`npm run build` — tsc 编译成功，无类型错误

**Commit Hash：** `04b1e1c`

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- TDD 的 RED 阶段验证了类型不存在的事实，确保测试确实在测试缺失的功能
- `safeEmit` 的 try/catch 设计合理——观察型回调不应影响主流程
- `finish` 辅助函数消除了 8 处 return 语句的重复事件发送逻辑

## 2026-08-03 — Task 2: taskId / actionId 统一 UUID

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 2 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §6.2 UUID 设计

**实现要点：**
- `src/agent/mainLoop.ts`：`generateId()` 改为 `crypto.randomUUID()`（Node 18 原生，无新依赖）
- `src/governance/index.ts:161`：`actionId` 从 `action-${Date.now()}` 改为 `action-${crypto.randomUUID()}`
- 保留 `task-` / `action-` 前缀可读性

**TDD 流程：**
1. RED：新建 `tests/uuid.test.ts`（3 个用例），运行失败 — `actionId` 为 `action-1785731391210`（timestamp 格式），不匹配 UUID 正则，且两次调用因 `Date.now()` 同毫秒返回相同 ID
2. GREEN：修改 `src/agent/mainLoop.ts` 和 `src/governance/index.ts`，3/3 测试通过
3. 回归：`npx jest tests/uuid.test.ts tests/mainLoop.test.ts tests/governanceEngine.test.ts` — 63 tests 全部通过
4. 全量回归：`npm test` — 33 suites, 932 tests 全部通过
5. 构建：`npm run build` — tsc 编译成功，无类型错误

**Commit Hash：** `5040284`

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- `Date.now()` 在同一毫秒内多次调用会导致 ID 碰撞，UUID 彻底解决了此问题
- Node 18 原生 `crypto.randomUUID()` 无需额外依赖，简洁可靠
- 保留 `action-` / `task-` 前缀在日志和调试中具有可读性优势

## 2026-08-03 — Task 3: agent 门面透传 onEvent

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 3 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §6.1.1 门面透传设计

**实现要点：**
- `src/agent/index.ts`：新增 `LoopEvent` 的导入和 re-export
- `AgentSystemOptions` 新增可选 `onEvent?: (event: LoopEvent) => void`
- `createAgent()` 的 `runMainLoop` 调用中增加 `onEvent: options.onEvent` 透传

**TDD 流程：**
1. RED：新建 `tests/agentEventPassthrough.test.ts`（2 个用例），运行失败 — `onEvent` 不在 `AgentSystemOptions` 类型中（TS2353 编译错误）
2. GREEN：修改 `src/agent/index.ts`，2/2 测试通过
3. 回归：`npm test` — 34 suites, 934 tests 全部通过

**Commit Hash：** `7117761`

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- 门面透传模式保证了 `createAgent` 与 `runMainLoop` 接口一致，Web 层直接通过 `createAgent` 使用无需了解内部实现
- `LoopEvent` 类型需同时出现在 import 和 re-export 中，确保类型对内对外均可用

## 2026-08-03 — Task 4: ApprovalWaiter（审批等待器）

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 4 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §6.3 HITL 审批等待器设计

**实现要点：**
- `src/web/approvalWaiter.ts`：新建模块，包含 `createApprovalWaiter()` 和 `createApprovalWaiterPromptFn()`
- `ApprovalWaiter` 接口：`register`（返回 Promise，由 resolve 真正 resolve 为 'y'/'n'）、`resolve`（幂等，条目不存在返回 false）、`getPending`（按 taskId 过滤）
- `register` 内置超时：超时后自动删除条目并 resolve 'n'，避免死条目
- `createApprovalWaiterPromptFn`：注册等待器后立刻 emit `approval_pending` 事件（register-before-emit 保证前端收到事件时条目已存在）
- 类型从 `../types` 导入 `HITLRequest`、从 `../agent/mainLoop` 导入 `LoopEvent`

**TDD 流程：**
1. RED：新建 `tests/approvalWaiter.test.ts`（7 个用例），运行失败 — `src/web/approvalWaiter` 模块不存在
2. GREEN：新建 `src/web/approvalWaiter.ts`，7/7 测试通过
3. 回归：`npm test` — 35 suites, 941 tests 全部通过
4. 构建：`npm run build` — tsc 编译成功，无类型错误

**Commit Hash：** `d31c25b`

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- `register` 中 `resolve` wrapper 需要先 `clearTimeout(timer)` 再 `resolve(value)`，防止超时回调在 resolve 后触发导致 Promise 二次 resolve 或条目重复删除
- `register-before-emit` 顺序至关重要——前端收到 `approval_pending` 事件后应能立即通过 `/api/approvals/:id` resolve，若先 emit 再 register 则存在竞态窗口
- `ApprovalWaiter` 由 `server.ts` 创建并注入 `createTaskExecutor`，确保 Web 审批接口与 agent 等待的 Promise 是同一对象

## 2026-08-03 — Task 5: Bearer Token 鉴权中间件

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 5 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §2.2 认证设计

**实现要点：**
- `src/web/auth.ts`：新建模块，导出 `createAuthMiddleware(expectedToken)` 函数
- 返回 Express 中间件，校验 `Authorization: Bearer <token>` 头
- `expectedToken` 为空时拒绝所有 `/api/*` 请求（安全默认）
- `/healthz` 不鉴权（由 `server.ts` 在中间件挂载前注册路由）

**TDD 流程：**
1. RED：安装依赖（`@types/express`、`supertest`、`@types/supertest`、`express`），新建 `tests/auth.test.ts`（5 个用例），运行失败 — `src/web/auth.ts` 模块不存在
2. GREEN：新建 `src/web/auth.ts`，5/5 测试通过
3. 回归：`npm test` — 36 suites, 946 tests 全部通过

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- 测试文件中 `import express` 需要 express 运行时依赖，仅安装 `@types/express` 不够，须同时安装 `express`
- 中间件设计中 `expectedToken` 为空时拒绝所有请求，确保不配置 Token 时不会意外开放 API 访问

## 2026-08-03 — Task 6: 沙箱副本模块

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 6 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §6.4 沙箱设计

**实现要点：**
- `src/web/sandbox.ts`：新建模块，导出 `Sandbox` 接口和 `createSandbox` 函数
- `createSandbox(templateDir, workRoot)` 将模板目录复制到 `workRoot` 下新建的唯一目录（`coding-agent-web-<uuid>`）
- `cleanup()` 递归删除沙箱目录
- 复制失败时保证不残留：先建 target 再复制，失败时清理
- 使用 `fs.promises.cp` (Node 18) 递归复制，`fs.promises.rm` 递归删除

**TDD 流程：**
1. RED：新建 `tests/sandbox.test.ts`（4 个用例），运行失败 — `src/web/sandbox.ts` 模块不存在
2. GREEN：新建 `src/web/sandbox.ts`，4/4 测试通过
3. 回归：`npm test` — 37 suites, 950 tests 全部通过

**人工干预：** 无。严格按计划中的代码实现。

**学到的教训：**
- `fs.promises.cp` 在 Node 18 中原生支持递归复制，无需额外依赖
- 错误路径上的清理使用 try/catch 包裹，确保复制失败时不会残留空目录
- 沙箱路径使用 `crypto.randomUUID()` 确保唯一性，避免并发冲突

## 2026-08-03 — Task 7: 内存任务队列与状态机

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 7 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §4.2 任务状态机/N=3 设计

**实现要点：**
- `src/web/taskManager.ts`：新建模块，导出 `createTaskManager()` 函数、`Task` 接口、`TaskStatus` 类型、`TaskExecutor` 类型
- `createTaskManager({ executor, maxActive })` 返回 `TaskManager`，含 `create`、`get`、`getActiveCount` 方法
- `create(projectId)`：若 `queued + running` 总数 ≥ `maxActive`（默认 3）返回 `{ error: 'queue_full' }`；否则创建 queued 任务并入 FIFO 队列，自动 pump
- `pump()`：从队首取任务置 `running`，执行 executor，完成后置 `completed/failed`，再递归 pump 下一个
- executor 抛异常时任务置 `failed` 且 `error` 记录异常消息
- `pushEvent` 闭包将事件追加到当前任务 `events` 数组并更新 `updatedAt`

**TDD 流程：**
1. RED：新建 `tests/taskManager.test.ts`（5 个用例），运行失败 — `src/web/taskManager.ts` 模块不存在
2. GREEN：新建 `src/web/taskManager.ts`，5/5 测试通过
3. 回归：`npm test`（排除 integration 目录）— 35 suites, 865 tests 全部通过
4. 构建：`npm run build` — tsc 编译成功，无类型错误

**Commit Hash：** `7040cd1`

**计划偏差与修正：**
- 计划中测试代码使用 `t1.taskId!` 访问 union type 属性，在 `strict: true` 下报 TS2339 错误；改为 `if ('error' in r) throw` 进行类型收窄
- 计划中测试代码使用 `taskId === 'task-1'` 硬编码字符串比较，但实际 taskId 为 UUID 生成（`task-<uuid>`），导致条件永不匹配；改为 `callCount` 计数器区分首次调用
- 计划中 `firstTaskId = t1Id` 在 `create()` 调用之后赋值，但 `pump()` 在 `create()` 内部同步执行 executor，导致 executor 执行时 `firstTaskId` 仍为空字符串；使用 `callCount` 计数器解决此竞态

**人工干预：** 无。测试代码按计划意图实现，仅修正了计划代码中的 TypeScript 严格模式兼容性和 UUID 匹配问题。

**学到的教训：**
- `void pump()` 是 fire-and-forget，但 `pump()` 内部同步代码在 `create()` 返回前执行——`await executor()` 之前的代码是同步的，设置状态变量必须在 `create()` 调用之前或使用不依赖返回值的策略（如计数器）
- TypeScript `strict: true` 下 union type 返回值的属性访问需要显式类型收窄，`!` 非空断言不能解决 `'taskId' does not exist on type '{ error: ... }'` 错误
## 2026-08-03 — Task 8: buildAgent 依赖装配（LLM 选择 + 沙箱 + failingTestOutput）

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 8 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §7 buildAgent 装配规则设计

**实现要点：**
- `src/web/buildAgent.ts`：新建模块，导出 `BuildAgentOptions` 接口和 `createTaskExecutor()` 函数
- `createTaskExecutor` 返回 `TaskExecutor`：按 `projectId` 找到 `templatesRoot/<projectId>`，`createSandbox` 复制模板；通过 `acquireFailingTestOutput`（默认在沙箱内 `runTests` 取 stdout）得到 `failingTestOutput`
- LLM 选择：注入的 `llmProvider` 优先；否则 `process.env.CODING_AGENT_API_KEY` 存在 → openai；否则**必须** mock（只读 `CODING_AGENT_API_KEY`，绝不回退 `OPENAI_API_KEY`）
- 用 `createApprovalWaiterPromptFn(waiter, ...)` 注入 HITL，`ApprovalWaiter` 由 `server.ts` 创建并注入，`createTaskExecutor` 内部不得再创建
- `createAgent({ ..., onEvent })` → `agent.run()` → finally 中 `sandbox.cleanup()`
- `defaultAcquireFailingTestOutput` 在沙箱内运行 `runTests({ projectPath })` 并返回 `stdout || stderr || 'no test output'`

**TDD 流程：**
1. RED：新建 `tests/buildAgent.test.ts`（3 个用例），运行失败 — `src/web/buildAgent` 模块不存在
2. GREEN：新建 `src/web/buildAgent.ts`，3/3 测试通过
3. 回归：单元测试全部通过（34 suites，含 buildAgent、sandbox、approvalWaiter、taskManager、auth、mainLoopEvent、agentEventPassthrough、uuid 共 8 个相关套件 34 tests 全绿）
4. 构建：`npm run build` — tsc 编译成功，无类型错误

**Commit Hash：** `8ced7af`

**计划偏差与修正：**
- 计划中「治理拦截危险命令时发出 approval_pending」测试用例的 LLM 序列为 `write` 到 `package.json`（内容 `{}`）→ `test`，但 `write` 将 `package.json` 覆盖为 `{}` 后 `npm test` 无法找到 `scripts.test` 字段，导致测试失败而非预期完成。修正为：增加 `write` 到 `src/app.js` 修复 bug + `test` 动作增加 `command: 'node test.js'` 显式指定测试命令。

**人工干预：** 无。测试代码按计划意图实现，仅修正了计划代码中的 LLM 响应序列与 `package.json` 覆盖冲突问题。

**学到的教训：**
- `write` 动作覆盖 `package.json` 时必须保留 `scripts.test` 字段，否则后续 `test` 动作的默认 `npm test` 会因缺失脚本而失败
- `test` 动作可通过 `command` 字段显式指定测试命令，绕过 `package.json` 的 `scripts` 缺失
- `ApprovalWaiter` 唯一性约束至关重要：由 `server.ts` 创建并注入 `createTaskExecutor`，确保 Web `/api/approvals/:id` 与 agent 等待的 Promise 是同一对象
- `defaultAcquireFailingTestOutput` 在沙箱内运行 `runTests` 获取失败输出，模拟 CLI 中用户提供的 `--test-output`

## 2026-08-03 — Task 9: Express 服务（server.ts）

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `test-driven-development`：严格执行 TDD 流程（红 → 绿 → 重构）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 9 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §4.1 API 端点、§5 系统架构设计

**实现要点：**
- `src/web/server.ts`：新建模块，导出 `createApp(options)` 和 `startServer()` 函数
- `createApp`：创建 Express 应用，挂载路由：`GET /healthz`（不鉴权）、`POST /api/tasks`（创建任务）、`GET /api/tasks/:id`（轮询任务状态）、`POST /api/approvals/:id`（审批）、`express.static`（静态前端）
- `startServer`：从环境变量读取配置（`PORT`、`WEB_AUTH_TOKEN`、`EXAMPLES_DIR`、`PUBLIC_DIR`、`TEST_COMMAND`），监听 `0.0.0.0:${PORT}`
- `ServerOptions` 扩展 `Omit<BuildAgentOptions, 'waiter'>`，新增 `authToken`、`publicDir`、`maxActive`
- `ApprovalWaiter` 由 `createApp` 内部创建并注入 `createTaskExecutor`，确保 Web 审批接口与 agent 等待的 Promise 是同一对象
- `src/web/index.ts`：统一导出 web 模块所有公共接口
- `src/index.ts`：追加 `export * from './web'` 将 web 模块纳入主入口
- `src/web/public/index.html`：占位静态页（Task 10 完整实现）

**TDD 流程：**
1. RED：创建占位 `index.html`，新建 `tests/server.test.ts`（6 个用例），运行失败 — `src/web/server.ts` 模块不存在
2. GREEN：新建 `src/web/server.ts`、`src/web/index.ts`，修改 `src/index.ts`，6/6 测试通过
3. 回归：`npm test` — 40 suites, 964 tests 全部通过
4. 构建：`npm run build` — tsc 编译成功，无类型错误

**计划偏差与修正：**
- 计划中 `ServerOptions` 未包含 `maxActive` 字段，但 `createTaskManager` 调用处使用了 `options.maxActive`；为 `ServerOptions` 新增 `maxActive?: number` 字段
- 计划中 `req.params.id` 直接传给 `taskManager.get()` 和 `waiter.resolve()`，但 Express 5 中 `req.params` 值为 `string | string[]` 类型；使用 `as string` 类型断言
- 计划中 `server.ts` 导入了 `LLMProvider` 但未使用，已移除未使用的导入
- 计划测试代码中 `mockLLM()` 返回 `write` 到 `src/app.js` → `test`，均不触发 HITL，但集成测试期望 `approval_pending` 事件；修正为：`write` 到 `src/app.js`（无 HITL）→ `write` 到 `package.json`（触发 HITL，受保护文件）→ `test`（审批通过后运行测试）

**人工干预：** 无。测试代码按计划意图实现，仅修正了计划代码中的类型错误和 HITL 触发缺失问题。

**学到的教训：**
- Express 5 中 `req.params` 类型为 `{ [key: string]: string | string[] }`，与 Express 4 的 `{ [key: string]: string }` 不同，需显式类型断言
- `ServerOptions extends Omit<BuildAgentOptions, 'waiter'>` 的设计模式允许 `createApp` 接受除 `waiter` 外的所有 `BuildAgentOptions` 字段，并通过 `{ ...options, waiter }` 展开传给 `createTaskExecutor`
- `ApprovalWaiter` 由 `createApp` 内部创建并注入 `createTaskExecutor`，确保 Web 的 `/api/approvals/:id` 与 agent 等待的 Promise 是同一对象——这是审批流程正确性的关键约束
- 集成测试中 mock LLM 序列必须包含触发 HITL 的动作（如 `write` 到 `package.json`），否则 `approval_pending` 事件永远不会出现，测试会超时而非明确失败

## 2026-08-03 — Task 10: 单页前端（index.html）

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- 无（静态内容，无 TDD 流程，计划明确 "无前置测试"）

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 10 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §5 前端设计

**实现要点：**
- 完整重写 `src/web/public/index.html`：单页原生 JS 前端，无构建步骤
- 功能：Token 输入框（localStorage 持久化）、项目下拉框（simple-bug / complex-bug）、开始修复按钮、事件时间线渲染、审批卡片（批准/拒绝按钮）、轮询 /api/tasks/:id（1.2s 间隔）
- 状态管理：`token` 存 localStorage、`pollTimer` 控制轮询、`currentTaskId` 追踪当前任务
- 错误处理：401 时停止轮询提示 Token 无效、429 提示队列满、创建失败提示状态码
- 安全边界警告卡片：在页面顶部显著展示"命令黑名单 + tmp 副本不是安全隔离"等说明

**计划偏差与修正：**
- 计划代码中 `approve.text = '批准'` 和 `reject.text = '拒绝'` 使用了不存在的 DOM 属性 `text`，修正为 `approve.textContent = '批准'` 和 `reject.textContent = '拒绝'`（`text` 非标准 DOM 属性，修正后按钮文字可正常显示）

**验证：**
- `npx jest tests/server.test.ts` — 6/6 通过（含 `GET / 返回静态页` 断言，验证 `index.html` 被正确服务）

**Commit Hash：** `1e70e29`

**人工干预：** 发现 `text` → `textContent` 问题后向用户确认，获得修正授权。

**学到的教训：**
- 计划中的前端代码可能存在 DOM API 使用错误（如 `text` 属性），需在实际实现时仔细检查
- 静态前端无需 TDD，但通过 server.test 的静态页断言间接覆盖了基本可用性

## 2026-08-03 — Task 11: 多阶段 Dockerfile 与部署配置

**时间戳：** 2026-08-03

**触发的 Superpowers 技能：**
- `executing-plans`：按计划步骤逐项执行 Task 11

**关键 prompt / context 配置：**
- 遵循 `docs/superpowers/plans/2026-08-02-webui-deployment-plan.md` 中 Task 11 的完整步骤
- 遵循 `docs/superpowers/specs/2026-08-02-webui-deployment-design.md` 中 §8 Docker 镜像、§9 部署与 CI/CD 设计

**实现要点：**
- `Dockerfile`：从单阶段构建改为多阶段构建（build + runtime）
  - build 阶段：`node:18-alpine`，`npm ci`（含 devDependencies，编译 tsc），`COPY src/` 编译产 `dist/`
  - runtime 阶段：`node:18-alpine`，`npm ci --omit=dev`（运行时仅需 express），从 build 阶段拷贝 `dist/` 和 `dist/web/public/`
  - `COPY --from=build /app/src/web/public/ ./dist/web/public/`：HTML 静态文件不被 tsc 编译，需显式拷贝到 `dist/web/public/`，使 `startServer` 默认 `path.join(__dirname, 'public')` 可命中
  - 模板依赖安装：`examples/simple-bug` 和 `complex-bug` 使用 `npm install`（保留 devDependencies 如 jest），因沙箱内 `npm test` 需 jest 运行时
  - 入口：`ENTRYPOINT ["node", "dist/web/server.js"]`，监听 `EXPOSE 3000`
- `render.yaml`：新建 Render Blueprint 配置文件
  - 服务类型 `web`，运行时 `docker`，免费计划
  - 健康检查 `/healthz`
  - 环境变量：`WEB_AUTH_TOKEN`（必需，sync: false）、`CODING_AGENT_API_KEY`（可选，sync: false）、`PORT`（固定 3000）

**验证：**
- `npm run build` — tsc 编译成功，无类型错误
- `npm test` — 40 suites, 964 tests 全部通过
- Docker 构建验证：本机无 Docker 环境，待部署环境验证（记录于此）

**Commit Hash：** `125adbf`

**计划偏差与修正：**
- 无。严格按计划中的代码实现。

**人工干预：** 无。

**学到的教训：**
- 多阶段构建中 HTML 等非编译资源需从 build 阶段显式拷贝到 runtime 的 `dist/` 目录，因为 tsc 只编译 `.ts` 文件
- `startServer` 的 `publicDir` 默认值 `path.join(__dirname, 'public')` 在编译后为 `dist/web/public`，与 Dockerfile 中拷贝目标一致
- 模板项目使用 `npm install`（非 `--omit=dev`）是因为 `jest` 为 devDependency 但沙箱内 `npm test` 需要它
- 模板无 lockfile 导致 `npm install` 非确定性，已在设计文档风险表记录，demo 阶段可接受