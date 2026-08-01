# Coding Agent Harness - Iteration 3 Implementation Plan

## Overview
Based on the finalized SPEC.md, this plan outlines the implementation of a Coding Agent Harness for automated test-driven bug repair with a focus on Governance mechanisms.

## Input Standardization
**Input:**
- Project Path
- Existing Failing Unit Test Output

## Task Breakdown

### Task 1: Project Setup and Configuration ✅ COMPLETED
**Goal:** Initialize TypeScript project structure with basic configuration
**Status:** Completed 2026-07-31
**Prerequisites:** None
**Files to modify:**
- package.json (new) ✅
- tsconfig.json (new) ✅
- .gitignore (existing) ✅
- README.md (new) ✅
- src/index.ts (new) ✅
- tests/project-setup.test.ts (new) ✅
- jest.config.js (new) ✅

**Tests to write:**
- Project setup validation test ✅
- TypeScript compilation test ✅

**Validation method:**
- npm run build should succeed
- npm test should run basic test suite

**Expected output:**
- Functional TypeScript project structure
- Basic build and test scripts working

### Task 2: Core Data Models ✅ COMPLETED
**Goal:** Implement TypeScript interfaces and types for the system
**Status:** Completed 2026-07-31
**Prerequisites:** Task 1
**Files to modify:**
- src/types.ts (new) ✅

**Tests to write:**
- Type validation tests for RepairTask, RepairAction, GovernanceRule ✅
- Interface compatibility tests ✅

**Validation method:**
- TypeScript compilation without errors ✅
- Runtime type checking tests pass ✅

**Expected output:**
- Complete type definitions matching SPEC.md data model ✅
- Type-safe foundation for implementation ✅

### Task 3: ReadFile Tool Implementation ✅ COMPLETED
**Goal:** Implement the ReadFile tool for safe file reading
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/tools/readFile.ts (new) ✅
- tests/readFile.test.ts (new) ✅

**Tests to write:**
- File reading success/failure tests ✅
- Path validation tests ✅
- File size limit tests ✅
- Error handling tests ✅

**Validation method:**
- 15 tests all passing ✅
- npm run build succeeds ✅

**Expected output:**
- Working ReadFile tool with safety controls ✅

### Task 4: WriteFile Tool Implementation ✅ COMPLETED
**Goal:** Implement the WriteFile tool for controlled file writing
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/tools/writeFile.ts (new) ✅
- tests/writeFile.test.ts (new) ✅

**Tests to write:**
- File writing success/failure tests ✅
- Path validation tests ✅
- Backup creation tests (optional) ✅
- Content size limit tests ✅
- Error handling tests ✅

**Validation method:**
- Files are written correctly within project directory ✅
- Invalid operations are rejected ✅
- Error cases are handled gracefully ✅

**Expected output:**
- Working WriteFile tool with safety controls ✅

### Task 5: RunCommand Tool Implementation ✅ COMPLETED
**Goal:** Implement the RunCommand tool for restricted command execution
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/tools/runCommand.ts (new) ✅
- tests/runCommand.test.ts (new) ✅

**Tests to write:**
- Command execution tests ✅
- Working directory restriction tests ✅
- Timeout enforcement tests ✅
- Error handling tests ✅

**Validation method:**
- Commands execute within project directory ✅
- Timeouts are enforced ✅
- Error cases are handled gracefully ✅

**Expected output:**
- Working RunCommand tool with execution controls ✅

### Task 6: RunTests Tool Implementation ✅ COMPLETED
**Goal:** Implement the RunTests tool for test suite execution
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/tools/runTests.ts (new) ✅

**Tests to write:**
- Test execution success/failure tests ✅
- Output parsing tests ✅
- Timeout handling tests ✅
- Error handling tests ✅

**Validation method:**
- Test commands execute correctly ✅
- Output is captured and parsed ✅
- Timeouts are handled properly ✅

**Expected output:**
- Working RunTests tool with result parsing ✅

### Task 7: Tools Integration ✅ COMPLETED
**Goal:** Create tools index and integration layer
**Status:** Completed 2026-07-31
**Prerequisites:** Tasks 3-6
**Files to modify:**
- src/tools/index.ts (new) ✅

**Tests to write:**
- Tool integration tests ✅
- Tool selection and dispatch tests ✅
- Error propagation tests ✅

**Validation method:**
- Tools are correctly exported and accessible ✅
- Tool selection works as expected ✅

**Expected output:**
- Integrated tool system ready for agent use ✅

### Task 8: Dangerous Command Checker ✅ COMPLETED
**Goal:** Implement blacklist-based dangerous command detection with configurable rules
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/governance/dangerCommandChecker.ts (new) ✅
- config/defaultSecurityRules.json (new) ✅
- tests/dangerCommandChecker.test.ts (new) ✅

**Tests to write:**
- Blacklist pattern matching tests（默认包含系统命令、危险管道、权限修改） ✅
- Dangerous command detection tests ✅
- Edge case command validation tests ✅
- Configuration loading tests（内置默认+用户配置~/.coding-agent/security.json） ✅

**Validation method:**
- Dangerous commands are correctly identified ✅
- False positives/negatives are minimized ✅
- Configuration is properly loaded（默认规则+用户覆盖） ✅

**Expected output:**
- Working dangerous command checker with configurable blacklist ✅

### Task 9: Protected File Checker ✅ COMPLETED
**Goal:** Implement whitelist-based protected file validation
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/governance/fileProtectionChecker.ts (new) ✅
- config/defaultFileProtection.json (new) ✅
- tests/fileProtectionChecker.test.ts (new) ✅

**Tests to write:**
- Protected file path validation tests ✅
- Whitelist pattern matching tests ✅
- Edge case file path tests ✅
- Configuration loading tests ✅

**Validation method:**
- Protected files are correctly identified ✅
- Invalid operations on protected files are blocked ✅
- Configuration is properly loaded ✅

**Expected output:**
- Working protected file checker ✅

### Task 10: Human-in-the-Loop Approval (内存版本) ✅ COMPLETED
**Goal:** Implement interactive approval mechanism for dangerous operations with in-memory storage
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/governance/hitlApproval.ts (new) ✅
- tests/hitlApproval.test.ts (new) ✅

**Tests to write:**
- Approval prompt tests ✅
- User input validation tests ✅
- Timeout handling tests (默认30秒，可配置) ✅
- Approval state management tests ✅
- TypeScript API接口验证 ✅

**Validation method:**
- Prompts are displayed correctly ✅
- User input is properly validated ✅
- Timeouts work as expected ✅
- API接口符合规范 ✅

**Expected output:**
- Working HITL approval system with in-memory storage ✅

### Task 11: Retry Limiter ✅ COMPLETED
**Goal:** Implement retry counting and limiting mechanism
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/governance/retryLimiter.ts (new) ✅

**Tests to write:**
- Retry counting tests ✅
- Limit enforcement tests ✅
- Reset functionality tests ✅
- Exponential backoff tests ✅

**Validation method:**
- Retry counts are accurately tracked ✅
- Limits are properly enforced ✅
- Reset functionality works ✅

**Expected output:**
- Working retry limiting system ✅

### Task 12: Timeout Controller ✅ COMPLETED
**Goal:** Implement execution timeout enforcement
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/governance/timeoutController.ts (new) ✅

**Tests to write:**
- Timeout enforcement tests ✅
- Resource cleanup tests ✅
- Error handling tests ✅
- Configuration tests ✅

**Validation method:**
- Timeouts are properly enforced ✅
- Resources are cleaned up after timeout ✅
- Configuration is correctly applied ✅

**Expected output:**
- Working timeout control system ✅

### Task 13: Governance Integration ✅ COMPLETED
**Goal:** Combine all governance components into unified engine
**Status:** Completed 2026-07-31
**Prerequisites:** Tasks 8-12
**Files to modify:**
- src/governance/index.ts (new) ✅
- tests/governanceEngine.test.ts (new) ✅

**Tests to write:**
- Governance rule application tests ✅
- Multi-check integration tests ✅
- Error handling tests ✅
- Configuration validation tests ✅

**Validation method:**
- All governance checks work together ✅
- Rules are applied in correct order ✅
- Errors are properly handled ✅

**Expected output:**
- Complete governance engine ready for agent use ✅

### Task 14: Test Executor ✅ COMPLETED
**Goal:** Implement test execution component
**Status:** Completed 2026-07-31
**Prerequisites:** Task 2
**Files to modify:**
- src/feedback/testExecutor.ts (new) ✅
- tests/testExecutor.test.ts (new) ✅

**Tests to write:**
- Test command execution tests ✅
- Output capture tests ✅
- Error handling tests ✅
- Timeout tests ✅
- Build command tests ✅

**Validation method:**
- Tests are executed correctly ✅
- Output is properly captured ✅
- Errors are handled gracefully ✅

**Expected output:**
- Working test execution component ✅

### Task 15: Result Parser ✅ COMPLETED
**Goal:** Implement test result parsing and formatting
**Status:** Completed 2026-07-31
**Prerequisites:** Task 14
**Files to modify:**
- src/feedback/resultParser.ts (new) ✅

**Tests to write:**
- Test output parsing tests ✅
- Result formatting tests ✅
- Error case parsing tests ✅
- Framework-specific parser tests ✅

**Validation method:**
- Test results are correctly parsed ✅
- Feedback is structured appropriately ✅
- Error cases are handled gracefully ✅

**Expected output:**
- Working test result parser ✅

### Task 16: Feedback System Integration ✅ COMPLETED
**Goal:** Combine feedback components into unified system
**Status:** Completed 2026-07-31
**Prerequisites:** Tasks 14-15
**Files to modify:**
- src/feedback/index.ts (new) ✅

**Tests to write:**
- End-to-end feedback flow tests ✅
- Error propagation tests ✅
- Integration with tools tests ✅

**Validation method:**
- Feedback system works as a whole ✅
- Errors are properly propagated ✅
- Integration with tools is correct ✅

**Expected output:**
- Complete feedback system ready for agent use ✅

### Task 17: Repair History ✅ COMPLETED
**Goal:** Implement persistent repair history storage
**Status:** Completed 2026-08-01
**Prerequisites:** Task 2
**Files to modify:**
- src/memory/repairHistory.ts (new) ✅

**Tests to write:**
- History record creation tests ✅
- History retrieval tests ✅
- Data persistence tests ✅
- Error handling tests ✅

**Validation method:**
- History records are correctly stored ✅
- Data persists across sessions ✅
- Error cases are handled gracefully ✅

**Expected output:**
- Working repair history system ✅

### Task 18: Configuration Manager and HITL Persistence ✅ COMPLETED
**Goal:** Implement persistent configuration storage and upgrade HITL to persistent storage
**Status:** Completed 2026-08-01
**Prerequisites:** Task 2, Task 10
**Files to modify:**
- src/memory/configManager.ts (new) ✅
- src/memory/hitlHistory.ts (new) ✅
- src/governance/hitlApproval.ts (update to use persistent storage) ✅

**Tests to write:**
- Configuration loading tests ✅
- Configuration saving tests ✅
- Default values tests ✅
- Error handling tests ✅
- HITL persistence tests (读写~/.coding-agent/hitl-history.json) ✅
- Data migration tests (内存数据到持久化) ✅

**Validation method:**
- Configuration is correctly loaded and saved ✅
- Default values are applied correctly ✅
- HITL记录持久化存储和检索正常 ✅
- Error cases are handled gracefully ✅

**Expected output:**
- Working configuration management system ✅
- HITL系统升级为持久化存储 ✅

### Task 19: Memory System Integration ✅ COMPLETED
**Goal:** Combine memory components into unified system
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 17-18
**Files to modify:**
- src/memory/index.ts (new) ✅
- tests/memoryIntegration.test.ts (new) ✅

**Tests to write:**
- Memory system integration tests ✅
- Data consistency tests ✅
- Error handling tests ✅

**Validation method:**
- Memory system works as a whole ✅
- Data is consistent across components ✅
- Errors are properly handled ✅

**Expected output:**
- Complete memory system ready for agent use ✅

### Task 20: Mock LLM Provider ✅ COMPLETED
**Goal:** Implement deterministic mock LLM for testing
**Status:** Completed 2026-08-01
**Prerequisites:** Task 2
**Files to modify:**
- src/llm/mockProvider.ts (new) ✅

**Tests to write:**
- Mock response generation tests ✅
- Deterministic behavior tests ✅
- Error simulation tests ✅
- Integration tests with agent ✅

**Validation method:**
- Mock responses are generated correctly ✅
- Behavior is deterministic ✅
- Error cases are properly simulated ✅

**Expected output:**
- Working mock LLM provider for testing ✅

### Task 21: OpenAI-Compatible LLM Adapter ✅ COMPLETED
**Goal:** Implement real LLM integration layer
**Status:** Completed 2026-08-01
**Prerequisites:** Task 2
**Files to modify:**
- src/llm/openaiAdapter.ts (new) ✅

**Tests to write:**
- API call formatting tests ✅
- Response parsing tests ✅
- Error handling tests ✅
- Authentication tests ✅

**Validation method:**
- API requests are correctly formatted ✅
- Responses are properly parsed ✅
- Errors are handled gracefully ✅

**Expected output:**
- Working OpenAI-compatible LLM adapter ✅

### Task 22: LLM Abstraction Layer ✅ COMPLETED
**Goal:** Create unified LLM interface and provider selection
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 20-21
**Files to modify:**
- src/llm/index.ts (new) ✅

**Tests to write:**
- Provider selection tests
- Interface compatibility tests
- Error handling tests

**Validation method:**
- LLM providers are correctly selected
- Interface works with both mock and real providers
- Errors are properly handled

**Expected output:**
- Complete LLM abstraction layer

### Task 23: Agent Action Parser ✅ COMPLETED
**Goal:** Implement LLM response parsing into executable actions
**Status:** Completed 2026-08-01
**Prerequisites:** Task 2
**Files to modify:**
- src/agent/actionParser.ts (new) ✅

**Tests to write:**
- Action parsing tests ✅
- Invalid action handling tests ✅
- Error recovery tests ✅

**Validation method:**
- LLM responses are correctly parsed into actions ✅
- Invalid actions are properly handled ✅
- Error recovery works as expected ✅

**Expected output:**
- Working action parser for agent loop ✅

### Task 24: Agent Main Loop ✅ COMPLETED
**Goal:** Implement the core agent iteration logic
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 7, 13, 16, 19, 22, 23
**Files to modify:**
- src/agent/mainLoop.ts (new) ✅
- tests/mainLoop.test.ts (new) ✅

**Tests to write:**
- Loop iteration tests ✅
- Stop condition tests ✅
- Error handling tests ✅
- Integration tests with all systems ✅

**Validation method:**
- Loop iterates correctly through states ✅
- Stop conditions trigger appropriately ✅
- All systems integrate properly ✅

**Expected output:**
- Working agent main loop ✅

### Task 25: Agent Integration ✅ COMPLETED
**Goal:** Combine agent components into unified system
**Status:** Completed 2026-08-01
**Prerequisites:** Task 24
**Files to modify:**
- src/agent/index.ts (new) ✅
- tests/agentIntegration.test.ts (new) ✅

**Tests to write:**
- Agent initialization tests ✅
- System integration tests ✅
- Error handling tests ✅

**Validation method:**
- Agent system works as a whole ✅
- All components integrate correctly ✅
- Errors are properly handled ✅

**Expected output:**
- Complete agent system ready for CLI use ✅

### Task 26: CLI Interface ✅ COMPLETED
**Goal:** Implement command-line interface for user interaction
**Status:** Completed 2026-08-01
**Prerequisites:** Task 25
**Files to modify:**
- src/cli/index.ts (new) ✅
- bin/coding-agent (new) ✅
- package.json (add bin field) ✅

**Tests to write:**
- Command line argument parsing tests ✅
- User input validation tests ✅
- Output formatting tests ✅
- Error message tests ✅

**Validation method:**
- CLI accepts correct parameters ✅
- Help text is informative ✅
- Errors are user-friendly ✅

**Expected output:**
- Functional command-line interface ✅

### Task 27: Integration Testing - Basic Repair ✅ COMPLETED
**Goal:** Test complete system with basic repair scenarios
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 1-26
**Files to modify:**
- tests/integration/basicRepair.test.ts (new) ✅

**Tests to write:**
- End-to-end repair scenario tests ✅
- Mock LLM integration tests ✅
- Basic governance tests ✅

**Validation method:**
- Complete workflows function correctly ✅
- Mock LLM provides deterministic behavior ✅
- Basic governance rules are enforced ✅

**Expected output:**
- Basic integration test suite ✅

### Task 28: Integration Testing - Governance ✅ COMPLETED
**Goal:** Test governance mechanisms with various scenarios
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 1-26
**Files to modify:**
- tests/integration/governance.test.ts (new) ✅

**Tests to write:**
- Dangerous command interception tests ✅
- Protected file validation tests ✅
- HITL approval flow tests ✅
- Retry limiting tests ✅

**Validation method:**
- Governance rules are correctly enforced ✅
- Dangerous operations are properly intercepted ✅
- Approval flows work as expected ✅

**Expected output:**
- Governance integration test suite ✅

### Task 29: Integration Testing - Feedback Loop ✅ COMPLETED
**Goal:** Test feedback system and self-correction
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 1-26
**Files to modify:**
- tests/integration/feedbackLoop.test.ts (new) ✅

**Tests to write:**
- Feedback collection tests ✅
- Self-correction scenario tests ✅
- Error recovery tests ✅

**Validation method:**
- Feedback is correctly collected and processed ✅
- Self-correction mechanisms work ✅
- Error recovery is effective ✅

**Expected output:**
- Feedback loop integration test suite ✅

### Task 30: Documentation and Examples ✅ COMPLETED
**Goal:** Create usage documentation and example projects
**Status:** Completed 2026-08-01
**Prerequisites:** Tasks 1-26
**Files to modify:**
- docs/usage.md (new) ✅
- examples/simple-bug/ (new directory) ✅
- examples/complex-bug/ (new directory) ✅

**Tests to write:**
- Documentation accuracy tests ✅
- Example project validation ✅

**Validation method:**
- Documentation is clear and accurate ✅
- Examples work as described ✅

**Expected output:**
- Complete user documentation and working examples ✅

## Dependencies and Order
1. **Foundation:** Tasks 1-2
2. **Tools:** Tasks 3-7
3. **Governance:** Tasks 8-13
4. **Feedback:** Tasks 14-16
5. **Memory:** Tasks 17-19
6. **LLM:** Tasks 20-22
7. **Agent:** Tasks 23-25
8. **Interface:** Task 26
9. **Validation:** Tasks 27-30

## Validation Commands
- npm run build - TypeScript compilation
- npm test - Unit tests
- npm run test:integration - Integration tests

## Success Criteria
- All tests pass
- Governance mechanisms work as specified
- System handles the standardized input format
- Mock demonstrations show deterministic behavior