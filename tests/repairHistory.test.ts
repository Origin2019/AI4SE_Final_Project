import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import {
  createRepairHistory,
  RepairHistory,
  RepairHistoryEntry,
  RepairHistoryOptions,
} from '../src/memory/repairHistory';

function makeTempPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-history-test-'));
  return path.join(dir, 'repair-history.json');
}

function makeEntry(overrides: Partial<RepairHistoryEntry> = {}): RepairHistoryEntry {
  return {
    taskId: 'task-1',
    description: '修复测试',
    status: 'completed',
    actions: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    completedAt: new Date('2026-01-01T01:00:00Z'),
    ...overrides,
  };
}

describe('Task 17: Repair History', () => {
  // ============================================================
  // RepairHistory 创建和初始化
  // ============================================================
  describe('RepairHistory 创建和初始化', () => {
    it('应该使用默认存储路径创建 RepairHistory', async () => {
      const tempPath = makeTempPath();
      try {
        const history = createRepairHistory({ storagePath: tempPath });
        expect(history).toBeDefined();
        expect(await history.getCount()).toBe(0);
        expect(await history.getEntries()).toEqual([]);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('应该使用自定义存储路径创建', async () => {
      const tempPath = makeTempPath();
      try {
        const history = createRepairHistory({ storagePath: tempPath });
        expect(await history.getCount()).toBe(0);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('不传 options 时应使用默认路径', () => {
      const history = createRepairHistory();
      expect(history).toBeDefined();
    });

    it('每次调用 createRepairHistory 应创建独立实例', async () => {
      const path1 = makeTempPath();
      const path2 = makeTempPath();
      try {
        const history1 = createRepairHistory({ storagePath: path1 });
        const history2 = createRepairHistory({ storagePath: path2 });
        await history1.addEntry(makeEntry({ taskId: 'task-1' }));
        expect(await history1.getCount()).toBe(1);
        expect(await history2.getCount()).toBe(0);
      } finally {
        try { fs.unlinkSync(path1); } catch {}
        try { fs.unlinkSync(path2); } catch {}
        try { fs.rmdirSync(path.dirname(path1)); } catch {}
        try { fs.rmdirSync(path.dirname(path2)); } catch {}
      }
    });
  });

  // ============================================================
  // 历史记录添加测试
  // ============================================================
  describe('历史记录添加', () => {
    let tempPath: string;
    let history: RepairHistory;

    beforeEach(() => {
      tempPath = makeTempPath();
      history = createRepairHistory({ storagePath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('应该能添加一条修复历史记录', async () => {
      const entry = makeEntry();
      await history.addEntry(entry);
      expect(await history.getCount()).toBe(1);
    });

    it('应该能添加多条修复历史记录', async () => {
      await history.addEntry(makeEntry({ taskId: 'task-1' }));
      await history.addEntry(makeEntry({ taskId: 'task-2' }));
      await history.addEntry(makeEntry({ taskId: 'task-3' }));
      expect(await history.getCount()).toBe(3);
    });

    it('添加的记录应包含所有字段', async () => {
      const entry = makeEntry({
        taskId: 'task-full',
        description: '完整字段测试',
        status: 'completed',
        actions: [
          { id: 'a1', taskId: 'task-full', type: 'write', payload: {}, result: {}, timestamp: new Date('2026-01-01T00:30:00Z') },
        ],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        completedAt: new Date('2026-01-01T01:00:00Z'),
        error: '无错误',
      });
      await history.addEntry(entry);
      const entries = await history.getEntries();
      expect(entries).toHaveLength(1);
      const saved = entries[0];
      expect(saved.taskId).toBe('task-full');
      expect(saved.description).toBe('完整字段测试');
      expect(saved.status).toBe('completed');
      expect(saved.actions).toHaveLength(1);
      expect(saved.actions[0].id).toBe('a1');
      expect(saved.createdAt).toBeInstanceOf(Date);
      expect(saved.completedAt).toBeInstanceOf(Date);
      expect(saved.error).toBe('无错误');
    });

    it('应支持 failed 状态记录', async () => {
      const entry = makeEntry({ taskId: 'task-failed', status: 'failed', error: '测试失败' });
      await history.addEntry(entry);
      const entries = await history.getEntries();
      expect(entries[0].status).toBe('failed');
      expect(entries[0].error).toBe('测试失败');
    });

    it('应支持 completed 状态记录', async () => {
      const entry = makeEntry({ taskId: 'task-ok', status: 'completed' });
      await history.addEntry(entry);
      const entries = await history.getEntries();
      expect(entries[0].status).toBe('completed');
    });
  });

  // ============================================================
  // 历史记录检索测试
  // ============================================================
  describe('历史记录检索', () => {
    let tempPath: string;
    let history: RepairHistory;

    beforeEach(async () => {
      tempPath = makeTempPath();
      history = createRepairHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ taskId: 'task-1', description: '修复1', status: 'completed' }));
      await history.addEntry(makeEntry({ taskId: 'task-2', description: '修复2', status: 'failed', error: '构建失败' }));
      await history.addEntry(makeEntry({ taskId: 'task-3', description: '修复3', status: 'completed' }));
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('getEntries 应返回所有记录', async () => {
      const entries = await history.getEntries();
      expect(entries).toHaveLength(3);
    });

    it('getEntries 应返回副本而非引用', async () => {
      const entries1 = await history.getEntries();
      const entries2 = await history.getEntries();
      expect(entries1).toEqual(entries2);
      expect(entries1).not.toBe(entries2);
    });

    it('getEntry 应返回指定 taskId 的记录', async () => {
      const entry = await history.getEntry('task-2');
      expect(entry).not.toBeNull();
      expect(entry!.taskId).toBe('task-2');
      expect(entry!.description).toBe('修复2');
      expect(entry!.status).toBe('failed');
    });

    it('getEntry 对不存在的 taskId 应返回 null', async () => {
      const entry = await history.getEntry('nonexistent');
      expect(entry).toBeNull();
    });

    it('getEntry 对同一 taskId 多条记录应返回最新一条', async () => {
      await history.addEntry(makeEntry({
        taskId: 'task-1',
        description: '修复1-重试',
        status: 'completed',
        createdAt: new Date('2026-01-02T00:00:00Z'),
      }));
      const entry = await history.getEntry('task-1');
      expect(entry!.description).toBe('修复1-重试');
    });

    it('getEntriesByStatus 应过滤 completed 状态', async () => {
      const entries = await history.getEntriesByStatus('completed');
      expect(entries).toHaveLength(2);
      expect(entries.every((e: RepairHistoryEntry) => e.status === 'completed')).toBe(true);
    });

    it('getEntriesByStatus 应过滤 failed 状态', async () => {
      const entries = await history.getEntriesByStatus('failed');
      expect(entries).toHaveLength(1);
      expect(entries[0].status).toBe('failed');
    });

    it('getEntriesByStatus 对无匹配状态应返回空数组', async () => {
      // 先清空
      await history.clear();
      const entries = await history.getEntriesByStatus('completed');
      expect(entries).toEqual([]);
    });

    it('getCount 应返回正确的记录数', async () => {
      expect(await history.getCount()).toBe(3);
      await history.addEntry(makeEntry({ taskId: 'task-4' }));
      expect(await history.getCount()).toBe(4);
    });
  });

  // ============================================================
  // 数据持久化测试
  // ============================================================
  describe('数据持久化', () => {
    let tempPath: string;

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('添加记录后应持久化到文件', async () => {
      tempPath = makeTempPath();
      const history = createRepairHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ taskId: 'task-persist' }));
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].taskId).toBe('task-persist');
    });

    it('新实例应能加载已持久化的数据', async () => {
      tempPath = makeTempPath();
      const history1 = createRepairHistory({ storagePath: tempPath });
      await history1.addEntry(makeEntry({ taskId: 'task-1', description: '第一次修复' }));
      await history1.addEntry(makeEntry({ taskId: 'task-2', description: '第二次修复' }));

      const history2 = createRepairHistory({ storagePath: tempPath });
      expect(await history2.getCount()).toBe(2);
      const entries = await history2.getEntries();
      expect(entries[0].taskId).toBe('task-1');
      expect(entries[1].taskId).toBe('task-2');
    });

    it('持久化后 Date 字段应正确恢复', async () => {
      tempPath = makeTempPath();
      const date1 = new Date('2026-03-15T10:30:00Z');
      const date2 = new Date('2026-03-15T11:00:00Z');
      const history1 = createRepairHistory({ storagePath: tempPath });
      await history1.addEntry(makeEntry({
        taskId: 'task-date',
        createdAt: date1,
        completedAt: date2,
      }));

      const history2 = createRepairHistory({ storagePath: tempPath });
      const entries = await history2.getEntries();
      expect(entries[0].createdAt).toBeInstanceOf(Date);
      expect(entries[0].completedAt).toBeInstanceOf(Date);
      expect(entries[0].createdAt.toISOString()).toBe(date1.toISOString());
      expect(entries[0].completedAt.toISOString()).toBe(date2.toISOString());
    });

    it('clear 后应持久化空数组', async () => {
      tempPath = makeTempPath();
      const history = createRepairHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ taskId: 'task-1' }));
      await history.clear();
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(parsed).toEqual([]);
    });

    it('存储目录不存在时应自动创建', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-history-test-'));
      const nestedPath = path.join(dir, 'subdir', 'nested', 'history.json');
      try {
        const history = createRepairHistory({ storagePath: nestedPath });
        await history.addEntry(makeEntry({ taskId: 'task-nested' }));
        expect(fs.existsSync(nestedPath)).toBe(true);
      } finally {
        try { fs.unlinkSync(nestedPath); } catch {}
        try { fs.rmdirSync(path.dirname(nestedPath)); } catch {}
        try { fs.rmdirSync(path.join(dir, 'subdir', 'nested')); } catch {}
        try { fs.rmdirSync(path.join(dir, 'subdir')); } catch {}
        try { fs.rmdirSync(dir); } catch {}
      }
    });
  });

  // ============================================================
  // 清空功能测试
  // ============================================================
  describe('清空功能', () => {
    let tempPath: string;
    let history: RepairHistory;

    beforeEach(async () => {
      tempPath = makeTempPath();
      history = createRepairHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ taskId: 'task-1' }));
      await history.addEntry(makeEntry({ taskId: 'task-2' }));
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('clear 应清空所有记录', async () => {
      expect(await history.getCount()).toBe(2);
      await history.clear();
      expect(await history.getCount()).toBe(0);
    });

    it('clear 后 getEntries 应返回空数组', async () => {
      await history.clear();
      expect(await history.getEntries()).toEqual([]);
    });

    it('clear 后 getEntry 应返回 null', async () => {
      await history.clear();
      expect(await history.getEntry('task-1')).toBeNull();
    });

    it('clear 后可以继续添加记录', async () => {
      await history.clear();
      await history.addEntry(makeEntry({ taskId: 'task-new' }));
      expect(await history.getCount()).toBe(1);
      expect((await history.getEntry('task-new'))!.taskId).toBe('task-new');
    });
  });

  // ============================================================
  // 错误处理测试
  // ============================================================
  describe('错误处理', () => {
    it('文件内容为无效 JSON 应返回空列表', async () => {
      const tempPath = makeTempPath();
      try {
        fs.writeFileSync(tempPath, 'not valid json', 'utf-8');
        const history = createRepairHistory({ storagePath: tempPath });
        expect(await history.getCount()).toBe(0);
        expect(await history.getEntries()).toEqual([]);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('文件不存在时应正常初始化', async () => {
      const tempPath = makeTempPath();
      try {
        const history = createRepairHistory({ storagePath: tempPath });
        expect(await history.getCount()).toBe(0);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('无效路径下 addEntry 不应抛出异常', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-history-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const tempPath = path.join(blocker, 'history.json');
        const history = createRepairHistory({ storagePath: tempPath });
        // 不应抛出异常
        await history.addEntry(makeEntry({ taskId: 'task-err' }));
        // 内存中仍应有记录
        expect(await history.getCount()).toBe(1);
      } finally {
        fs.rmSync(baseDir, { recursive: true, force: true });
      }
    });
  });

  // ============================================================
  // 边界条件测试
  // ============================================================
  describe('边界条件', () => {
    let tempPath: string;
    let history: RepairHistory;

    beforeEach(() => {
      tempPath = makeTempPath();
      history = createRepairHistory({ storagePath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('大量记录添加应正常', async () => {
      for (let i = 0; i < 100; i++) {
        await history.addEntry(makeEntry({ taskId: `task-${i}` }));
      }
      expect(await history.getCount()).toBe(100);
    });

    it('空 actions 数组应正常存储', async () => {
      await history.addEntry(makeEntry({ taskId: 'task-empty', actions: [] }));
      const entry = await history.getEntry('task-empty');
      expect(entry!.actions).toEqual([]);
    });

    it('error 字段为空时应正常存储', async () => {
      await history.addEntry(makeEntry({ taskId: 'task-no-error', error: undefined }));
      const entry = await history.getEntry('task-no-error');
      expect(entry!.error).toBeUndefined();
    });
  });
});