# Coding Agent Harness 使用文档

## 1. 概述

Coding Agent Harness 是一个基于 LLM 的自动化代码 Bug 修复工具。它将 LLM 的智能决策能力与工程化的安全护栏、反馈闭环和记忆机制相结合，实现安全可靠的自动化代码修复。

### 核心特性

- **自动修复**：自动检测并修复运行时异常
- **安全护栏**：多层治理机制（危险命令拦截、文件保护、人工审批）
- **反馈闭环**：自动运行测试验证修复效果
- **记忆系统**：记录修复历史，避免重复尝试无效方案
- **CLI 界面**：简洁的命令行接口，易于集成到 CI/CD 流程

---

## 2. 安装

### 环境要求

- Node.js >= 18
- npm >= 8

### 安装步骤

```bash
npm install -g coding-agent-harness
```

验证安装：

```bash
coding-agent --help
```

---

## 3. 快速开始

### 3.1 初始化配置

首次使用需要配置 LLM API Key：

```bash
coding-agent setup
```

按提示输入 API Key，配置将保存在 `~/.coding-agent/` 目录下。

### 3.2 修复 Bug

```bash
coding-agent repair --project ./my-project --test-output ./test-output.txt
```

参数说明：
- `--project <path>`：项目路径（必需）
- `--test-output <file>`：测试失败输出文件路径（可选，不指定则从 stdin 读取）
- `--max-iterations <n>`：最大迭代次数（默认 10）
- `--timeout <ms>`：超时时间（默认 300000ms，即 5 分钟）

### 3.3 从标准输入传入测试输出

```bash
npm test 2>&1 | coding-agent repair --project ./my-project
```

---

## 4. 命令参考

### 4.1 `repair` - 执行代码修复

```
coding-agent repair --project <path> [options]
```

| 选项 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `--project <path>` | string | 必需 | 项目路径 |
| `--test-output <file>` | string | stdin | 测试输出文件路径 |
| `--max-iterations <n>` | number | 10 | 最大迭代次数 |
| `--timeout <ms>` | number | 300000 | 超时时间（毫秒） |

**示例：**

```bash
# 基本修复
coding-agent repair --project ./my-project

# 指定最大迭代次数
coding-agent repair --project ./my-project --max-iterations 5

# 从文件读取测试输出
coding-agent repair --project ./my-project --test-output ./logs/failures.txt

# 自定义超时
coding-agent repair --project ./my-project --timeout 600000
```

**输出格式：**

```
═══════════════════════════════════
  修复结果: 成功
  状态: 完成
  任务ID: task-abc123
  迭代次数: 3
  动作数量: 5
  动作统计:
    read: 2
    write: 2
    test: 1
═══════════════════════════════════
```

### 4.2 `setup` - 初始化配置向导

```
coding-agent setup
```

交互式配置向导，引导用户设置 API Key 和默认模型。

### 4.3 `config` - 管理配置

```
coding-agent config <subcommand>
```

| 子命令 | 说明 |
|--------|------|
| `status` | 显示当前配置状态（API Key 仅回显末 4 位） |
| `set-key` | 交互式更新 API Key |
| `clear-key` | 清除已保存的 API Key |

**示例：**

```bash
# 查看配置状态
coding-agent config status

# 更新 API Key
coding-agent config set-key

# 清除 API Key
coding-agent config clear-key
```

### 4.4 `help` - 显示帮助

```
coding-agent --help
coding-agent -h
coding-agent help
```

---

## 5. 安全机制

### 5.1 危险命令拦截

系统内置危险命令黑名单，自动拦截以下类型的命令：
- 系统级命令：`rm -rf`、`sudo`、`chmod`、`shutdown` 等
- 危险管道：`fork bomb`、`dd`、`mkfs` 等
- 权限修改：`chown`、`passwd` 等

用户可通过 `~/.coding-agent/security.json` 自定义规则。

### 5.2 文件保护

以下类型的文件受保护，不允许直接修改：
- 配置文件：`package.json`、`tsconfig*.json`、`.env`
- 版本控制：`.git/` 目录
- 依赖文件：`yarn.lock`、`package-lock.json`
- 容器文件：`Dockerfile`、`docker-compose*.yml`

用户可通过 `~/.coding-agent/file-protection.json` 自定义规则。

### 5.3 人工审批 (HITL)

当 Agent 尝试执行危险操作时，会触发人工审批流程：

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

### 5.4 重试限制

- 最大重试次数：5 次
- 采用指数退避策略：1s → 2s → 4s → 8s → 16s
- 可通过 `~/.coding-agent/config.json` 配置

### 5.5 API Key 安全

- API Key 通过环境变量 `CODING_AGENT_API_KEY` 或 `OPENAI_API_KEY` 传入
- 或通过 `setup` 命令保存到 `~/.coding-agent/.env`（权限 600）
- Key 永不硬编码进源码、永不写入日志、永不出现在终端输出中
- `config status` 仅回显 Key 末 4 位（如 `sk-****-abc1`）

---

## 6. 架构概述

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
6. **记忆**：记录修复结果
7. **输出**：修复报告

### 停机条件

- 测试通过（成功）
- 达到最大重试次数
- 用户拒绝审批
- 超时限制到达
- LLM 返回 Finish 动作

---

## 7. 配置参考

### 7.1 配置文件位置

所有配置文件位于 `~/.coding-agent/` 目录：

| 文件 | 用途 |
|------|------|
| `.env` | API Key 存储 |
| `config.json` | 持久化配置参数 |
| `security.json` | 危险命令黑名单 |
| `file-protection.json` | 受保护文件规则 |
| `repair-history.json` | 修复历史记录 |
| `hitl-history.json` | 审批历史记录 |

### 7.2 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `CODING_AGENT_API_KEY` | LLM API Key | - |
| `OPENAI_API_KEY` | LLM API Key（后备） | - |
| `HITL_TIMEOUT_MS` | HITL 审批超时 | 30000 |

### 7.3 LLM 支持

支持所有 OpenAI 兼容 API 的 LLM 供应商：
- OpenAI (GPT-4, GPT-3.5)
- DeepSeek
- Qwen
- 其他兼容供应商

通过环境变量 `OPENAI_BASE_URL` 可自定义 API 端点。

---

## 8. CI/CD 集成

### GitHub Actions 示例

```yaml
name: Auto Bug Fix
on:
  push:
    branches: [main]

jobs:
  repair:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
      - run: npm install
      - run: npm test 2>&1 | tee test-output.txt
        continue-on-error: true
      - run: npx coding-agent-harness repair --project . --test-output test-output.txt
        env:
          CODING_AGENT_API_KEY: ${{ secrets.CODING_AGENT_API_KEY }}
```

---

## 9. 示例项目

项目内置两个示例项目，帮助你快速上手：

### simple-bug

一个简单的计算器项目，包含一个加法函数 bug（`a - b` 应为 `a + b`）。适合演示基本的自动修复流程。

位置：`examples/simple-bug/`

### complex-bug

一个用户管理模块，包含多个相互关联的 bug（类型错误、逻辑错误）。适合演示多轮迭代修复和反馈闭环。

位置：`examples/complex-bug/`

---

## 10. 限制与已知问题

| 限制 | 说明 |
|------|------|
| 运行时依赖 | 需要 Node.js >= 18 |
| 平台支持 | Windows / macOS / Linux |
| 网络要求 | 需要访问 LLM API 端点 |
| 项目复杂度 | 适用于有可运行测试套件的项目 |
| 单任务串行 | 不支持并发修复多个 Bug |
| 文件大小 | 单个文件读取限制 10MB |
| 命令输出 | 单次命令输出限制 1MB |

---

*文档版本：1.0*  
*更新日期：2026-08-01*