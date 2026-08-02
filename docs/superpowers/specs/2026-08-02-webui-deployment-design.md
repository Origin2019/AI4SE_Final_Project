# WebUI 与线上部署设计文档

> 项目：Coding Agent Harness
> 日期：2026-08-02
> 状态：已获用户批准（第 1–5 块设计）
> 目的：满足通用交付清单第 9 条「线上部署 URL，必须提供应用可访问的 WebUI 接口」与 §4.11 云部署要求

---

## 1. 问题陈述

当前实现是纯 CLI 工具（`coding-agent repair`），无 WebUI、无线上可访问 URL、无部署架构记录。通用交付清单要求提供可访问的 WebUI 接口与公网 URL。本项目将新增一个 Web 服务层，包装现有 harness 内核（主循环、治理、HITL、反馈），并提供受控演示用的单页前端，部署到 Render 免费层获取公网 URL。

### 1.1 定位

本 WebUI 定位为**受控演示版**，不是公网多用户生产产品。它满足交付清单的「必须提供可访问的 WebUI 接口」，同时以最小侵入方式复用现有内核，避免引入 Redis/Postgres、多用户体系、上传项目、历史审计等超出演示需要的功能（YAGNI）。

---

## 2. 范围界定与边界（硬性）

### 2.1 实例形态

- **单实例、单任务串行**：一次只运行一个修复任务，并发任务进 FIFO 队列（上限 N=3，满时返回 429）。
- **内存存储**：任务、事件、审批状态全部存内存，进程重启即丢失（符合 demo 取舍，写入 README）。
- **禁止多实例**：无分布式锁、无共享存储，明确禁止水平扩容 / 多实例调度。README 显著说明。

### 2.2 认证（硬性）

- 所有 `/api/*` 端点（轮询、审批、启动任务）都必须校验 Bearer Token。
- Token 由环境变量 `WEB_AUTH_TOKEN` 提供（Render Secrets），不进镜像、不进日志。
- `/healthz` 可不鉴权。
- 静态前端页按演示需要决定是否保护（建议：页面可公开加载，但所有 API 调用需带 token）。

### 2.3 凭据（硬性）

- `CODING_AGENT_API_KEY` 为可选专用 key，缺失时**必须**明确选择确定性 mock LLM；不尝试调用外部模型、不进入交互式 CLI 输入。
- 容器内不注入高价值凭据；Docker 构建期不引用敏感 build args。

### 2.4 安全边界声明（硬性，README 与页面显著说明）

- 命令黑名单 + tmp 副本**不是安全隔离**（`runCommand` 用 `child_process.exec` 在容器内执行任意 shell，`readFile`/`writeFile` 仅为路径前缀围栏）。
- 风险由「认证 + 无宿主凭据 + 单任务串行 + 单实例」共同缓解。
- 不要将高价值凭据放入容器；禁止扩为多实例。
- 真正隔离（每任务独立受限容器 / worker、命令白名单、禁网、非 root、CPU/内存/进程限制）不在本设计范围内，仅在生产化前提下列出。

### 2.5 明确不做

无 Redis/Postgres、无任务持久化、无多用户体系、无上传项目、无历史审计、无多实例调度、无 SSE（用轮询）。

---

## 3. 用户故事

1. **作为评审者**，我打开公网 URL、输入访问 token、选择内置 demo 项目并点击「开始修复」，从而在网页上观看完整的修复流程。
2. **作为评审者**，当 agent 提出危险操作时，我在网页上看到审批卡片，点击「批准」或「拒绝」，从而体验 HITL 人工审批机制。
3. **作为评审者**，我通过网页看到修复进度时间线（LLM 响应、动作执行、测试运行）与最终结果（成功/失败、状态、动作统计），从而评估 harness 的反馈闭环。
4. **作为部署者**，我在 Render 控制台配置 `WEB_AUTH_TOKEN`（必需）与 `CODING_AGENT_API_KEY`（可选），无需任何本地凭据即可上线。
5. **作为开发者**，我在不传 `onEvent` 时调用 CLI，行为与现有版本完全一致，证明 Web 扩展零侵入。

---

## 4. 功能规约

### 4.1 API 端点

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/healthz` | 否 | 健康检查，返回 `{ok:true}` |
| POST | `/api/tasks` | 是 | `{projectId}` → 创建任务 `{taskId}`；忙时进 FIFO 队列；队列满（N=3）返回 429 |
| GET | `/api/tasks/:id` | 是 | 轮询：任务状态 + 事件列表 + 待审批 |
| POST | `/api/approvals/:id` | 是 | `{approved:boolean}` → resolve 等待器 Promise |
| GET | `/` | 否 | 静态前端页 |

**POST /api/tasks 输入**：`{ "projectId": "simple-bug" | "complex-bug" }`
**错误**：非法 projectId → 400；无 token/错 token → 401；队列满 → 429；taskId 不存在 → 404。

### 4.2 任务状态机

- 状态：`queued / running / completed / failed`（`queued` 表示在 FIFO 中等待）。
- `Task` 对象：`{ id, projectId, status, events[], result?, error?, createdAt, updatedAt }`，全部内存存储。
- **N=3 计数口径**：`queued + running` 的任务总数最多为 3（含正在运行的 1 个与排队中的 2 个）。第 4 个创建请求必定返回 429。

### 4.3 事件模型（LoopEvent，discriminated union）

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

> 注：`approval_pending` 的 `request` 字段类型为 `HITLRequest` 而非 `ParsedAction`——`promptFn` 实际收到的是 `HITLRequest`（含 actionId/command/filePath/details），并无完整原始 payload。

事件发送时机（均须在安全位置触发，见 §6.1 safeEmit）：
- `started`：taskId 创建后、首次 LLM 调用前。
- `llm_response`：模型成功返回后。
- `action_proposed`：动作解析成功后、治理检查前。
- `action_result`：工具分发后。
- `approval_pending`：在注入的 `createApprovalWaiterPromptFn` 内、注册等待器后、await 前（不在 mainLoop 治理检查之后触发——因为 `checkAction` 会等待 HITL Promise 完成后才返回）。
- `completed` / `failed`：统一由 `finish(result)` 辅助函数在所有 return 分支调用，避免漏分支。`failed` 携带完整 `MainLoopResult`，使前端能区分 `timeout / user_rejected / max_iterations / error` 等终止状态。

---

## 5. 系统架构

```
┌──────────────┐   HTTPS    ┌──────────────────────────────────────────┐
│  浏览器(前端) │ ─────────▶ │  Render Web Service (node:18-alpine)     │
│ index.html   │            │  Express server.ts (0.0.0.0:${PORT})    │
│ 轮询 1-2s    │            │  ├─ auth.ts (Bearer Token 中间件)        │
└──────────────┘            │  ├─ taskManager.ts (内存队列, 串行)      │
                            │  ├─ approvalWaiter.ts (审批等待器)        │
                            │  ├─ buildAgent.ts (依赖注入装配)          │
                            │  ├─ sandbox.ts (tmp 副本 + 清理)          │
                            │  └─ public/index.html (静态页)            │
                            │                                          │
                            │  agent.run(mainLoop) ─▶ 治理引擎/工具/反馈  │
                            │  LLM: CODING_AGENT_API_KEY? openai : mock │
                            └──────────────────────────────────────────┘
                                       │ tmp 沙箱目录（复制自镜像模板）
                                       ▼
                                ┌─────────────────┐
                                │  examples/       │
                                │  simple-bug      │
                                │  complex-bug     │
                                └─────────────────┘
```

### 5.1 数据流

1. 浏览器 POST `/api/tasks {projectId}` → taskManager 创建任务（queued）。
2. 轮到该任务 → buildAgent 装配 → 复制模板到 tmp 沙箱 → 沙箱内先运行测试得到 `failingTestOutput` → `agent.run()`。
3. 主循环按节点 emit LoopEvent → taskManager 追加到 Task.events。
4. 治理拦截危险操作 → 注入的 promptFn 注册 ApprovalWaiter → emit `approval_pending` → await。
5. 浏览器轮询 GET `/api/tasks/:id` 渲染时间线；收到 `approval_pending` 显示审批卡片。
6. 浏览器 POST `/api/approvals/:id` → 等待器 resolve `'y'/'n'` → 主循环继续。
7. 30 秒超时 → 现有 HITL `Promise.race` 自动拒绝，等待器同步清理死条目。
8. 任务结束 → `finish(result)` emit `completed/failed` → 清理沙箱。

---

## 6. 内核改动（最小侵入）

> 原则：默认行为零变化。CLI 与现有 29 个单元测试必须不受影响。

### 6.1 `src/agent/mainLoop.ts`

- `MainLoopOptions` 新增可选 `onEvent?: (event: LoopEvent) => void`；未传为 no-op。
- 用 `safeEmit` 包装回调：回调抛异常只记录不中断 agent 执行；未传不做任何事。
- 事件埋点见 §4.3；所有 return 分支统一经 `finish(result)` 发送 `completed/failed`。
- 需要时可加 `llm_requesting`（调用 LLM 前），但当前集合不强塞该语义。

### 6.1.1 `src/agent/index.ts` 透传 onEvent

- `AgentSystemOptions` 新增 `onEvent?: (event: LoopEvent) => void`，`createAgent()` 必须将其转发给 `runMainLoop()`。
- 必要性：Web 的 `buildAgent` 通过 `createAgent()` 门面装配（不绕过现有 agent 门面），若不透传则 onEvent 静默丢失。
- `mainLoop.ts` 导出 `LoopEvent` 类型供 `agent/index.ts` 引用。

### 6.2 UUID

- `governance/index.ts:161` 的 `action-${Date.now()}` 改为 `crypto.randomUUID()`，保留 `action-` 前缀可读性。
- `mainLoop.ts` 的 `generateId()` 统一为 UUID（保留 `task-` 前缀）。
- Node 18 原生 `crypto.randomUUID()`，无新依赖。

### 6.3 HITL 审批等待器

- 复用现有 `createHITLModule` 的 `promptFn` 注入点（`hitlApproval.ts:8`），不改其签名。
- Web 版注入 `createApprovalWaiterPromptFn(taskId, waiter)`：
  - 收到 `HITLRequest` → `waiter.register(actionId)` → emit `approval_pending` → 返回 `Promise<string>`。
  - `POST /api/approvals/:id` → `waiter.resolve(actionId, answer)` 真正 resolve `'y'/'n'`。
  - 30 秒超时仍由现有 `Promise.race` 自动拒绝（逻辑零改动）。
- `ApprovalWaiter` 接口：`register(actionId)`、`resolve(actionId, answer): boolean`、`getPending(taskId)`、内部 30 秒超时删除条目（可同时 resolve `'n'`），resolve 已删除/已过期条目返回 false（幂等）。
- 等待器超时清理是 Web 侧自身状态维护，不改变现有 HITL 默认逻辑。

### 6.4 沙箱 `src/web/sandbox.ts`

- 镜像内 `examples/` 为只读模板来源（构建时预装依赖）。
- 任务启动：复制模板目录到容器 tmp，返回沙箱路径；`agent.run()` 只对副本操作。
- 清理：任务正常结束、异常、启动失败都必须 try/finally 清理。

---

## 7. 模块结构（全部新增，不动现有模块）

```
src/web/
├── server.ts          # Express 入口，路由挂载，监听 0.0.0.0:${PORT}
├── auth.ts            # Bearer Token 中间件
├── taskManager.ts     # 内存任务队列 + 状态存储（单实例串行，FIFO N=3）
├── approvalWaiter.ts  # 审批等待器（register/resolve/getPending/超时清理）
├── sandbox.ts         # 模板复制到 tmp + try/finally 清理
├── buildAgent.ts      # 依赖注入装配（onEvent + HITL waiter + LLM 选择）
└── public/
    └── index.html     # 单页前端（原生 JS，无构建步骤）
```

**buildAgent 装配规则**：
- LLM：`process.env.CODING_AGENT_API_KEY` 存在 → openai；否则**必须** mock（不尝试外部调用、不进交互式输入）。
- `createHITLModule({ promptFn: createApprovalWaiterPromptFn(taskId, waiter) })`。
- 注入 `onEvent` → 追加到 Task.events。

**failingTestOutput 来源**：`MainLoopOptions` 要求 `failingTestOutput: string`（CLI 来自 stdin / `--test-output` 文件）。Web 模式下，在任务启动、`agent.run()` 之前，先在沙箱副本内运行一次测试套件（复用现有 `runTests`），将产生的失败输出作为 `failingTestOutput` 传给主循环。demo 项目内置真实 bug，测试输出确定性地包含失败项；沙箱已带预装依赖，无需联网。若沙箱内测试意外全绿（demo 被改坏等异常情况），任务以错误状态结束并记录原因。

**前端 index.html**（原生 JS）：
- Token 输入框 → localStorage 存储，所有请求带 `Authorization: Bearer <token>`。
- 项目下拉框（simple-bug / complex-bug）→「开始修复」。
- 每 1-2s 轮询 `/api/tasks/:id`，渲染事件时间线。
- 收到 `approval_pending` → 显示审批卡片（批准/拒绝），30 秒后自动过期。
- 完成/失败 → 显示最终 `MainLoopResult`（状态、错误、动作统计）。

---

## 8. Docker 镜像（多阶段构建）

```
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
# 模板无 lockfile → 固定 npm install --omit=dev（README 已标明）
WORKDIR /app/examples/simple-bug
RUN npm install --omit=dev
WORKDIR /app/examples/complex-bug
RUN npm install --omit=dev
WORKDIR /app
ENV NODE_ENV=production
EXPOSE 3000
ENTRYPOINT ["node", "dist/web/server.js"]
```

关键点：
- 多阶段构建，不依赖仓库内 `dist/`（Render 从 Git 构建可复现）。
- 模板目录 + 依赖在镜像构建时预装，沙箱复制时离线可用。
- 无敏感 build args。
- `package.json` 新增 `express` 运行时依赖；`devDependencies` 新增 `@types/express`（`strict` 下编译需要类型声明）。
- 监听 `0.0.0.0` + `process.env.PORT`（Render 注入，默认不固定为 3000 亦可，`EXPOSE 3000` 仅作文档性声明）。

---

## 9. 部署与 CI/CD

### 9.1 Render 部署步骤（README 写清）

1. New Web Service → 连接 GitHub 仓库 → 选择 Docker 部署。
2. 环境变量（Render Secrets，不进镜像/日志）：
   - `WEB_AUTH_TOKEN`（必需，鉴权）
   - `CODING_AGENT_API_KEY`（可选，缺失自动回退 mock）
3. 健康检查路径 `/healthz`。
4. 得到 `https://xxx.onrender.com`。
5. Render 免费层实例会休眠/重启 → 内存任务会丢失，README 明确说明。

### 9.2 CI/CD

- `.gitlab-ci.yml` 保留现有 `unit-test` job（必须 pass）。
- 新增 build job：`npm ci && npm run build && docker build`（验证镜像构建成功）。
- 部署由 Render GitHub 自动部署完成（或提供 `render.yaml` Blueprint 配置）。
- 最终交付：最后一次 CI pass + README 给出公网 URL 与部署架构说明。

### 9.3 README 新增章节

- 「线上 WebUI」：公网 URL、功能说明、鉴权方式。
- 「部署架构与 CI/CD」：单实例/串行/内存队列说明、Render 部署步骤、健康检查。
- 「安全边界（重要）」：命令黑名单 + tmp 副本**不是安全隔离**；勿放高价值凭据；禁止扩为多实例。

---

## 10. 测试策略

| 层 | 内容 |
|----|------|
| 现有测试 | 29 个单元测试不动，回归必须全绿（证明 onEvent/UUID 改动零破坏） |
| 新增单测 | `mainLoop` onEvent：safeEmit 异常吞掉、各事件埋点顺序、`finish()` 覆盖所有 return 分支 |
| 新增单测 | `approvalWaiter`：register/resolve/超时清理/重复 resolve 幂等/过期 resolve 返回 false |
| 新增单测 | `auth` 中间件：无 token/错 token/对 token、/healthz 豁免 |
| 新增单测 | `taskManager`：串行、FIFO、N=3 满返回 429、状态机转换 |
| 新增集成测试 | Web 全流程（mock LLM）：创建任务→事件→approval_pending→POST 审批→completed |
| 超时分支 | 不审批 → 30s 后任务以 user_rejected 结束，等待器无死条目 |
| 机制演示 | 复用 A.6 要求：mock LLM 下治理拦截 + 反馈闭环 + 重点维度确定性行为 |

### 10.1 Web 全流程集成测试断言顺序（mock LLM，scenario 匹配制）

1. POST `/api/tasks` → 返回 `taskId`，事件含 `started`。
2. 轮询出现 `approval_pending`（含 `actionId`）→ 断言此时任务仍 `running`。
3. POST `/api/approvals/:id {approved:true}` → 等待器 resolve。
4. 轮询最终事件含 `completed` + `MainLoopResult.success=true` → 断言在步骤 3 之后才出现。
5. 超时分支：不审批 → 30s 后任务以 `user_rejected` 结束，等待器无死条目。

> 注意：mock scenario 1 返回危险命令动作（触发审批），scenario 2 返回 `finish`（触发反馈闭环），把「批准命令」与「任务完成」解耦为两次独立断言。

---

## 11. 验收标准

- [ ] 本地 `npm test` 全绿（现有 29 个 + 新增单测）。
- [ ] 本地启动 web server，mock LLM 下完成「修复→审批→完成」全流程。
- [ ] `npm run build` 通过；多阶段 `docker build` 成功。
- [ ] Render 部署成功，`/healthz` 返回 `{ok:true}`。
- [ ] 无 token 访问 `/api/*` 返回 401；错误 token 返回 401。
- [ ] 队列满（第 4 个任务）返回 429。
- [ ] 未配置 `CODING_AGENT_API_KEY` 时使用 mock LLM（不尝试外部调用）。
- [ ] README 含公网 URL、部署架构、安全边界声明。

---

## 12. 风险与未决问题

| 风险 | 缓解 |
|------|------|
| Render 免费层休眠/重启丢内存任务 | demo 定位已接受；README 明确说明 |
| `exec` 命令在容器内可访问环境变量/网络 | 无宿主凭据 + 认证 + 串行 + 单实例；安全边界声明 |
| 多实例误扩容 | README/页面显著警告；无分布式锁故不可靠 |
| 模板无 lockfile，`npm install` 非确定性 | README 标明；runtime 固定 `npm install --omit=dev`。后续改进：为两个模板补齐 lockfile 并统一改为 `npm ci --omit=dev`（非阻塞，demo 阶段可接受） |
| 公网 URL 依赖 Render 授权与部署 | 代码仓库提供 render.yaml / 控制台部署步骤；URL 在部署完成后回填 |

---

*文档版本：1.0*
*创建日期：2026-08-02*
*状态：已批准（第 1–5 块）*
