# CURRENT_CONTEXT.md

## 项目状态
- **项目**: Coding Agent Harness (AI4SE Final Project)
- **工作目录**: feature/memory worktree
- **最后更新**: 2026-08-01
- **当前任务**: Task 25 已完成，下一个 Task 26

## 已完成任务
| Task | 名称 | 状态 |
|------|------|------|
| 1 | Project Setup and Configuration | ✅ |
| 2 | Core Data Models | ✅ |
| 3 | ReadFile Tool | ✅ |
| 4 | WriteFile Tool | ✅ |
| 5 | RunCommand Tool | ✅ |
| 6 | RunTests Tool | ✅ |
| 7 | Tools Integration | ✅ |
| 8 | Dangerous Command Checker | ✅ |
| 9 | Protected File Checker | ✅ |
| 10 | Human-in-the-Loop Approval (内存版本) | ✅ |
| 11 | Retry Limiter | ✅ |
| 12 | Timeout Controller | ✅ |
| 13 | Governance Integration | ✅ |
| 14 | Test Executor | ✅ |
| 15 | Result Parser | ✅ |
| 16 | Feedback System Integration | ✅ |
| 17 | Repair History | ✅ |
| 18 | Configuration Manager and HITL Persistence | ✅ |
| 19 | Memory System Integration | ✅ |
| 20 | Mock LLM Provider | ✅ |
| 21 | OpenAI-Compatible LLM Adapter | ✅ |
| 22 | LLM Abstraction Layer | ✅ |
| 23 | Agent Action Parser | ✅ |
| 24 | Agent Main Loop | ✅ |
| 25 | Agent Integration | ✅ |

## 当前进度
- **测试总数**: 762 (Task 25 新增 14 个，全部通过)
- **构建状态**: 成功
- **下一个任务**: Task 26 — CLI Interface

## 关键文件
| 文件 | 说明 |
|------|------|
| `src/types.ts` | 核心数据模型 |
| `src/tools/index.ts` | 工具集成层 + dispatchTool 分发 |
| `src/tools/readFile.ts` | ReadFile 工具 |
| `src/tools/writeFile.ts` | WriteFile 工具 |
| `src/tools/runCommand.ts` | RunCommand 工具 |
| `src/tools/runTests.ts` | RunTests 工具（含输出解析） |
| `src/governance/index.ts` | 治理引擎集成层（统一 orchestrator） |
| `src/governance/dangerCommandChecker.ts` | 危险命令检查器（19条默认规则 + 用户配置合并） |
| `src/governance/fileProtectionChecker.ts` | 受保护文件检查器（24条默认规则 + 用户配置合并） |
| `src/governance/hitlApproval.ts` | HITL 审批模块（支持持久化，promptFn 注入可测试，超时可配置） |
| `src/governance/retryLimiter.ts` | 重试限制器（计数、指数退避、历史记录、可配置） |
| `src/governance/timeoutController.ts` | 超时控制器（执行监控、超时终止、资源清理、可配置） |
| `src/feedback/index.ts` | 反馈系统集成层（统一导出 + runFeedbackLoop） |
| `src/feedback/testExecutor.ts` | 测试执行器（构建检查 + 测试执行 + 输出捕获） |
| `src/feedback/resultParser.ts` | 结果解析器（Jest 输出解析 + 反馈格式化 + 框架检测） |
| `src/memory/repairHistory.ts` | 修复历史模块（持久化存储 + 检索 + 过滤 + 按状态/任务ID查询） |
| `src/memory/configManager.ts` | **配置管理器**（load/save/get/set/getDefaults/reset，默认路径 ~/.coding-agent/config.json） |
| `src/memory/hitlHistory.ts` | **HITL 历史持久化**（addEntry/getEntries/getEntry/getEntriesByApproval/getEntriesByActionType/clear） |
| `src/memory/index.ts` | **Memory System 集成层**（统一 createMemorySystem 工厂 + 重新导出所有组件） |
| `src/llm/mockProvider.ts` | Mock LLM Provider（确定性响应、场景匹配、错误模拟、调用跟踪） |
| `src/llm/openaiAdapter.ts` | **OpenAI 兼容 LLM 适配器**（chat、getModel、setModel、多供应商支持、超时控制） |
| `src/llm/index.ts` | **LLM 抽象层**（统一 LLMProvider 接口 + 工厂函数 + 重新导出所有 LLM 组件） |
| `src/agent/actionParser.ts` | **Agent 动作解析器**（解析 LLM 响应为结构化动作，支持 read/write/command/test/finish） |
| `src/agent/mainLoop.ts` | **Agent 主循环**（系统提示构建、LLM 调用、动作解析、治理检查、工具分发、结果回灌、停机控制） |
| `src/agent/index.ts` | **Agent 集成层**（统一导出 + createAgent 工厂函数，集成所有系统组件） |
| `config/defaultSecurityRules.json` | 默认安全规则配置 |
| `config/defaultFileProtection.json` | 默认受保护文件规则配置 |
| `tests/` | 26 个测试套件 |

## 技术约定
- 语言：TypeScript strict mode, ES2020, commonjs
- 测试框架：Jest + ts-jest, node 环境
- 工具模式：每个工具导出 `XxxResult` 接口 + `XxxOptions` 接口 + 异步函数
- 治理模式：每个治理组件导出接口 + 可测试函数，支持依赖注入（如 promptFn、hitlHistory）
- 反馈模式：集成层重新导出所有子模块 + 提供统一 runFeedbackLoop 函数
- 记忆模式：工厂函数 `createXxx`，延迟加载 + 持久化 + 错误容忍
- 路径安全：`path.resolve()` 后验证必须在 projectPath 内
- 默认值：文件大小 10MB, 命令超时 30s, 输出限制 1MB, HITL 超时 30s, maxRetries 3, baseDelayMs 1000, maxDelayMs 60000
- 测试模式：`beforeEach` 创建临时目录 + `afterEach` 清理
- TDD：先写测试 → 确认失败 → 实现 → 确认通过

(End of file)