import {
  RepairTask,
  RepairAction,
  GovernanceRule,
  HITLRequest,
  HITLResponse,
  HITLModule,
  RepairStatus,
  ActionType,
  GovernanceRuleType,
  GovernanceAction,
  CreateRepairTask,
  CreateRepairAction,
  CreateGovernanceRule,
} from '../src/types';

describe('Task 2: Core Data Models', () => {
  describe('RepairStatus 类型', () => {
    it('应该接受有效状态值', () => {
      const statuses: RepairStatus[] = ['pending', 'running', 'completed', 'failed'];
      expect(statuses.length).toBe(4);
    });
  });

  describe('ActionType 类型', () => {
    it('应该接受有效动作类型', () => {
      const types: ActionType[] = ['read', 'write', 'command', 'test'];
      expect(types.length).toBe(4);
    });
  });

  describe('GovernanceRuleType 类型', () => {
    it('应该接受有效规则类型', () => {
      const types: GovernanceRuleType[] = ['command_blacklist', 'file_protection', 'retry_limit'];
      expect(types.length).toBe(3);
    });
  });

  describe('GovernanceAction 类型', () => {
    it('应该接受有效治理动作', () => {
      const actions: GovernanceAction[] = ['block', 'require_approval', 'allow'];
      expect(actions.length).toBe(3);
    });
  });

  describe('RepairTask 接口', () => {
    it('应该创建有效的 RepairTask 对象', () => {
      const now = new Date();
      const task: RepairTask = {
        id: 'task-001',
        description: '修复空指针异常',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      expect(task.id).toBe('task-001');
      expect(task.description).toBe('修复空指针异常');
      expect(task.status).toBe('pending');
      expect(task.createdAt).toBeInstanceOf(Date);
      expect(task.updatedAt).toBeInstanceOf(Date);
    });

    it('应该支持所有状态值', () => {
      const now = new Date();
      const statuses: RepairStatus[] = ['pending', 'running', 'completed', 'failed'];

      statuses.forEach((status) => {
        const task: RepairTask = {
          id: `task-${status}`,
          description: '测试任务',
          status,
          createdAt: now,
          updatedAt: now,
        };
        expect(task.status).toBe(status);
      });
    });

    it('应该具有所有必需字段', () => {
      const now = new Date();
      const task: RepairTask = {
        id: 'task-001',
        description: '测试',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      expect(Object.keys(task)).toHaveLength(5);
      expect(task).toHaveProperty('id');
      expect(task).toHaveProperty('description');
      expect(task).toHaveProperty('status');
      expect(task).toHaveProperty('createdAt');
      expect(task).toHaveProperty('updatedAt');
    });

    it('should use CreateRepairTask for construction', () => {
      const input: CreateRepairTask = {
        description: '修复bug',
      };

      const task: RepairTask = {
        id: expect.any(String) as string,
        description: input.description,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(task.description).toBe(input.description);
      expect(task.status).toBe('pending');
    });
  });

  describe('RepairAction 接口', () => {
    it('应该创建有效的 RepairAction 对象', () => {
      const now = new Date();
      const action: RepairAction = {
        id: 'action-001',
        taskId: 'task-001',
        type: 'read',
        payload: { filePath: 'src/index.ts' },
        result: { content: 'hello' },
        timestamp: now,
      };

      expect(action.id).toBe('action-001');
      expect(action.taskId).toBe('task-001');
      expect(action.type).toBe('read');
      expect(action.payload).toEqual({ filePath: 'src/index.ts' });
      expect(action.result).toEqual({ content: 'hello' });
      expect(action.timestamp).toBeInstanceOf(Date);
    });

    it('应该支持所有动作类型', () => {
      const now = new Date();
      const types: ActionType[] = ['read', 'write', 'command', 'test'];

      types.forEach((type) => {
        const action: RepairAction = {
          id: `action-${type}`,
          taskId: 'task-001',
          type,
          payload: {},
          result: {},
          timestamp: now,
        };
        expect(action.type).toBe(type);
      });
    });

    it('应该具有所有必需字段', () => {
      const now = new Date();
      const action: RepairAction = {
        id: 'action-001',
        taskId: 'task-001',
        type: 'read',
        payload: {},
        result: {},
        timestamp: now,
      };

      expect(Object.keys(action)).toHaveLength(6);
      expect(action).toHaveProperty('id');
      expect(action).toHaveProperty('taskId');
      expect(action).toHaveProperty('type');
      expect(action).toHaveProperty('payload');
      expect(action).toHaveProperty('result');
      expect(action).toHaveProperty('timestamp');
    });

    it('应该使用 CreateRepairAction 创建新动作', () => {
      const input: CreateRepairAction = {
        taskId: 'task-001',
        type: 'write',
        payload: { filePath: 'src/test.ts', content: 'code' },
      };

      const action: RepairAction = {
        id: expect.any(String) as string,
        taskId: input.taskId,
        type: input.type,
        payload: input.payload,
        result: {},
        timestamp: new Date(),
      };

      expect(action.taskId).toBe(input.taskId);
      expect(action.type).toBe(input.type);
      expect(action.payload).toEqual(input.payload);
    });
  });

  describe('GovernanceRule 接口', () => {
    it('应该创建有效的 GovernanceRule 对象', () => {
      const rule: GovernanceRule = {
        id: 'rule-001',
        type: 'command_blacklist',
        pattern: 'rm -rf',
        action: 'block',
      };

      expect(rule.id).toBe('rule-001');
      expect(rule.type).toBe('command_blacklist');
      expect(rule.pattern).toBe('rm -rf');
      expect(rule.action).toBe('block');
    });

    it('应该支持所有规则类型和动作组合', () => {
      const ruleTypes: GovernanceRuleType[] = ['command_blacklist', 'file_protection', 'retry_limit'];
      const actions: GovernanceAction[] = ['block', 'require_approval', 'allow'];

      ruleTypes.forEach((type) => {
        actions.forEach((action) => {
          const rule: GovernanceRule = {
            id: `rule-${type}-${action}`,
            type,
            pattern: 'test',
            action,
          };
          expect(rule.type).toBe(type);
          expect(rule.action).toBe(action);
        });
      });
    });

    it('应该具有所有必需字段', () => {
      const rule: GovernanceRule = {
        id: 'rule-001',
        type: 'file_protection',
        pattern: 'package.json',
        action: 'require_approval',
      };

      expect(Object.keys(rule)).toHaveLength(4);
      expect(rule).toHaveProperty('id');
      expect(rule).toHaveProperty('type');
      expect(rule).toHaveProperty('pattern');
      expect(rule).toHaveProperty('action');
    });
  });

  describe('HITLRequest 接口', () => {
    it('应该创建有效的 HITLRequest 对象', () => {
      const req: HITLRequest = {
        actionId: 'action-001',
        actionType: 'command',
        description: '执行 npm install 命令',
        command: 'npm install',
        details: { cwd: '/project' },
      };

      expect(req.actionId).toBe('action-001');
      expect(req.actionType).toBe('command');
      expect(req.description).toBe('执行 npm install 命令');
      expect(req.command).toBe('npm install');
      expect(req.details).toEqual({ cwd: '/project' });
    });

    it('应该支持可选字段省略', () => {
      const req: HITLRequest = {
        actionId: 'action-002',
        actionType: 'write',
        description: '写入文件',
        filePath: 'src/test.ts',
        details: {},
      };

      expect(req.command).toBeUndefined();
      expect(req.filePath).toBe('src/test.ts');
    });

    it('应该支持所有 actionType 值', () => {
      const types = ['command', 'write', 'delete', 'other'] as const;
      types.forEach((actionType) => {
        const req: HITLRequest = {
          actionId: `action-${actionType}`,
          actionType,
          description: `测试 ${actionType}`,
          details: {},
        };
        expect(req.actionType).toBe(actionType);
      });
    });
  });

  describe('HITLResponse 接口', () => {
    it('应该创建有效的 HITLResponse 对象（批准）', () => {
      const now = new Date();
      const res: HITLResponse = {
        approved: true,
        timestamp: now,
      };

      expect(res.approved).toBe(true);
      expect(res.timestamp).toBeInstanceOf(Date);
      expect(res.reason).toBeUndefined();
    });

    it('应该创建有效的 HITLResponse 对象（拒绝）', () => {
      const now = new Date();
      const res: HITLResponse = {
        approved: false,
        reason: '用户超时未响应',
        timestamp: now,
      };

      expect(res.approved).toBe(false);
      expect(res.reason).toBe('用户超时未响应');
      expect(res.timestamp).toBeInstanceOf(Date);
    });
  });

  describe('HITLModule 接口', () => {
    it('接口应该定义所需的三个方法', () => {
      const mockModule: HITLModule = {
        requestApproval: async (_req: HITLRequest): Promise<HITLResponse> => {
          return { approved: true, timestamp: new Date() };
        },
        getPendingRequests: (): HITLRequest[] => [],
        cancelRequest: (_actionId: string): void => {},
      };

      expect(typeof mockModule.requestApproval).toBe('function');
      expect(typeof mockModule.getPendingRequests).toBe('function');
      expect(typeof mockModule.cancelRequest).toBe('function');
    });
  });

  describe('类型间关联', () => {
    it('RepairAction 应该通过 taskId 关联到 RepairTask', () => {
      const task: RepairTask = {
        id: 'task-001',
        description: '修复bug',
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const action: RepairAction = {
        id: 'action-001',
        taskId: task.id,
        type: 'write',
        payload: {},
        result: {},
        timestamp: new Date(),
      };

      expect(action.taskId).toBe(task.id);
    });

    it('HITLRequest 应该通过 actionId 关联到 RepairAction', () => {
      const action: RepairAction = {
        id: 'action-001',
        taskId: 'task-001',
        type: 'command',
        payload: { command: 'npm test' },
        result: {},
        timestamp: new Date(),
      };

      const hitlReq: HITLRequest = {
        actionId: action.id,
        actionType: 'command',
        description: '执行测试命令',
        command: 'npm test',
        details: {},
      };

      expect(hitlReq.actionId).toBe(action.id);
    });
  });
});