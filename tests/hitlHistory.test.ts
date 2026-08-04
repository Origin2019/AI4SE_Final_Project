import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';

interface HITLHistoryEntry {
  actionId: string;
  actionType: 'command' | 'write' | 'delete' | 'other';
  description: string;
  command?: string;
  filePath?: string;
  details: Record<string, unknown>;
  approved: boolean;
  reason?: string;
  timestamp: Date;
}

interface HITLHistoryOptions {
  storagePath?: string;
}

interface HITLHistory {
  addEntry(entry: HITLHistoryEntry): Promise<void>;
  getEntries(): Promise<HITLHistoryEntry[]>;
  getEntry(actionId: string): Promise<HITLHistoryEntry | null>;
  getEntriesByApproval(approved: boolean): Promise<HITLHistoryEntry[]>;
  getEntriesByActionType(actionType: string): Promise<HITLHistoryEntry[]>;
  clear(): Promise<void>;
  getCount(): Promise<number>;
}

function makeTempPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-history-test-'));
  return path.join(dir, 'hitl-history.json');
}

function makeEntry(overrides: Partial<HITLHistoryEntry> = {}): HITLHistoryEntry {
  return {
    actionId: 'action-001',
    actionType: 'command',
    description: '执行 npm install',
    command: 'npm install',
    details: { cwd: '/project' },
    approved: true,
    timestamp: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('Task 18.2: HITL History (持久化)', () => {
  let createHITLHistory: (options?: HITLHistoryOptions) => HITLHistory;

  beforeAll(() => {
    const mod = require('../src/memory/hitlHistory');
    createHITLHistory = mod.createHITLHistory;
  });

  // ============================================================
  // HITLHistory 创建和初始化
  // ============================================================
  describe('HITLHistory 创建和初始化', () => {
    it('应该使用默认存储路径创建 HITLHistory', async () => {
      const tempPath = makeTempPath();
      try {
        const history = createHITLHistory({ storagePath: tempPath });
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
        const history = createHITLHistory({ storagePath: tempPath });
        expect(await history.getCount()).toBe(0);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('不传 options 时应使用默认路径', () => {
      const history = createHITLHistory();
      expect(history).toBeDefined();
    });

    it('每次调用 createHITLHistory 应创建独立实例', async () => {
      const path1 = makeTempPath();
      const path2 = makeTempPath();
      try {
        const h1 = createHITLHistory({ storagePath: path1 });
        const h2 = createHITLHistory({ storagePath: path2 });
        await h1.addEntry(makeEntry({ actionId: 'a-1' }));
        expect(await h1.getCount()).toBe(1);
        expect(await h2.getCount()).toBe(0);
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
    let history: HITLHistory;

    beforeEach(() => {
      tempPath = makeTempPath();
      history = createHITLHistory({ storagePath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('应该能添加一条 HITL 历史记录', async () => {
      const entry = makeEntry();
      await history.addEntry(entry);
      expect(await history.getCount()).toBe(1);
    });

    it('应该能添加多条 HITL 历史记录', async () => {
      await history.addEntry(makeEntry({ actionId: 'a-1' }));
      await history.addEntry(makeEntry({ actionId: 'a-2' }));
      await history.addEntry(makeEntry({ actionId: 'a-3' }));
      expect(await history.getCount()).toBe(3);
    });

    it('添加的记录应包含所有字段', async () => {
      const entry = makeEntry({
        actionId: 'full-entry',
        actionType: 'write',
        description: '写入关键文件',
        command: undefined,
        filePath: '/project/src/config.ts',
        details: { reason: '修复bug' },
        approved: false,
        reason: '用户拒绝',
        timestamp: new Date('2026-03-15T10:30:00Z'),
      });
      await history.addEntry(entry);
      const entries = await history.getEntries();
      expect(entries).toHaveLength(1);
      const saved = entries[0];
      expect(saved.actionId).toBe('full-entry');
      expect(saved.actionType).toBe('write');
      expect(saved.description).toBe('写入关键文件');
      expect(saved.command).toBeUndefined();
      expect(saved.filePath).toBe('/project/src/config.ts');
      expect(saved.details).toEqual({ reason: '修复bug' });
      expect(saved.approved).toBe(false);
      expect(saved.reason).toBe('用户拒绝');
      expect(saved.timestamp).toBeInstanceOf(Date);
    });

    it('应支持 approved=true 的记录', async () => {
      await history.addEntry(makeEntry({ actionId: 'approved-1', approved: true }));
      const entries = await history.getEntries();
      expect(entries[0].approved).toBe(true);
    });

    it('应支持 approved=false 的记录', async () => {
      await history.addEntry(makeEntry({ actionId: 'rejected-1', approved: false, reason: '超时' }));
      const entries = await history.getEntries();
      expect(entries[0].approved).toBe(false);
      expect(entries[0].reason).toBe('超时');
    });

    it('应支持所有 actionType', async () => {
      const types: Array<'command' | 'write' | 'delete' | 'other'> = ['command', 'write', 'delete', 'other'];
      for (const t of types) {
        await history.addEntry(makeEntry({ actionId: `type-${t}`, actionType: t }));
      }
      const entries = await history.getEntries();
      expect(entries).toHaveLength(4);
      const savedTypes = entries.map(e => e.actionType);
      expect(savedTypes).toContain('command');
      expect(savedTypes).toContain('write');
      expect(savedTypes).toContain('delete');
      expect(savedTypes).toContain('other');
    });
  });

  // ============================================================
  // 历史记录检索测试
  // ============================================================
  describe('历史记录检索', () => {
    let tempPath: string;
    let history: HITLHistory;

    beforeEach(async () => {
      tempPath = makeTempPath();
      history = createHITLHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ actionId: 'a-1', actionType: 'command', approved: true }));
      await history.addEntry(makeEntry({ actionId: 'a-2', actionType: 'write', approved: false, reason: '用户拒绝' }));
      await history.addEntry(makeEntry({ actionId: 'a-3', actionType: 'command', approved: true }));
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

    it('getEntry 应返回指定 actionId 的记录', async () => {
      const entry = await history.getEntry('a-2');
      expect(entry).not.toBeNull();
      expect(entry!.actionId).toBe('a-2');
      expect(entry!.actionType).toBe('write');
      expect(entry!.approved).toBe(false);
    });

    it('getEntry 对不存在的 actionId 应返回 null', async () => {
      const entry = await history.getEntry('nonexistent');
      expect(entry).toBeNull();
    });

    it('getEntry 对同一 actionId 多条记录应返回最新一条', async () => {
      await history.addEntry(makeEntry({
        actionId: 'a-1',
        description: '重试执行',
        approved: false,
        timestamp: new Date('2026-01-02T00:00:00Z'),
      }));
      const entry = await history.getEntry('a-1');
      expect(entry!.description).toBe('重试执行');
      expect(entry!.approved).toBe(false);
    });

    it('getEntriesByApproval 应过滤 approved=true', async () => {
      const entries = await history.getEntriesByApproval(true);
      expect(entries).toHaveLength(2);
      expect(entries.every(e => e.approved === true)).toBe(true);
    });

    it('getEntriesByApproval 应过滤 approved=false', async () => {
      const entries = await history.getEntriesByApproval(false);
      expect(entries).toHaveLength(1);
      expect(entries[0].approved).toBe(false);
    });

    it('getEntriesByApproval 对无匹配应返回空数组', async () => {
      await history.clear();
      const entries = await history.getEntriesByApproval(true);
      expect(entries).toEqual([]);
    });

    it('getEntriesByActionType 应过滤指定 actionType', async () => {
      const entries = await history.getEntriesByActionType('command');
      expect(entries).toHaveLength(2);
      expect(entries.every(e => e.actionType === 'command')).toBe(true);
    });

    it('getEntriesByActionType 对无匹配应返回空数组', async () => {
      const entries = await history.getEntriesByActionType('delete');
      expect(entries).toEqual([]);
    });

    it('getCount 应返回正确的记录数', async () => {
      expect(await history.getCount()).toBe(3);
      await history.addEntry(makeEntry({ actionId: 'a-4' }));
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
      const history = createHITLHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ actionId: 'persist-1' }));
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].actionId).toBe('persist-1');
    });

    it('新实例应能加载已持久化的数据', async () => {
      tempPath = makeTempPath();
      const h1 = createHITLHistory({ storagePath: tempPath });
      await h1.addEntry(makeEntry({ actionId: 'a-1', approved: true }));
      await h1.addEntry(makeEntry({ actionId: 'a-2', approved: false }));

      const h2 = createHITLHistory({ storagePath: tempPath });
      expect(await h2.getCount()).toBe(2);
      const entries = await h2.getEntries();
      expect(entries[0].actionId).toBe('a-1');
      expect(entries[1].actionId).toBe('a-2');
    });

    it('持久化后 Date 字段应正确恢复', async () => {
      tempPath = makeTempPath();
      const date = new Date('2026-03-15T10:30:00Z');
      const h1 = createHITLHistory({ storagePath: tempPath });
      await h1.addEntry(makeEntry({ actionId: 'date-test', timestamp: date }));

      const h2 = createHITLHistory({ storagePath: tempPath });
      const entries = await h2.getEntries();
      expect(entries[0].timestamp).toBeInstanceOf(Date);
      expect(entries[0].timestamp.toISOString()).toBe(date.toISOString());
    });

    it('持久化后 details 字段应正确恢复', async () => {
      tempPath = makeTempPath();
      const details = { cwd: '/project', env: { NODE_ENV: 'test' }, flags: ['--verbose'] };
      const h1 = createHITLHistory({ storagePath: tempPath });
      await h1.addEntry(makeEntry({ actionId: 'details-test', details }));

      const h2 = createHITLHistory({ storagePath: tempPath });
      const entries = await h2.getEntries();
      expect(entries[0].details).toEqual(details);
    });

    it('clear 后应持久化空数组', async () => {
      tempPath = makeTempPath();
      const history = createHITLHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ actionId: 'a-1' }));
      await history.clear();
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(parsed).toEqual([]);
    });

    it('存储目录不存在时应自动创建', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-history-test-'));
      const nestedPath = path.join(dir, 'subdir', 'nested', 'history.json');
      try {
        const history = createHITLHistory({ storagePath: nestedPath });
        await history.addEntry(makeEntry({ actionId: 'nested' }));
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
    let history: HITLHistory;

    beforeEach(async () => {
      tempPath = makeTempPath();
      history = createHITLHistory({ storagePath: tempPath });
      await history.addEntry(makeEntry({ actionId: 'a-1' }));
      await history.addEntry(makeEntry({ actionId: 'a-2' }));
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
      expect(await history.getEntry('a-1')).toBeNull();
    });

    it('clear 后可以继续添加记录', async () => {
      await history.clear();
      await history.addEntry(makeEntry({ actionId: 'new-entry' }));
      expect(await history.getCount()).toBe(1);
      expect((await history.getEntry('new-entry'))!.actionId).toBe('new-entry');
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
        const history = createHITLHistory({ storagePath: tempPath });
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
        const history = createHITLHistory({ storagePath: tempPath });
        expect(await history.getCount()).toBe(0);
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('无效路径下 addEntry 不应抛出异常', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hitl-history-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const tempPath = path.join(blocker, 'history.json');
        const history = createHITLHistory({ storagePath: tempPath });
        await history.addEntry(makeEntry({ actionId: 'err-1' }));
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
    let history: HITLHistory;

    beforeEach(() => {
      tempPath = makeTempPath();
      history = createHITLHistory({ storagePath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('大量记录添加应正常', async () => {
      for (let i = 0; i < 100; i++) {
        await history.addEntry(makeEntry({ actionId: `a-${i}` }));
      }
      expect(await history.getCount()).toBe(100);
    });

    it('空 details 应正常存储', async () => {
      await history.addEntry(makeEntry({ actionId: 'empty-details', details: {} }));
      const entry = await history.getEntry('empty-details');
      expect(entry!.details).toEqual({});
    });

    it('reason 为 undefined 时应正常存储', async () => {
      await history.addEntry(makeEntry({ actionId: 'no-reason', approved: true, reason: undefined }));
      const entry = await history.getEntry('no-reason');
      expect(entry!.reason).toBeUndefined();
    });
  });
});