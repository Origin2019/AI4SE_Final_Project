import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import {
  createHITLModule,
  HITLModule,
  HITLRequest,
  HITLResponse,
  HITLModuleOptions,
} from '../src/governance/hitlApproval';
import { createHITLHistory, HITLHistory } from '../src/memory/hitlHistory';

describe('Task 10: Human-in-the-Loop Approval (内存版本)', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-test-'));
  });

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      try {
        const { execSync } = require('child_process');
        if (process.platform === 'win32') {
          execSync('timeout /t 1 /nobreak >nul 2>&1', { windowsHide: true });
        }
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // harmless
      }
    }
  });

  function makeRequest(overrides?: Partial<HITLRequest>): HITLRequest {
    return {
      actionId: 'action-001',
      actionType: 'command',
      description: '执行 npm install 命令',
      command: 'npm install',
      details: { cwd: '/project' },
      ...overrides,
    };
  }

  // ============================================================
  // HITLModule 创建和初始化
  // ============================================================
  describe('HITLModule 创建和初始化', () => {
    it('应该使用默认超时时间 30000ms 创建模块', () => {
      const hitl = createHITLModule();
      expect(hitl).toBeDefined();
      expect(hitl.requestApproval).toBeDefined();
      expect(hitl.getPendingRequests).toBeDefined();
      expect(hitl.cancelRequest).toBeDefined();
    });

    it('应该使用自定义超时时间创建模块', () => {
      const hitl = createHITLModule({ timeoutMs: 5000 });
      expect(hitl).toBeDefined();
    });

    it('应该使用自定义 promptFn 创建模块', () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      expect(hitl).toBeDefined();
    });

    it('每次调用 createHITLModule 应创建独立实例', () => {
      const hitl1 = createHITLModule();
      const hitl2 = createHITLModule();
      expect(hitl1).not.toBe(hitl2);
    });
  });

  // ============================================================
  // 审批提示测试
  // ============================================================
  describe('审批提示和用户输入处理', () => {
    it('用户输入 "y" 应该审批通过', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(true);
      expect(result.timestamp).toBeInstanceOf(Date);
      expect(result.reason).toBeUndefined();
    });

    it('用户输入 "Y" 应该审批通过（大写）', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'Y',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(true);
    });

    it('用户输入 "yes" 应该审批通过', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'yes',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(true);
    });

    it('用户输入 "YES" 应该审批通过（大写）', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'YES',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(true);
    });

    it('用户输入 "n" 应该拒绝', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'n',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('用户拒绝');
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it('用户输入 "N" 应该拒绝（大写）', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'N',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('用户拒绝');
    });

    it('用户输入 "no" 应该拒绝', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'no',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
    });

    it('用户输入 "NO" 应该拒绝（大写）', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'NO',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
    });

    it('用户输入空白应视为拒绝', async () => {
      const hitl = createHITLModule({
        promptFn: async () => '   ',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
    });

    it('用户输入无效内容应视为拒绝', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'maybe',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
    });

    it('promptFn 应接收到 request 参数', async () => {
      let capturedRequest: HITLRequest | undefined;
      const hitl = createHITLModule({
        promptFn: async (req) => {
          capturedRequest = req;
          return 'y';
        },
      });
      const req = makeRequest({
        actionId: 'test-action',
        actionType: 'write',
        description: '写入文件',
        filePath: '/project/src/index.ts',
      });
      await hitl.requestApproval(req);
      expect(capturedRequest).toBeDefined();
      expect(capturedRequest!.actionId).toBe('test-action');
      expect(capturedRequest!.actionType).toBe('write');
      expect(capturedRequest!.description).toBe('写入文件');
      expect(capturedRequest!.filePath).toBe('/project/src/index.ts');
    });
  });

  // ============================================================
  // 超时处理测试
  // ============================================================
  describe('超时处理', () => {
    it('默认超时时间应为 30000ms', () => {
      const hitl = createHITLModule();
      // 通过 getTimeoutMs 获取实际超时时间
      const timeoutMs = hitl.getTimeoutMs();
      expect(timeoutMs).toBe(30000);
    });

    it('自定义超时时间应生效', () => {
      const hitl = createHITLModule({ timeoutMs: 10000 });
      expect(hitl.getTimeoutMs()).toBe(10000);
    });

    it('超时后应自动拒绝', async () => {
      // 使用永不 resolve 的 promise 模拟超时
      let resolved = false;
      const hitl = createHITLModule({
        timeoutMs: 50,
        promptFn: async () => {
          return new Promise(() => {
            // 永不 resolve
          });
        },
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
      expect(result.reason).toContain('超时');
      expect(result.reason).toContain('50');
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it('超时后应清理挂起的请求', async () => {
      const hitl = createHITLModule({
        timeoutMs: 50,
        promptFn: async () => {
          return new Promise(() => {
            // 永不 resolve
          });
        },
      });
      await hitl.requestApproval(makeRequest({ actionId: 'timeout-test' }));
      const pending = hitl.getPendingRequests();
      expect(pending).toHaveLength(0);
    });

    it('环境变量 HITL_TIMEOUT_MS 应可配置超时时间', async () => {
      process.env.HITL_TIMEOUT_MS = '5000';
      const hitl = createHITLModule();
      delete process.env.HITL_TIMEOUT_MS;
      expect(hitl.getTimeoutMs()).toBe(5000);
    });

    it('环境变量值无效时应使用默认超时', async () => {
      process.env.HITL_TIMEOUT_MS = 'not-a-number';
      const hitl = createHITLModule();
      delete process.env.HITL_TIMEOUT_MS;
      expect(hitl.getTimeoutMs()).toBe(30000);
    });

    it('显式传入 timeoutMs 应优先于环境变量', async () => {
      process.env.HITL_TIMEOUT_MS = '5000';
      const hitl = createHITLModule({ timeoutMs: 15000 });
      delete process.env.HITL_TIMEOUT_MS;
      expect(hitl.getTimeoutMs()).toBe(15000);
    });
  });

  // ============================================================
  // 审批状态管理
  // ============================================================
  describe('审批状态管理', () => {
    it('新模块应无挂起请求', () => {
      const hitl = createHITLModule();
      const pending = hitl.getPendingRequests();
      expect(pending).toEqual([]);
    });

    it('应能获取挂起请求列表', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          return new Promise(() => {
            // 永不 resolve，保持 pending 状态
          });
        },
      });
      const req = makeRequest({ actionId: 'pending-1' });
      // 不 await，让请求保持 pending
      const promise = hitl.requestApproval(req);
      // 等待一个微任务确保请求已注册
      await new Promise((r) => setTimeout(r, 10));

      const pending = hitl.getPendingRequests();
      expect(pending).toHaveLength(1);
      expect(pending[0].actionId).toBe('pending-1');
      expect(pending[0].actionType).toBe('command');
      expect(pending[0].description).toBe('执行 npm install 命令');
    });

    it('应能取消挂起请求', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          return new Promise(() => {
            // 永不 resolve
          });
        },
      });
      const promise = hitl.requestApproval(makeRequest({ actionId: 'cancel-1' }));
      await new Promise((r) => setTimeout(r, 10));

      expect(hitl.getPendingRequests()).toHaveLength(1);
      hitl.cancelRequest('cancel-1');
      expect(hitl.getPendingRequests()).toHaveLength(0);
    });

    it('取消不存在的请求不应报错', () => {
      const hitl = createHITLModule();
      expect(() => hitl.cancelRequest('nonexistent')).not.toThrow();
    });

    it('审批通过后请求应从挂起列表移除', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      await hitl.requestApproval(makeRequest({ actionId: 'approve-1' }));
      expect(hitl.getPendingRequests()).toHaveLength(0);
    });

    it('审批拒绝后请求应从挂起列表移除', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'n',
      });
      await hitl.requestApproval(makeRequest({ actionId: 'reject-1' }));
      expect(hitl.getPendingRequests()).toHaveLength(0);
    });

    it('应能同时跟踪多个挂起请求', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          return new Promise(() => {
            // 永不 resolve
          });
        },
      });
      const p1 = hitl.requestApproval(makeRequest({ actionId: 'multi-1' }));
      const p2 = hitl.requestApproval(makeRequest({ actionId: 'multi-2' }));
      const p3 = hitl.requestApproval(makeRequest({ actionId: 'multi-3' }));
      await new Promise((r) => setTimeout(r, 10));

      const pending = hitl.getPendingRequests();
      expect(pending).toHaveLength(3);
      const ids = pending.map((r) => r.actionId);
      expect(ids).toContain('multi-1');
      expect(ids).toContain('multi-2');
      expect(ids).toContain('multi-3');
    });
  });

  // ============================================================
  // 不同 actionType 的审批
  // ============================================================
  describe('不同 actionType 的审批', () => {
    it('command 类型应能审批', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(
        makeRequest({ actionType: 'command', command: 'npm test' })
      );
      expect(result.approved).toBe(true);
    });

    it('write 类型应能审批', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(
        makeRequest({ actionType: 'write', filePath: '/project/src/index.ts' })
      );
      expect(result.approved).toBe(true);
    });

    it('delete 类型应能审批', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(
        makeRequest({ actionType: 'delete', filePath: '/project/temp.txt' })
      );
      expect(result.approved).toBe(true);
    });

    it('other 类型应能审批', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(
        makeRequest({ actionType: 'other', description: '自定义操作' })
      );
      expect(result.approved).toBe(true);
    });
  });

  // ============================================================
  // 异常处理
  // ============================================================
  describe('异常处理', () => {
    it('promptFn 抛出异常时应返回拒绝', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          throw new Error('模拟异常');
        },
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.approved).toBe(false);
      expect(result.reason).toContain('审批异常');
      expect(result.reason).toContain('模拟异常');
    });

    it('promptFn 抛出异常后应清理挂起请求', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          throw new Error('模拟异常');
        },
      });
      await hitl.requestApproval(makeRequest({ actionId: 'error-1' }));
      expect(hitl.getPendingRequests()).toHaveLength(0);
    });
  });

  // ============================================================
  // TypeScript API 接口验证
  // ============================================================
  describe('TypeScript API 接口验证', () => {
    it('HITLModule 接口应包含所有必需方法', () => {
      const hitl = createHITLModule();
      expect(typeof hitl.requestApproval).toBe('function');
      expect(typeof hitl.getPendingRequests).toBe('function');
      expect(typeof hitl.cancelRequest).toBe('function');
      expect(typeof hitl.getTimeoutMs).toBe('function');
    });

    it('HITLResponse 应包含 approved 和 timestamp', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result).toHaveProperty('approved');
      expect(result).toHaveProperty('timestamp');
      expect(typeof result.approved).toBe('boolean');
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it('拒绝的 HITLResponse 应包含 reason', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'n',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.reason).toBeDefined();
      expect(typeof result.reason).toBe('string');
    });

    it('通过的 HITLResponse 的 reason 应为 undefined', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(makeRequest());
      expect(result.reason).toBeUndefined();
    });
  });

  // ============================================================
  // HITL 持久化存储测试 (Task 18.3)
  // ============================================================
  describe('HITL 持久化存储', () => {
    let tempDir: string;
    let historyPath: string;
    let hitlHistory: HITLHistory;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-persist-test-'));
      historyPath = path.join(tempDir, 'hitl-history.json');
      hitlHistory = createHITLHistory({ storagePath: historyPath });
    });

    afterEach(() => {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // harmless
      }
    });

    it('应该能创建带 hitlHistory 的 HITL 模块', () => {
      const hitl = createHITLModule({ hitlHistory });
      expect(hitl).toBeDefined();
      expect(hitl.requestApproval).toBeDefined();
    });

    it('审批通过后应持久化到历史记录', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      const req = makeRequest({
        actionId: 'persist-approve',
        actionType: 'command',
        description: '测试持久化通过',
        command: 'npm test',
      });
      const result = await hitl.requestApproval(req);
      expect(result.approved).toBe(true);

      const entries = await hitlHistory.getEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0].actionId).toBe('persist-approve');
      expect(entries[0].actionType).toBe('command');
      expect(entries[0].description).toBe('测试持久化通过');
      expect(entries[0].command).toBe('npm test');
      expect(entries[0].approved).toBe(true);
      expect(entries[0].reason).toBeUndefined();
      expect(entries[0].timestamp).toBeInstanceOf(Date);
    });

    it('审批拒绝后应持久化到历史记录', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'n',
        hitlHistory,
      });
      const req = makeRequest({
        actionId: 'persist-reject',
        actionType: 'write',
        description: '测试持久化拒绝',
        filePath: '/project/important.ts',
      });
      const result = await hitl.requestApproval(req);
      expect(result.approved).toBe(false);

      const entries = await hitlHistory.getEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0].actionId).toBe('persist-reject');
      expect(entries[0].approved).toBe(false);
      expect(entries[0].reason).toBe('用户拒绝');
      expect(entries[0].filePath).toBe('/project/important.ts');
    });

    it('审批超时后应持久化拒绝记录', async () => {
      const hitl = createHITLModule({
        timeoutMs: 50,
        promptFn: async () => new Promise(() => {}),
        hitlHistory,
      });
      const req = makeRequest({
        actionId: 'persist-timeout',
        actionType: 'command',
        description: '超时测试',
      });
      const result = await hitl.requestApproval(req);
      expect(result.approved).toBe(false);

      const entries = await hitlHistory.getEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0].actionId).toBe('persist-timeout');
      expect(entries[0].approved).toBe(false);
      expect(entries[0].reason).toContain('超时');
    });

    it('promptFn 异常时应持久化记录', async () => {
      const hitl = createHITLModule({
        promptFn: async () => {
          throw new Error('数据库连接失败');
        },
        hitlHistory,
      });
      const req = makeRequest({
        actionId: 'persist-error',
        actionType: 'other',
        description: '异常测试',
      });
      const result = await hitl.requestApproval(req);
      expect(result.approved).toBe(false);

      const entries = await hitlHistory.getEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0].actionId).toBe('persist-error');
      expect(entries[0].approved).toBe(false);
      expect(entries[0].reason).toContain('数据库连接失败');
    });

    it('多条审批记录应全部持久化', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      await hitl.requestApproval(makeRequest({ actionId: 'a-1', description: '第一次' }));
      await hitl.requestApproval(makeRequest({ actionId: 'a-2', description: '第二次' }));
      await hitl.requestApproval(makeRequest({ actionId: 'a-3', description: '第三次' }));

      expect(await hitlHistory.getCount()).toBe(3);
      const entries = await hitlHistory.getEntries();
      expect(entries.map(e => e.actionId)).toEqual(['a-1', 'a-2', 'a-3']);
    });

    it('不传 hitlHistory 时不应报错', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const result = await hitl.requestApproval(makeRequest({ actionId: 'no-persist' }));
      expect(result.approved).toBe(true);
    });

    it('持久化后 detail 字段应正确保存', async () => {
      const hitl = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      const req = makeRequest({
        actionId: 'detail-test',
        details: { env: 'production', user: 'admin', level: 3 },
      });
      await hitl.requestApproval(req);

      const entries = await hitlHistory.getEntries();
      expect(entries[0].details).toEqual({ env: 'production', user: 'admin', level: 3 });
    });
  });

  // ============================================================
  // 数据迁移测试 (内存数据到持久化)
  // ============================================================
  describe('数据迁移 (内存到持久化)', () => {
    let tempDir: string;
    let historyPath: string;
    let hitlHistory: HITLHistory;

    beforeEach(() => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-migration-test-'));
      historyPath = path.join(tempDir, 'hitl-history.json');
      hitlHistory = createHITLHistory({ storagePath: historyPath });
    });

    afterEach(() => {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // harmless
      }
    });

    it('纯内存模块的结果可通过新持久化模块加载', async () => {
      const memoryHitl = createHITLModule({
        promptFn: async () => 'y',
      });
      const req = makeRequest({
        actionId: 'migrate-1',
        actionType: 'command',
        description: '原内存记录',
      });
      const result = await memoryHitl.requestApproval(req);
      expect(result.approved).toBe(true);

      const persistHitl = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      await persistHitl.requestApproval(makeRequest({
        actionId: 'migrate-2',
        actionType: 'write',
        description: '新持久化记录',
      }));

      expect(await hitlHistory.getCount()).toBe(1);
      const entries = await hitlHistory.getEntries();
      expect(entries[0].actionId).toBe('migrate-2');
      expect(entries[0].description).toBe('新持久化记录');
    });

    it('迁移后新实例可以加载持久化数据', async () => {
      const hitl1 = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      await hitl1.requestApproval(makeRequest({
        actionId: 'migrate-a',
        description: '第一次',
      }));

      const hitl2 = createHITLModule({
        promptFn: async () => 'y',
        hitlHistory,
      });
      await hitl2.requestApproval(makeRequest({
        actionId: 'migrate-b',
        description: '第二次',
      }));

      expect(await hitlHistory.getCount()).toBe(2);
      const entries = await hitlHistory.getEntries();
      expect(entries[0].actionId).toBe('migrate-a');
      expect(entries[1].actionId).toBe('migrate-b');
    });
  });
});