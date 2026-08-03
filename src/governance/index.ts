import { checkDangerousCommand, DangerCommandCheckerOptions } from './dangerCommandChecker';
import { checkProtectedFile, FileProtectionCheckerOptions } from './fileProtectionChecker';
import { createHITLModule, HITLModuleOptions } from './hitlApproval';
import type { HITLModule } from './hitlApproval';
import { createRetryLimiter, RetryLimiter, RetryLimiterOptions } from './retryLimiter';
import { createTimeoutController, TimeoutController, TimeoutControllerOptions } from './timeoutController';
import * as crypto from 'crypto';

export {
  checkDangerousCommand,
  checkProtectedFile,
  createHITLModule,
  createRetryLimiter,
  createTimeoutController,
};

export type {
  DangerCommandCheckerOptions,
  FileProtectionCheckerOptions,
  HITLModuleOptions,
  HITLModule,
  RetryLimiter,
  RetryLimiterOptions,
  TimeoutController,
  TimeoutControllerOptions,
};

export interface GovernanceCheckRequest {
  actionType: string;
  command?: string;
  filePath?: string;
  description?: string;
}

export interface GovernanceCheckDetail {
  checkName: string;
  passed: boolean;
  reason?: string;
}

export interface GovernanceCheckResult {
  allowed: boolean;
  blocked: boolean;
  requiresApproval: boolean;
  checks: GovernanceCheckDetail[];
  approvalResult?: {
    approved: boolean;
    reason?: string;
  };
  error?: string;
}

export interface GovernanceEngineOptions {
  userConfigPath?: string;
  hitlOptions?: HITLModuleOptions;
  retryOptions?: RetryLimiterOptions;
  timeoutOptions?: TimeoutControllerOptions;
}

export interface GovernanceEngine {
  checkAction(request: GovernanceCheckRequest): Promise<GovernanceCheckResult>;
  getRetryLimiter(): RetryLimiter;
  getTimeoutController(): TimeoutController;
  getHITLModule(): HITLModule;
}

export function createGovernanceEngine(options?: GovernanceEngineOptions): GovernanceEngine {
  const retryLimiter = createRetryLimiter(options?.retryOptions);
  const timeoutController = createTimeoutController(options?.timeoutOptions);
  const hitlModule = createHITLModule(options?.hitlOptions);
  const userConfigPath = options?.userConfigPath;

  async function checkAction(request: GovernanceCheckRequest): Promise<GovernanceCheckResult> {
    if (!request.actionType || request.actionType.trim().length === 0) {
      return {
        allowed: false,
        blocked: true,
        requiresApproval: false,
        checks: [],
        error: 'Empty action type is not allowed',
      };
    }

    const checks: GovernanceCheckDetail[] = [];

    if (!retryLimiter.canRetry()) {
      checks.push({
        checkName: 'retryLimit',
        passed: false,
        reason: `已达到最大重试次数 (${retryLimiter.getAttemptCount()}/${retryLimiter.getMaxAttempts()})`,
      });
      return {
        allowed: false,
        blocked: true,
        requiresApproval: false,
        checks,
      };
    }

    checks.push({
      checkName: 'retryLimit',
      passed: true,
    });

    let requiresApproval = false;
    const approvalReasons: string[] = [];

    if (request.actionType === 'command') {
      const dangerCheck = checkDangerousCommand(request.command ?? '', {
        ...(userConfigPath ? { userConfigPath } : {}),
      });

      if (dangerCheck.isDangerous) {
        checks.push({
          checkName: 'dangerousCommand',
          passed: false,
          reason: dangerCheck.matchedDescription ?? '危险命令',
        });
        requiresApproval = true;
        approvalReasons.push(dangerCheck.matchedDescription ?? '危险命令');
      } else {
        checks.push({
          checkName: 'dangerousCommand',
          passed: true,
        });
      }
    } else {
      checks.push({
        checkName: 'dangerousCommand',
        passed: true,
      });
    }

    if (request.actionType === 'write' || request.actionType === 'delete') {
      const fileCheck = checkProtectedFile(request.filePath ?? '', {
        ...(userConfigPath ? { userConfigPath } : {}),
      });

      if (fileCheck.isProtected) {
        checks.push({
          checkName: 'protectedFile',
          passed: false,
          reason: fileCheck.matchedDescription ?? '受保护文件',
        });
        requiresApproval = true;
        approvalReasons.push(fileCheck.matchedDescription ?? '受保护文件');
      } else {
        checks.push({
          checkName: 'protectedFile',
          passed: true,
        });
      }
    } else {
      checks.push({
        checkName: 'protectedFile',
        passed: true,
      });
    }

    if (requiresApproval) {
      const hitlRequest = {
        actionId: `action-${crypto.randomUUID()}`,
        actionType: (request.actionType === 'command'
          ? 'command'
          : request.actionType === 'write'
            ? 'write'
            : request.actionType === 'delete'
              ? 'delete'
              : 'other') as 'command' | 'write' | 'delete' | 'other',
        description: request.description ?? approvalReasons.join('; '),
        ...(request.command ? { command: request.command } : {}),
        ...(request.filePath ? { filePath: request.filePath } : {}),
        details: {},
      };

      const approvalResponse = await hitlModule.requestApproval(hitlRequest);

      if (approvalResponse.approved) {
        return {
          allowed: true,
          blocked: false,
          requiresApproval: true,
          checks,
          approvalResult: {
            approved: true,
          },
        };
      } else {
        return {
          allowed: false,
          blocked: true,
          requiresApproval: true,
          checks,
          approvalResult: {
            approved: false,
            reason: approvalResponse.reason,
          },
        };
      }
    }

    return {
      allowed: true,
      blocked: false,
      requiresApproval: false,
      checks,
    };
  }

  return {
    checkAction,
    getRetryLimiter(): RetryLimiter {
      return retryLimiter;
    },
    getTimeoutController(): TimeoutController {
      return timeoutController;
    },
    getHITLModule(): HITLModule {
      return hitlModule;
    },
  };
}