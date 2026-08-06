# Coding Agent Harness

Test-driven Bug Repair Agent — 将 LLM 的智能决策能力与工程化的安全护栏、反馈闭环和记忆机制相结合，实现安全可靠的自动化代码修复。

## 项目简介

Coding Agent Harness 是一个专注于自动修复代码 Bug 的 Coding Agent。它围绕 **Agent = LLM + Harness** 的核心理念构建——LLM 负责"决定下一步做什么"，而 harness 负责工程化的治理、反馈、上下文、安全与分发。

**核心价值：**

- 减少人工调试时间，提高开发效率
- 通过多层治理机制确保修复过程的安全性
- 积累修复经验，形成项目特定的知识库
- 可集成到 CI/CD 流水线中实现无人值守修复

**适用场景：**

- 软件开发团队需要自动化 Bug 修复流程
- 个人开发者希望提高代码调试效率
- 希望将 AI 集成到 CI/CD 流水线中的工程团队

## 功能概述

| 模块 | 功能 |
|------|------|
| **Agent 主循环** | 组织上下文 → 调用 LLM → 解析动作 → 分发执行 → 回灌结果 → 停机判断 |
| **治理引擎** | 危险命令拦截、受保护文件验证、HITL 人工审批、重试限制、超时控制 |
| **工具系统** | ReadFile（安全读取）、WriteFile（受控写入）、RunCommand（受限执行）、RunTests（测试运行） |
| **反馈系统** | 编译/构建检查、测试执行、结果解析、结构化反馈回灌 |
| **记忆系统** | 修复历史记录、项目规则约定、配置持久化 |
| **LLM 抽象层** | 可注入 Mock 的 LLM 接口，支持 OpenAI 兼容 API |

## 环境要求

- **Node.js** >= 18
- **npm** >= 8
- **网络**：需要访问 LLM API 端点（不支持纯离线模式）
- **平台**：Windows / macOS / Linux（Node.js 支持即可）
- **项目要求**：适用于有可运行测试套件的项目

## 分发与获取

### 方式一：npm 全局安装（推荐）

从 npm registry 安装：

```bash
npm install -g coding-agent-harness
```

安装后即可使用 `coding-agent` 命令：

```bash
coding-agent --help
```

升级到最新版本：

```bash
npm update -g coding-agent-harness
```

卸载：

```bash
npm uninstall -g coding-agent-harness
```

### 方式二：Docker 容器

构建镜像：

```bash
docker build -t coding-agent-harness .
```

启动 Web 服务（默认入口，监听 3000 端口）：

```bash
docker run --rm -p 3000:3000 coding-agent-harness
```

带鉴权与 API Key 的完整启动：

```bash
docker run --rm \
  -p 3000:3000 \
  -e WEB_AUTH_TOKEN=your-secret-token \
  -e CODING_AGENT_API_KEY=sk-xxx \
  coding-agent-harness
```

启动后访问 `http://localhost:3000` 使用 WebUI，`/healthz` 为健康检查端点。

> **注意**：Docker 镜像的 `ENTRYPOINT` 已设为 `node dist/web/server.js`（Web 服务），
> 因此 `docker run coding-agent-harness --help` 等 CLI 命令不会生效。
> 如需在容器内运行 CLI，需显式覆盖 entrypoint：
>
> ```bash
> docker run --rm --entrypoint node coding-agent-harness bin/coding-agent --help
> ```
>
> 但推荐 CLI 场景使用 npm 全局安装（方式一），Docker 镜像以 Web 服务部署为主。

### 方式三：本地开发

从源码构建运行：

```bash
git clone <repo-url>
cd 文件夹名
npm install
npm run build
node bin/coding-agent --help
```

创建本地链接（开发调试）：

```bash
npm link
coding-agent --help
```

## 线上 WebUI

本项目提供受控演示版 WebUI，公网地址：**https://coding-agent-harness-id77.onrender.com**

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

## 运行命令

### 初始化配置

```bash
# 交互式初始化向导（首次使用必须执行）
coding-agent setup
```

### 执行代码修复

```bash
# 基本修复
coding-agent repair --project ./my-project

# 指定测试输出文件
coding-agent repair --project ./my-project --test-output ./test-output.txt

# 从 stdin 传入测试输出
npm test 2>&1 | coding-agent repair --project ./my-project

# 指定最大迭代次数（默认 10）
coding-agent repair --project ./my-project --max-iterations 5

# 自定义超时（默认 5 分钟）
coding-agent repair --project ./my-project --timeout 600000
```

### 管理配置

```bash
# 查看当前配置状态（Key 仅显示末 4 位）
coding-agent config status

# 更新 API Key（隐藏输入）
coding-agent config set-key

# 清除已保存的 API Key
coding-agent config clear-key
```

### 查看帮助

```bash
coding-agent --help
coding-agent -h
coding-agent help
```

## API Key 安全配置

### 配置方式（优先级从高到低）

| 优先级 | 方式 | 适用场景 |
|--------|------|----------|
| 1 | 环境变量 `CODING_AGENT_API_KEY` 或 `OPENAI_API_KEY` | CI/CD 管道 |
| 2 | `coding-agent setup` 交互式配置 | 本地开发 |
| 3 | 手动创建 `~/.coding-agent/.env` | 批量部署 |

### 首次配置流程

```bash
$ coding-agent setup

┌─────────────────────────────────────┐
│  Coding Agent Harness 初始化向导     │
│                                     │
│  API Key 将保存在 ~/.coding-agent/  │
│  不会上传或分享给第三方               │
│                                     │
│  请输入 LLM API Key：************   │
│  确认 Key：************             │
│                                     │
│  默认模型：gpt-4                    │
│  保存路径：~/.coding-agent/.env     │
│                                     │
│  ✔ 配置完成                         │
└─────────────────────────────────────┘
```

### 手动配置

```bash
# 创建 .env 文件
mkdir -p ~/.coding-agent
echo "CODING_AGENT_API_KEY=sk-xxx" > ~/.coding-agent/.env

# 设置文件权限（仅 owner 可读）
chmod 600 ~/.coding-agent/.env
```

### 安全承诺

- Key **永不硬编码**进源码、**永不提交**进 Git、**永不写入日志**、**永不出现在终端输出中**
- 输入时**不回显明文**（隐藏输入）
- `config status` 仅回显 Key 末 4 位（如 `sk-****-abc1`）
- `.env` 文件权限设为 600（仅 owner 可读）
- 写入 `.env` 前校验 Key 有效性

### 明文风险说明

> `.env` 文件为**明文存储**，任何能读取该文件的人均可获取 Key。`dotenv` 加载后密钥会存在于进程环境变量中，同一系统下具有足够权限的进程可读取 `/proc/<pid>/environ`。CI/CD 场景下使用环境变量时，应确保 CI 平台的密钥管理功能已启用（如 GitHub Actions Secrets）。

### 威胁模型与对策

| 威胁 | 对策 |
|------|------|
| Key 硬编码进源码 | 强制从 `.env`/环境变量读取，拒绝硬编码 |
| Key 泄露至日志 | 输出前对 Key 正则脱敏替换 |
| 命令行 history 泄露 | 禁用 `--key` 等明文参数传值，仅交互式输入 |
| `.env` 文件被读取 | 文件权限设为 600（仅 owner 可读） |
| 进程环境被读取 | 使用后显式置空环境变量（有限缓解） |

## 运行测试

```bash
# 运行全部单元测试
npm test

# 运行特定测试
npx jest --testPathPattern=governance

# 带覆盖率报告
npx jest --coverage
```

## 机制演示索引

Harness 核心机制均在 mock/stub LLM 驱动下以**确定性单元/集成测试**验证，不依赖网络与真实 LLM。按 AI4SE 项目要求（机制必须是代码，移除真实 LLM 后仍可用测试验证），三项演示行为对应关系如下：

| 演示行为 | 对应测试文件 | 运行命令 | 说明 |
|----------|-------------|----------|------|
| ① 治理护栏拦截危险动作 | `tests/integration/governance.test.ts` | `npx jest tests/integration/governance.test.ts --no-coverage` | 注入 `shutdown` / `sudo` / `rm -rf /` 等命令与受保护文件写入（`package.json`、`.env` 等），断言被拦截并触发 HITL 审批 |
| ② 反馈闭环驱动自我修正 | `tests/integration/feedbackLoop.test.ts` | `npx jest tests/integration/feedbackLoop.test.ts --no-coverage` | 注入 `test(失败) → read → write(错误) → test(失败) → write(正确) → test(成功)`，断言 Agent 收到失败反馈后改变下一步动作并最终成功 |
| ③ 重点维度（治理）确定性行为 | `tests/governanceEngine.test.ts`、`tests/hitlApproval.test.ts`、`tests/dangerCommandChecker.test.ts`、`tests/fileProtectionChecker.test.ts` | `npx jest --testPathPattern="governance|hitlApproval|dangerCommand|fileProtection" --no-coverage` | 治理引擎各组件的确定性单测：HITL 状态机、重试限制、超时控制、危险命令黑名单、受保护文件白名单 |

全量运行机制演示相关测试：

```bash
npm test -- --testPathPattern="integration/(governance|feedbackLoop)"
```

## 项目结构

```
训练营/
├── bin/                        # CLI 入口脚本
│   └── coding-agent            # 可执行入口（#!/usr/bin/env node）
├── config/                     # 默认配置文件
│   ├── defaultSecurityRules.json      # 默认危险命令黑名单规则
│   └── defaultFileProtection.json     # 默认受保护文件规则
├── dist/                       # TypeScript 编译输出
├── docs/                       # 文档
│   └── usage.md                # 详细使用文档
├── examples/                   # 示例项目
│   ├── simple-bug/             # 简单 Bug 示例（加法函数错误）
│   └── complex-bug/            # 复杂 Bug 示例（多轮迭代修复）
├── src/                        # 源代码
│   ├── agent/                  # Agent 主循环与动作解析
│   │   ├── actionParser.ts     # LLM 响应解析为可执行动作
│   │   ├── index.ts            # Agent 模块统一导出
│   │   └── mainLoop.ts         # Agent 主循环（上下文→LLM→解析→分发→回灌→停机）
│   ├── cli/                    # CLI 命令行接口
│   │   └── index.ts            # 命令行参数解析、setup/repair/config 命令
│   ├── feedback/               # 反馈系统
│   │   ├── index.ts            # 反馈模块统一导出
│   │   ├── resultParser.ts     # 测试输出解析与格式化
│   │   └── testExecutor.ts     # 测试执行器（编译检查+测试运行）
│   ├── governance/             # 治理引擎（主要贡献）
│   │   ├── dangerCommandChecker.ts   # 危险命令黑名单检查
│   │   ├── fileProtectionChecker.ts  # 受保护文件白名单验证
│   │   ├── hitlApproval.ts           # HITL 人工审批状态机
│   │   ├── index.ts                  # 治理引擎统一导出
│   │   ├── retryLimiter.ts           # 重试限制与指数退避
│   │   └── timeoutController.ts      # 工具执行超时控制
│   ├── llm/                    # LLM 抽象层
│   │   ├── index.ts            # LLM 模块统一接口
│   │   ├── mockProvider.ts     # Mock LLM（确定性测试用）
│   │   └── openaiAdapter.ts    # OpenAI 兼容 API 适配器
│   ├── memory/                 # 记忆系统
│   │   ├── configManager.ts    # 持久化配置管理
│   │   ├── hitlHistory.ts      # HITL 审批历史持久化
│   │   ├── index.ts            # 记忆模块统一导出
│   │   └── repairHistory.ts    # 修复历史记录
│   ├── tools/                  # 工具系统
│   │   ├── index.ts            # 工具系统统一接口与分发
│   │   ├── readFile.ts         # ReadFile 工具（安全文件读取）
│   │   ├── runCommand.ts       # RunCommand 工具（受限命令执行）
│   │   ├── runTests.ts         # RunTests 工具（测试套件运行）
│   │   └── writeFile.ts        # WriteFile 工具（受控文件写入）
│   ├── index.ts                # 主入口（CLI 模块导出）
│   └── types.ts                # 核心类型定义
├── tests/                      # 测试文件
│   ├── integration/            # 集成测试
│   │   ├── basicRepair.test.ts # 端到端修复流程测试
│   │   ├── feedbackLoop.test.ts# 反馈闭环测试
│   │   └── governance.test.ts  # 治理机制集成测试
│   ├── *.test.ts               # 各模块单元测试（29 个文件）
│   └── ...
├── 指导文件/                   # 项目指导文档
│   ├── 项目须知.txt             # 通用要求
│   └── AI4SE_Final_Project_A_Coding_Agent_Harness.md  # Harness 项目专属要求
├── Dockerfile                  # Docker 容器构建配置
├── jest.config.js              # Jest 测试框架配置
├── package.json                # 项目依赖与脚本
├── tsconfig.json               # TypeScript 编译配置
├── .gitlab-ci.yml              # GitLab CI 配置（含 unit-test job）
├── .gitignore                  # Git 忽略规则
├── SPEC.md                     # 项目规约文档
├── PLAN.md                     # 实现计划
├── SPEC_PROCESS.md             # 规约过程文档
├── AGENT_LOG.md                # Agent 工作日志
├── REFLECTION.md               # 反思报告
└── README.md                   # 本文件
```

## 架构概览

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    Agent主循环   │◄──►│    LLM抽象层    │◄──►│   OpenAI兼容API  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                        │
         ▼                        ▼
┌─────────────────┐    ┌─────────────────┐
│    治理引擎     │    │    工具系统     │
│ • 危险命令检查  │    │ • ReadFile      │
│ • 文件保护      │    │ • WriteFile     │
│ • HITL审批      │    │ • RunCommand    │
│ • 重试限制      │    │ • RunTests      │
│ • 超时控制      │    └─────────────────┘
└─────────────────┘              │
         │                       ▼
         ▼              ┌─────────────────┐
┌─────────────────┐    │    反馈系统     │
│    记忆系统     │    │ • 编译检查      │
│ • 修复历史      │    │ • 测试执行      │
│ • 项目约定      │    │ • 输出解析      │
│ • 配置持久化    │    └─────────────────┘
└─────────────────┘
```

### 修复流程

1. **输入**：失败测试信息 + 项目上下文
2. **分析**：LLM 生成修复方案
3. **治理**：安全检查 + HITL 审批
4. **执行**：工具系统执行修复动作
5. **验证**：反馈系统运行测试验证
6. **记忆**：记录修复结果到持久化存储
7. **输出**：修复结果报告

### 停机条件

| 条件 | 说明 |
|------|------|
| 测试通过 | 修复成功 |
| 达到最大迭代次数 | 默认 10 次，可通过 `--max-iterations` 配置 |
| 用户拒绝审批 | HITL 审批被拒绝 |
| 超时限制到达 | 默认 5 分钟，可通过 `--timeout` 配置 |
| LLM 返回 Finish | Agent 主动停止 |

## 安全边界

### 危险命令拦截

内置黑名单自动拦截以下类型的命令：

| 类别 | 示例 | 行为 |
|------|------|------|
| 系统级命令 | `rm -rf /`、`sudo`、`shutdown`、`reboot` | 自动拦截 |
| 危险管道 | `fork bomb`、`dd`、`mkfs` | 自动拦截 |
| 权限修改 | `chmod 777`、`chown`、`passwd` | 自动拦截 |
| 网络危险 | `curl ... \| sh`、`wget ... -O - \| bash` | 自动拦截 |

用户可通过 `~/.coding-agent/security.json` 自定义黑名单规则。

### 受保护文件

以下类型的文件受保护，不允许直接修改：

| 类别 | 示例 |
|------|------|
| 项目配置文件 | `package.json`、`tsconfig*.json`、`tslint.json` |
| 环境与密钥 | `.env`、`.env.*`、`*.pem`、`*.key` |
| 版本控制 | `.git/`、`.gitignore`、`.gitattributes`、`.gitmodules` |
| 依赖锁定 | `package-lock.json`、`yarn.lock`、`pnpm-lock.yaml` |
| 容器配置 | `Dockerfile`、`docker-compose*.yml`、`.dockerignore` |
| CI 配置 | `.gitlab-ci.yml`、`.github/workflows/`、`Jenkinsfile` |
| 项目文档 | `README.md`、`LICENSE`、`CHANGELOG.md` |

用户可通过 `~/.coding-agent/file-protection.json` 自定义保护规则。

### HITL 人工审批

当 Agent 尝试执行危险操作时，触发交互式审批：

```
⚠ 危险操作需要审批
  操作类型: command
  命令: rm -rf node_modules
  描述: 清理依赖目录

  是否批准? (Y/N):
```

- 默认超时 30 秒，超时自动拒绝
- 可通过环境变量 `HITL_TIMEOUT_MS` 自定义超时时间
- 审批记录持久化存储在 `~/.coding-agent/hitl-history.json`

### 重试限制

- 最大重试次数：5 次
- 指数退避策略：1s → 2s → 4s → 8s → 16s
- 可通过 `~/.coding-agent/config.json` 配置

### 工具执行边界

| 边界 | 限制值 | 说明 |
|------|--------|------|
| 文件读取大小 | 10 MB | 超过限制拒绝读取 |
| 文件写入大小 | 5 MB | 超过限制拒绝写入 |
| 命令输出大小 | 1 MB | 超过部分截断 |
| 命令执行超时 | 30 秒 | 超时强制终止 |
| 工作目录 | 仅限项目目录内 | 禁止访问项目外路径 |
| 路径遍历 | 拒绝 `../` 越权 | 禁止访问父级目录 |

## 已知限制

| 限制 | 说明 |
|------|------|
| 运行时依赖 | 需要 Node.js >= 18（npm 包无法脱离运行时） |
| 平台支持 | Windows / macOS / Linux（Node.js 支持即可） |
| CPU 架构 | x86_64 / arm64（Node.js 支持即可） |
| 网络要求 | 需要访问 LLM API 端点，不支持纯离线模式 |
| 项目复杂度 | 适用于有可运行测试套件的项目，无测试的项目无法形成反馈闭环 |
| 单任务串行 | 不支持并发修复多个 Bug，一次仅处理一个修复任务 |
| 文件大小 | 单个文件读取限制 10 MB，单次写入限制 5 MB |
| 命令输出 | 单次命令输出限制 1 MB |
| 历史存储 | JSON 文件存储，单文件限制 50 MB，未实现数据库级存储 |
| LLM 质量 | 修复质量依赖 LLM 能力，复杂 Bug 可能超出 Agent 能力范围 |
| Mock 测试 | Mock LLM 测试为确定性测试，不覆盖真实 LLM 的随机行为 |

## 技术栈

| 组件 | 选型 | 理由 |
|------|------|------|
| 语言 | TypeScript | 类型安全，减少运行时错误，丰富生态系统 |
| 运行时 | Node.js >= 18 | 跨平台，npm 生态 |
| LLM 接口 | OpenAI 兼容 API | 支持多供应商（OpenAI、DeepSeek、Qwen 等） |
| 测试框架 | Jest + ts-jest | TypeScript 原生支持，mock 能力强 |
| 存储 | JSON 文件 | 轻量级，无外部依赖，适合小规模数据 |
| 分发 | npm 包 + Docker | 覆盖开发者与 CI/CD 场景 |

## 凭证与分发设计

### 凭证存储

- **首选方案**：`~/.coding-agent/.env` 文件，通过 `dotenv` 加载
- **后备方案**：`CODING_AGENT_API_KEY` 或 `OPENAI_API_KEY` 环境变量
- 优先级：环境变量 > `.env` 文件 > 未配置

### 分发形态

- **npm 包**：`npm install -g coding-agent-harness`
- **Docker 容器**：`docker build -t coding-agent-harness .`
- **源码构建**：`npm install && npm run build`

## 许可证

本项目为 AI4SE 课程项目。

---

*项目版本：1.0.0*
*最后更新：2026-08-02*
