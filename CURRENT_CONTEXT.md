# CURRENT_CONTEXT.md

## 项目状态
- **项目**: Coding Agent Harness (AI4SE Final Project)
- **工作目录**: feature/governance worktree
- **最后更新**: 2026-07-31
- **当前任务**: Task 9 已完成，下一个 Task 10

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

## 当前进度
- **测试总数**: 244 (全部通过)
- **构建状态**: 成功
- **下一个任务**: Task 10 — Human-in-the-Loop Approval (内存版本)

## 关键文件
| 文件 | 说明 |
|------|------|
| `src/types.ts` | 核心数据模型 |
| `src/tools/index.ts` | 工具集成层 + dispatchTool 分发 |
| `src/tools/readFile.ts` | ReadFile 工具 |
| `src/tools/writeFile.ts` | WriteFile 工具 |
| `src/tools/runCommand.ts` | RunCommand 工具 |
| `src/tools/runTests.ts` | RunTests 工具（含输出解析） |
| `src/governance/dangerCommandChecker.ts` | 危险命令检查器（19条默认规则 + 用户配置合并） |
| `src/governance/fileProtectionChecker.ts` | 受保护文件检查器（24条默认规则 + 用户配置合并） |
| `config/defaultSecurityRules.json` | 默认安全规则配置 |
| `config/defaultFileProtection.json` | 默认受保护文件规则配置 |
| `tests/` | 9 个测试套件 |

## 技术约定
- 语言：TypeScript strict mode, ES2020, commonjs
- 测试框架：Jest + ts-jest, node 环境
- 工具模式：每个工具导出 `XxxResult` 接口 + `XxxOptions` 接口 + 异步函数
- 治理模式：每个治理组件导出接口 + 可测试函数，配置支持内置默认 + 用户覆盖
- 路径安全：`path.resolve()` 后验证必须在 projectPath 内
- 默认值：文件大小 10MB, 命令超时 30s, 输出限制 1MB
- 测试模式：`beforeEach` 创建临时目录 + `afterEach` 清理
- TDD：先写测试 → 确认失败 → 实现 → 确认通过

(End of file)