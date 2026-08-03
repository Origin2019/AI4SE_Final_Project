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