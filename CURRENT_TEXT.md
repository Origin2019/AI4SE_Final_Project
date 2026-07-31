# CURRENT_TEXT.md — 当前开发上下文

## 项目概况
Coding Agent Harness — 自动修复代码 bug 的 AI Agent，TypeScript + Node.js，npm 包分发。

## 当前进度
- ✅ Task 1: 项目初始化 (package.json, tsconfig.json, jest, 入口)
- ✅ Task 2: 核心数据模型 (src/types.ts: RepairTask, RepairAction, GovernanceRule, HITLRequest/Response/Module)
- ✅ Task 3: ReadFile 工具 (src/tools/readFile.ts)
- ✅ Task 4: WriteFile 工具 (src/tools/writeFile.ts)
- ✅ Task 5: RunCommand 工具 (src/tools/runCommand.ts)
- ⬜ Task 6: RunTests 工具 — **下一步**

## 关键文件目录
```
src/
  types.ts          — 所有数据模型类型定义
  index.ts          — 最小入口文件
  tools/
    readFile.ts     — 安全文件读取，路径验证，大小限制 10MB
    writeFile.ts    — 受控文件写入，可选备份，大小限制 10MB
    runCommand.ts   — 命令执行，cwd 限制，超时控制 30s，输出限制 1MB
tests/
  project-setup.test.ts  — 14 tests
  types.test.ts          — 23 tests
  readFile.test.ts       — 15 tests
  writeFile.test.ts      — 18 tests
  runCommand.test.ts     — 10 tests
总计: 80 tests, 全部通过
```

## 技术约定
- 语言：TypeScript strict mode, ES2020, commonjs
- 测试框架：Jest + ts-jest, node 环境
- 工具模式：每个工具导出 `XxxResult` 接口 + `XxxOptions` 接口 + 异步函数
- 路径安全：`path.resolve()` 后验证必须在 projectPath 内
- 默认值：文件大小 10MB, 命令超时 30s, 输出限制 1MB
- 测试模式：`beforeEach` 创建临时目录 + `afterEach` 清理
- TDD：先写测试 → 确认失败 → 实现 → 确认通过

## 下一步：Task 6 — RunTests Tool
**Prerequisites:** Task 2
**文件:** src/tools/runTests.ts (新建)
**测试:** 测试执行成功/失败、输出解析、超时处理、错误处理
**验证:** 测试命令执行正确、输出捕获和解析、超时处理正常