import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';

interface MemorySystemOptions {
  storageDir?: string;
}

interface MemorySystem {
  getRepairHistory(): unknown;
  getConfigManager(): unknown;
  getHITLHistory(): unknown;
}

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'memory-sys-test-'));
}

function cleanupDir(dir: string): void {
  try { fs.readdirSync(dir).forEach(f => { try { fs.unlinkSync(path.join(dir, f)); } catch {} }); } catch {}
  try { fs.rmdirSync(dir); } catch {}
}

describe('Task 19: Memory System Integration', () => {
  let createMemorySystem: (options?: MemorySystemOptions) => MemorySystem;

  // 动态加载 —— 模块尚未创建时会在 Red 阶段失败
  beforeAll(() => {
    try {
      const mod = require('../src/memory/index');
      createMemorySystem = mod.createMemorySystem;
    } catch {
      createMemorySystem = undefined as unknown as typeof createMemorySystem;
    }
  });

  // ============================================================
  // MemorySystem 创建和初始化
  // ============================================================
  describe('MemorySystem 创建和初始化', () => {
    it('应该能创建 MemorySystem 实例', () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        expect(ms).toBeDefined();
      } finally {
        cleanupDir(dir);
      }
    });

    it('getRepairHistory 应返回 RepairHistory 实例', () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        const rh = ms.getRepairHistory();
        expect(rh).toBeDefined();
        expect(typeof (rh as Record<string, unknown>).addEntry).toBe('function');
        expect(typeof (rh as Record<string, unknown>).getEntries).toBe('function');
      } finally {
        cleanupDir(dir);
      }
    });

    it('getConfigManager 应返回 ConfigManager 实例', () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        const cm = ms.getConfigManager();
        expect(cm).toBeDefined();
        expect(typeof (cm as Record<string, unknown>).load).toBe('function');
        expect(typeof (cm as Record<string, unknown>).save).toBe('function');
      } finally {
        cleanupDir(dir);
      }
    });

    it('getHITLHistory 应返回 HITLHistory 实例', () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        const hh = ms.getHITLHistory();
        expect(hh).toBeDefined();
        expect(typeof (hh as Record<string, unknown>).addEntry).toBe('function');
        expect(typeof (hh as Record<string, unknown>).getEntries).toBe('function');
      } finally {
        cleanupDir(dir);
      }
    });

    it('不传 options 时应使用默认存储目录', () => {
      const ms = createMemorySystem();
      expect(ms).toBeDefined();
      expect(ms.getRepairHistory()).toBeDefined();
      expect(ms.getConfigManager()).toBeDefined();
      expect(ms.getHITLHistory()).toBeDefined();
    });

    it('每次调用 createMemorySystem 应创建独立实例', () => {
      const dir1 = makeTempDir();
      const dir2 = makeTempDir();
      try {
        const ms1 = createMemorySystem({ storageDir: dir1 });
        const ms2 = createMemorySystem({ storageDir: dir2 });
        expect(ms1).not.toBe(ms2);
        expect(ms1.getRepairHistory()).not.toBe(ms2.getRepairHistory());
        expect(ms1.getConfigManager()).not.toBe(ms2.getConfigManager());
        expect(ms1.getHITLHistory()).not.toBe(ms2.getHITLHistory());
      } finally {
        cleanupDir(dir1);
        cleanupDir(dir2);
      }
    });
  });

  // ============================================================
  // 子系统间数据隔离测试
  // ============================================================
  describe('子系统间数据隔离', () => {
    let dir: string;
    let ms: MemorySystem;

    beforeEach(() => {
      dir = makeTempDir();
      ms = createMemorySystem({ storageDir: dir });
    });

    afterEach(() => {
      cleanupDir(dir);
    });

    it('RepairHistory 和 HITLHistory 应使用独立存储文件', async () => {
      const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
      const hh = ms.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

      await rh.addEntry({
        taskId: 'task-1',
        description: 'repair',
        status: 'completed',
        actions: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        completedAt: new Date('2026-01-01T01:00:00Z'),
      });

      await hh.addEntry({
        actionId: 'action-1',
        actionType: 'command',
        description: 'cmd',
        details: {},
        approved: true,
        timestamp: new Date('2026-01-01T00:00:00Z'),
      });

      expect(await rh.getCount()).toBe(1);
      expect(await hh.getCount()).toBe(1);

      const files = fs.readdirSync(dir);
      expect(files).toContain('repair-history.json');
      expect(files).toContain('hitl-history.json');
    });

    it('ConfigManager 应独立于 History 存储', async () => {
      const cm = ms.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
      const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

      await cm.set('timeoutMs', 5000);
      await rh.addEntry({
        taskId: 'task-1',
        description: 'desc',
        status: 'completed',
        actions: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        completedAt: new Date('2026-01-01T01:00:00Z'),
      });

      expect(await cm.get('timeoutMs')).toBe(5000);
      expect(await rh.getCount()).toBe(1);
    });

    it('清空一个子系统不应影响另一个', async () => {
      const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
      const hh = ms.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

      await rh.addEntry({
        taskId: 'task-1',
        description: 'desc',
        status: 'completed',
        actions: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        completedAt: new Date('2026-01-01T01:00:00Z'),
      });
      await hh.addEntry({
        actionId: 'action-1',
        actionType: 'command',
        description: 'cmd',
        details: {},
        approved: true,
        timestamp: new Date('2026-01-01T00:00:00Z'),
      });

      await rh.clear();
      expect(await rh.getCount()).toBe(0);
      expect(await hh.getCount()).toBe(1);
    });
  });

  // ============================================================
  // 数据一致性测试
  // ============================================================
  describe('数据一致性', () => {
    it('共享存储目录下三个子系统应能正常读写', async () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const cm = ms.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const hh = ms.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

        await cm.set('timeoutMs', 10000);
        await cm.set('maxRetries', 5);

        await rh.addEntry({
          taskId: 'task-1',
          description: '修复1',
          status: 'completed',
          actions: [],
          createdAt: new Date('2026-01-01T00:00:00Z'),
          completedAt: new Date('2026-01-01T01:00:00Z'),
        });
        await rh.addEntry({
          taskId: 'task-2',
          description: '修复2',
          status: 'failed',
          actions: [],
          createdAt: new Date('2026-01-02T00:00:00Z'),
          completedAt: new Date('2026-01-02T01:00:00Z'),
          error: '构建失败',
        });

        await hh.addEntry({
          actionId: 'action-1',
          actionType: 'command',
          description: 'npm install',
          details: {},
          approved: true,
          timestamp: new Date('2026-01-01T00:00:00Z'),
        });
        await hh.addEntry({
          actionId: 'action-2',
          actionType: 'write',
          description: 'write file',
          details: {},
          approved: false,
          reason: '用户拒绝',
          timestamp: new Date('2026-01-01T00:00:00Z'),
        });

        expect(await cm.get('timeoutMs')).toBe(10000);
        expect(await cm.get('maxRetries')).toBe(5);
        expect(await rh.getCount()).toBe(2);
        expect(await hh.getCount()).toBe(2);
        expect(await rh.getEntriesByStatus('completed')).toHaveLength(1);
        expect(await rh.getEntriesByStatus('failed')).toHaveLength(1);
        expect(await hh.getEntriesByApproval(true)).toHaveLength(1);
        expect(await hh.getEntriesByApproval(false)).toHaveLength(1);
      } finally {
        cleanupDir(dir);
      }
    });

    it('新实例应能加载前一实例持久化的所有数据', async () => {
      const dir = makeTempDir();
      try {
        const ms1 = createMemorySystem({ storageDir: dir });
        const cm1 = ms1.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const rh1 = ms1.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const hh1 = ms1.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

        await cm1.set('timeoutMs', 15000);
        await rh1.addEntry({
          taskId: 'task-persist',
          description: '持久化测试',
          status: 'completed',
          actions: [],
          createdAt: new Date('2026-01-01T00:00:00Z'),
          completedAt: new Date('2026-01-01T01:00:00Z'),
        });
        await hh1.addEntry({
          actionId: 'action-persist',
          actionType: 'command',
          description: 'persist',
          details: {},
          approved: true,
          timestamp: new Date('2026-01-01T00:00:00Z'),
        });

        const ms2 = createMemorySystem({ storageDir: dir });
        const cm2 = ms2.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const rh2 = ms2.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const hh2 = ms2.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

        expect(await cm2.get('timeoutMs')).toBe(15000);
        expect(await rh2.getCount()).toBe(1);
        expect(await rh2.getEntry('task-persist')).not.toBeNull();
        expect(await hh2.getCount()).toBe(1);
        expect(await hh2.getEntry('action-persist')).not.toBeNull();
      } finally {
        cleanupDir(dir);
      }
    });
  });

  // ============================================================
  // 同一实例多次获取子系统一致性
  // ============================================================
  describe('同一实例子系统一致性', () => {
    let dir: string;
    let ms: MemorySystem;

    beforeEach(() => {
      dir = makeTempDir();
      ms = createMemorySystem({ storageDir: dir });
    });

    afterEach(() => {
      cleanupDir(dir);
    });

    it('多次调用 getRepairHistory 应返回同一实例', () => {
      const rh1 = ms.getRepairHistory();
      const rh2 = ms.getRepairHistory();
      expect(rh1).toBe(rh2);
    });

    it('多次调用 getConfigManager 应返回同一实例', () => {
      const cm1 = ms.getConfigManager();
      const cm2 = ms.getConfigManager();
      expect(cm1).toBe(cm2);
    });

    it('多次调用 getHITLHistory 应返回同一实例', () => {
      const hh1 = ms.getHITLHistory();
      const hh2 = ms.getHITLHistory();
      expect(hh1).toBe(hh2);
    });
  });

  // ============================================================
  // 错误处理测试
  // ============================================================
  describe('错误处理', () => {
    it('存储目录不存在时应自动创建', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-sys-test-'));
      const nestedDir = path.join(dir, 'subdir', 'nested');
      try {
        const ms = createMemorySystem({ storageDir: nestedDir });
        const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        await rh.addEntry({
          taskId: 'task-1',
          description: 'desc',
          status: 'completed',
          actions: [],
          createdAt: new Date('2026-01-01T00:00:00Z'),
          completedAt: new Date('2026-01-01T01:00:00Z'),
        });
        expect(fs.existsSync(path.join(nestedDir, 'repair-history.json'))).toBe(true);
      } finally {
        try { fs.unlinkSync(path.join(nestedDir, 'repair-history.json')); } catch {}
        try { fs.unlinkSync(path.join(nestedDir, 'config.json')); } catch {}
        try { fs.unlinkSync(path.join(nestedDir, 'hitl-history.json')); } catch {}
        try { fs.rmdirSync(nestedDir); } catch {}
        try { fs.rmdirSync(path.join(dir, 'subdir')); } catch {}
        try { fs.rmdirSync(dir); } catch {}
      }
    });

    it('无效路径下写入不应抛出异常', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const invalidDir = path.join(blocker, 'memory');
        // 不应抛出异常
        const ms = createMemorySystem({ storageDir: invalidDir });
        expect(ms).toBeDefined();
        expect(ms.getRepairHistory()).toBeDefined();
        expect(ms.getConfigManager()).toBeDefined();
        expect(ms.getHITLHistory()).toBeDefined();
      } finally {
        fs.rmSync(baseDir, { recursive: true, force: true });
      }
    });

    it('无效路径下各子系统操作不应崩溃', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const invalidDir = path.join(blocker, 'memory');
        const ms = createMemorySystem({ storageDir: invalidDir });
        const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const cm = ms.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const hh = ms.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

        await rh.addEntry({
          taskId: 'task-1',
          description: 'desc',
          status: 'completed',
          actions: [],
          createdAt: new Date('2026-01-01T00:00:00Z'),
          completedAt: new Date('2026-01-01T01:00:00Z'),
        });
        await cm.set('key', 'value');
        await hh.addEntry({
          actionId: 'action-1',
          actionType: 'command',
          description: 'cmd',
          details: {},
          approved: true,
          timestamp: new Date('2026-01-01T00:00:00Z'),
        });

        expect(await rh.getCount()).toBe(1);
        expect(await cm.get('key')).toBe('value');
        expect(await hh.getCount()).toBe(1);
      } finally {
        fs.rmSync(baseDir, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // 边界条件测试
  // ============================================================
  describe('边界条件', () => {
    it('大量数据操作不应影响系统稳定性', async () => {
      const dir = makeTempDir();
      try {
        const ms = createMemorySystem({ storageDir: dir });
        const rh = ms.getRepairHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const cm = ms.getConfigManager() as Record<string, (...args: unknown[]) => Promise<unknown>>;
        const hh = ms.getHITLHistory() as Record<string, (...args: unknown[]) => Promise<unknown>>;

        for (let i = 0; i < 50; i++) {
          await rh.addEntry({
            taskId: `task-${i}`,
            description: `修复${i}`,
            status: i % 2 === 0 ? 'completed' : 'failed',
            actions: [],
            createdAt: new Date('2026-01-01T00:00:00Z'),
            completedAt: new Date('2026-01-01T01:00:00Z'),
          });
          await cm.set(`key-${i}`, i);
          await hh.addEntry({
            actionId: `action-${i}`,
            actionType: 'command',
            description: `cmd-${i}`,
            details: {},
            approved: true,
            timestamp: new Date('2026-01-01T00:00:00Z'),
          });
        }

        expect(await rh.getCount()).toBe(50);
        expect(await cm.get('key-0')).toBe(0);
        expect(await cm.get('key-49')).toBe(49);
        expect(await hh.getCount()).toBe(50);
      } finally {
        cleanupDir(dir);
      }
    });
  });
});

// 导出类型测试
describe('Task 19: Memory System 类型导出', () => {
  let mod: Record<string, unknown>;

  beforeAll(() => {
    try {
      mod = require('../src/memory/index');
    } catch {
      mod = {};
    }
  });

  it('应导出 createRepairHistory', () => {
    expect(typeof mod.createRepairHistory).toBe('function');
  });

  it('应导出 createConfigManager', () => {
    expect(typeof mod.createConfigManager).toBe('function');
  });

  it('应导出 createHITLHistory', () => {
    expect(typeof mod.createHITLHistory).toBe('function');
  });

  it('应导出 createMemorySystem', () => {
    expect(typeof mod.createMemorySystem).toBe('function');
  });
});