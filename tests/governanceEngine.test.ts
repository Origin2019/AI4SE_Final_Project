import {
  createGovernanceEngine,
  GovernanceEngine,
  GovernanceCheckDetail,
} from '../src/governance/index';
import { HITLRequest } from '../src/types';

describe('GovernanceEngine', () => {
  describe('checkAction - safe operations', () => {
    let engine: GovernanceEngine;

    beforeEach(() => {
      engine = createGovernanceEngine();
    });

    it('should allow a safe command', async () => {
      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Run tests',
      });

      expect(result.allowed).toBe(true);
      expect(result.blocked).toBe(false);
      expect(result.requiresApproval).toBe(false);
    });

    it('should allow a safe file read', async () => {
      const result = await engine.checkAction({
        actionType: 'read',
        filePath: 'src/index.ts',
        description: 'Read source file',
      });

      expect(result.allowed).toBe(true);
      expect(result.blocked).toBe(false);
      expect(result.requiresApproval).toBe(false);
    });

    it('should allow a safe file write', async () => {
      const result = await engine.checkAction({
        actionType: 'write',
        filePath: 'src/newFile.ts',
        description: 'Write new file',
      });

      expect(result.allowed).toBe(true);
      expect(result.blocked).toBe(false);
      expect(result.requiresApproval).toBe(false);
    });

    it('should include all check details in result', async () => {
      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Run tests',
      });

      const checkNames = result.checks.map((c: GovernanceCheckDetail) => c.checkName);
      expect(checkNames).toContain('retryLimit');
      expect(checkNames).toContain('dangerousCommand');
      expect(checkNames).toContain('protectedFile');
      expect(checkNames.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('checkAction - dangerous command', () => {
    it('should block rm -rf command when user denies', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'rm -rf /',
        description: 'Remove all files',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.requiresApproval).toBe(true);
    });

    it('should block sudo command when user denies', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'sudo npm install',
        description: 'Install with sudo',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
    });

    it('should include danger check details when blocked', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'rm -rf /tmp',
        description: 'Remove temp files',
      });

      const dangerCheck = result.checks.find(
        (c: GovernanceCheckDetail) => c.checkName === 'dangerousCommand'
      );
      expect(dangerCheck).toBeDefined();
      expect(dangerCheck!.passed).toBe(false);
      expect(dangerCheck!.reason).toBeDefined();
    });

    it('should not trigger dangerous command check for non-command actions', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'read',
        filePath: 'src/file.ts',
        description: 'Read file',
      });

      const dangerCheck = result.checks.find(
        (c: GovernanceCheckDetail) => c.checkName === 'dangerousCommand'
      );
      expect(dangerCheck).toBeDefined();
      expect(dangerCheck!.passed).toBe(true);
    });
  });

  describe('checkAction - protected file', () => {
    it('should block writing to package.json when user denies', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'write',
        filePath: 'package.json',
        description: 'Update package.json',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.requiresApproval).toBe(true);
    });

    it('should block writing to .gitignore when user denies', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'write',
        filePath: '.gitignore',
        description: 'Update gitignore',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
    });

    it('should include file protection check details when blocked', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'write',
        filePath: 'package.json',
        description: 'Update package.json',
      });

      const fileCheck = result.checks.find(
        (c: GovernanceCheckDetail) => c.checkName === 'protectedFile'
      );
      expect(fileCheck).toBeDefined();
      expect(fileCheck!.passed).toBe(false);
      expect(fileCheck!.reason).toBeDefined();
    });

    it('should not trigger protected file check for read actions', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'read',
        filePath: 'package.json',
        description: 'Read package.json',
      });

      const fileCheck = result.checks.find(
        (c: GovernanceCheckDetail) => c.checkName === 'protectedFile'
      );
      expect(fileCheck).toBeDefined();
      expect(fileCheck!.passed).toBe(true);
    });
  });

  describe('checkAction - retry limit', () => {
    it('should allow when retry limit is not exceeded', async () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 3 },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      expect(result.allowed).toBe(true);
    });

    it('should block when retry limit is exceeded', async () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 2 },
      });

      const limiter = engine.getRetryLimiter();
      limiter.recordAttempt('first attempt');
      limiter.recordAttempt('second attempt');

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
    });

    it('should include retry check details when blocked', async () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 1 },
      });

      engine.getRetryLimiter().recordAttempt('attempt');

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      const retryCheck = result.checks.find(
        (c: GovernanceCheckDetail) => c.checkName === 'retryLimit'
      );
      expect(retryCheck).toBeDefined();
      expect(retryCheck!.passed).toBe(false);
      expect(retryCheck!.reason).toContain('1');
    });
  });

  describe('checkAction - HITL approval', () => {
    it('should not trigger HITL for safe operations', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Safe command',
      });

      expect(result.requiresApproval).toBe(false);
      expect(result.approvalResult).toBeUndefined();
    });

    it('should trigger HITL for dangerous commands', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'y',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'rm -rf /tmp',
        description: 'Remove temp files',
      });

      expect(result.requiresApproval).toBe(true);
      expect(result.approvalResult).toBeDefined();
    });

    it('should return approved when user approves', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'y',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'sudo npm install',
        description: 'Install with sudo',
      });

      expect(result.allowed).toBe(true);
      expect(result.blocked).toBe(false);
      expect(result.approvalResult!.approved).toBe(true);
    });

    it('should return blocked when user denies', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'sudo npm install',
        description: 'Install with sudo',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.approvalResult!.approved).toBe(false);
    });

    it('should trigger HITL for protected file writes', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'y',
        },
      });

      const result = await engine.checkAction({
        actionType: 'write',
        filePath: 'package.json',
        description: 'Update package.json',
      });

      expect(result.requiresApproval).toBe(true);
      expect(result.approvalResult).toBeDefined();
    });
  });

  describe('checkAction - multi-check integration', () => {
    it('should apply all checks in order', async () => {
      const engine = createGovernanceEngine({
        hitlOptions: {
          promptFn: async () => 'n',
        },
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'sudo rm -rf /',
        description: 'Dangerous command',
      });

      expect(result.blocked).toBe(true);
      const checkNames = result.checks.map((c: GovernanceCheckDetail) => c.checkName);
      expect(checkNames[0]).toBe('retryLimit');
      expect(checkNames[1]).toBe('dangerousCommand');
      expect(checkNames[2]).toBe('protectedFile');
    });

    it('should stop at first blocking check when retry limit exceeded', async () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 1 },
      });

      engine.getRetryLimiter().recordAttempt('attempt');

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'rm -rf /',
        description: 'Dangerous command',
      });

      expect(result.blocked).toBe(true);
      expect(result.checks.length).toBe(1);
      expect(result.checks[0].checkName).toBe('retryLimit');
      expect(result.checks[0].passed).toBe(false);
    });

    it('should check retry limit before other checks', async () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 1 },
      });

      engine.getRetryLimiter().recordAttempt('attempt');

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Safe command',
      });

      expect(result.blocked).toBe(true);
      expect(result.checks[0].checkName).toBe('retryLimit');
      expect(result.checks[0].passed).toBe(false);
    });
  });

  describe('checkAction - configuration', () => {
    it('should pass userConfigPath to danger command checker', async () => {
      const engine = createGovernanceEngine({
        userConfigPath: '/nonexistent/path.json',
      });

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      expect(result.allowed).toBe(true);
    });

    it('should pass timeout options to timeout controller', () => {
      const engine = createGovernanceEngine({
        timeoutOptions: { timeoutMs: 5000 },
      });

      const controller = engine.getTimeoutController();
      expect(controller.getTimeoutMs()).toBe(5000);
    });

    it('should pass retry options to retry limiter', () => {
      const engine = createGovernanceEngine({
        retryOptions: { maxAttempts: 10 },
      });

      const limiter = engine.getRetryLimiter();
      expect(limiter.getMaxAttempts()).toBe(10);
    });

    it('should use default configurations when not provided', () => {
      const engine = createGovernanceEngine();

      const limiter = engine.getRetryLimiter();
      const controller = engine.getTimeoutController();

      expect(limiter.getMaxAttempts()).toBe(5);
      expect(controller.getTimeoutMs()).toBe(30000);
    });
  });

  describe('checkAction - error handling', () => {
    it('should handle empty action type', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: '',
        description: 'Empty action',
      });

      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.error).toBeDefined();
    });

    it('should handle missing command for command actions', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'command',
        description: 'No command',
      });

      expect(result.allowed).toBe(true);
    });

    it('should handle missing filePath for write actions', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'write',
        description: 'No file path',
      });

      expect(result.allowed).toBe(true);
    });
  });

  describe('sub-component access', () => {
    it('should provide access to retry limiter', () => {
      const engine = createGovernanceEngine();
      const limiter = engine.getRetryLimiter();

      expect(limiter.canRetry()).toBe(true);
      expect(limiter.getAttemptCount()).toBe(0);
    });

    it('should provide access to timeout controller', () => {
      const engine = createGovernanceEngine();
      const controller = engine.getTimeoutController();

      expect(controller.getTimeoutMs()).toBeGreaterThan(0);
    });

    it('should provide access to HITL module', () => {
      const engine = createGovernanceEngine();
      const hitl = engine.getHITLModule();

      expect(hitl.getPendingRequests()).toEqual([]);
    });

    it('should share the same retry limiter instance', () => {
      const engine = createGovernanceEngine();
      const limiter = engine.getRetryLimiter();

      limiter.recordAttempt('test');

      expect(engine.getRetryLimiter().getAttemptCount()).toBe(1);
    });
  });

  describe('checkAction - all check types', () => {
    it('should include all check types in result', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      const checkNames = result.checks.map((c: GovernanceCheckDetail) => c.checkName);
      expect(checkNames).toEqual(['retryLimit', 'dangerousCommand', 'protectedFile']);
    });

    it('should mark all checks as passed for safe operations', async () => {
      const engine = createGovernanceEngine();

      const result = await engine.checkAction({
        actionType: 'command',
        command: 'npm test',
        description: 'Test',
      });

      const allPassed = result.checks.every((c: GovernanceCheckDetail) => c.passed);
      expect(allPassed).toBe(true);
    });
  });
});