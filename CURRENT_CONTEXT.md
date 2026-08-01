# CURRENT_CONTEXT.md

## 项目状态
- **项目**: Coding Agent Harness (AI4SE Final Project)
- **工作目录**: feature/cli worktree
- **最后更新**: 2026-08-02
- **当前任务**: Task 30 已完成，所有任务完成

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
| 26 | CLI Interface | ✅ |
| 27 | Integration Testing - Basic Repair | ✅ |
| 28 | Integration Testing - Governance | ✅ |
| 29 | Integration Testing - Feedback Loop | ✅ |
| 30 | Documentation and Examples | ✅ |

## 当前进度
- **测试总数**: 924 (Task 30 新增 31 个，全部通过)
- **构建状态**: 成功
- **所有 30 个任务全部完成**

## 关键文件
| 文件 | 说明 |
|------|------|
| `src/types.ts` | 核心数据模型 |
| `src/tools/` | 工具系统（readFile/writeFile/runCommand/runTests/index） |
| `src/governance/` | 治理引擎（dangerCommandChecker/fileProtectionChecker/hitlApproval/retryLimiter/timeoutController/index） |
| `src/feedback/` | 反馈系统（testExecutor/resultParser/index） |
| `src/memory/` | 记忆系统（repairHistory/configManager/hitlHistory/index） |
| `src/llm/` | LLM 抽象层（mockProvider/openaiAdapter/index） |
| `src/agent/` | Agent 系统（actionParser/mainLoop/index） |
| `src/cli/index.ts` | CLI 界面（parseArgs/showHelp/formatResult/run） |
| `docs/usage.md` | 使用文档 |
| `examples/simple-bug/` | 简单 bug 示例项目 |
| `examples/complex-bug/` | 复杂 bug 示例项目 |
| `config/defaultSecurityRules.json` | 默认安全规则配置 |
| `config/defaultFileProtection.json` | 默认受保护文件规则配置 |
| `tests/` | 30 个测试套件（924 个测试） |
| `tests/integration/` | 集成测试（basicRepair.test.ts、governance.test.ts、feedbackLoop.test.ts） |
| `tests/documentation.test.ts` | 文档和示例验证测试 |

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
- CLI 依赖注入：CLIRunOptions 支持注入所有工厂函数和 promptFn，便于测试

(End of file)