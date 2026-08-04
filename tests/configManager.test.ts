import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';

// 先声明接口，测试驱动实现
interface AppConfig {
  timeoutMs?: number;
  maxRetries?: number;
  maxFileSize?: number;
  commandTimeout?: number;
  outputLimit?: number;
  hitlTimeoutMs?: number;
}

interface ConfigManagerOptions {
  configPath?: string;
}

interface ConfigManager {
  load(): Promise<AppConfig>;
  save(config: AppConfig): Promise<void>;
  getDefaults(): AppConfig;
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  reset(): Promise<void>;
}

function makeTempPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-manager-test-'));
  return path.join(dir, 'config.json');
}

describe('Task 18.1: Configuration Manager', () => {
  let createConfigManager: (options?: ConfigManagerOptions) => ConfigManager;

  beforeAll(() => {
    const mod = require('../src/memory/configManager');
    createConfigManager = mod.createConfigManager;
  });

  // ============================================================
  // ConfigManager 创建和初始化
  // ============================================================
  describe('ConfigManager 创建和初始化', () => {
    it('应该使用默认存储路径创建 ConfigManager', async () => {
      const tempPath = makeTempPath();
      try {
        const cm = createConfigManager({ configPath: tempPath });
        expect(cm).toBeDefined();
        const config = await cm.load();
        expect(config).toEqual({});
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('应该使用自定义存储路径创建', async () => {
      const tempPath = makeTempPath();
      try {
        const cm = createConfigManager({ configPath: tempPath });
        const config = await cm.load();
        expect(config).toEqual({});
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('不传 options 时应使用默认路径', () => {
      const cm = createConfigManager();
      expect(cm).toBeDefined();
    });

    it('每次调用 createConfigManager 应创建独立实例', async () => {
      const path1 = makeTempPath();
      const path2 = makeTempPath();
      try {
        const cm1 = createConfigManager({ configPath: path1 });
        const cm2 = createConfigManager({ configPath: path2 });
        await cm1.set('timeoutMs', 5000);
        await cm2.set('timeoutMs', 10000);
        expect(await cm1.get('timeoutMs')).toBe(5000);
        expect(await cm2.get('timeoutMs')).toBe(10000);
      } finally {
        try { fs.unlinkSync(path1); } catch {}
        try { fs.unlinkSync(path2); } catch {}
        try { fs.rmdirSync(path.dirname(path1)); } catch {}
        try { fs.rmdirSync(path.dirname(path2)); } catch {}
      }
    });
  });

  // ============================================================
  // 配置加载测试
  // ============================================================
  describe('配置加载', () => {
    let tempPath: string;
    let cm: ConfigManager;

    beforeEach(() => {
      tempPath = makeTempPath();
      cm = createConfigManager({ configPath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('配置文件不存在时应返回空配置', async () => {
      const config = await cm.load();
      expect(config).toEqual({});
    });

    it('应能加载完整的配置文件', async () => {
      const config: AppConfig = {
        timeoutMs: 30000,
        maxRetries: 5,
        maxFileSize: 10485760,
        commandTimeout: 30000,
        outputLimit: 1048576,
        hitlTimeoutMs: 30000,
      };
      await cm.save(config);

      const cm2 = createConfigManager({ configPath: tempPath });
      const loaded = await cm2.load();
      expect(loaded.timeoutMs).toBe(30000);
      expect(loaded.maxRetries).toBe(5);
      expect(loaded.maxFileSize).toBe(10485760);
      expect(loaded.commandTimeout).toBe(30000);
      expect(loaded.outputLimit).toBe(1048576);
      expect(loaded.hitlTimeoutMs).toBe(30000);
    });

    it('应能加载部分配置（部分字段缺失）', async () => {
      const config: AppConfig = {
        timeoutMs: 5000,
        maxRetries: 3,
      };
      await cm.save(config);

      const cm2 = createConfigManager({ configPath: tempPath });
      const loaded = await cm2.load();
      expect(loaded.timeoutMs).toBe(5000);
      expect(loaded.maxRetries).toBe(3);
      expect(loaded.maxFileSize).toBeUndefined();
    });
  });

  // ============================================================
  // 配置保存测试
  // ============================================================
  describe('配置保存', () => {
    let tempPath: string;
    let cm: ConfigManager;

    beforeEach(() => {
      tempPath = makeTempPath();
      cm = createConfigManager({ configPath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('应能保存配置并持久化到文件', async () => {
      const config: AppConfig = { timeoutMs: 10000, maxRetries: 3 };
      await cm.save(config);
      expect(fs.existsSync(tempPath)).toBe(true);
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(parsed.timeoutMs).toBe(10000);
      expect(parsed.maxRetries).toBe(3);
    });

    it('save 应覆盖已有配置', async () => {
      await cm.save({ timeoutMs: 5000, maxRetries: 2 });
      await cm.save({ timeoutMs: 15000 });
      const loaded = await cm.load();
      expect(loaded.timeoutMs).toBe(15000);
      expect(loaded.maxRetries).toBeUndefined();
    });

    it('save 空配置应写入空对象', async () => {
      await cm.save({});
      const fileContent = fs.readFileSync(tempPath, 'utf-8');
      const parsed = JSON.parse(fileContent);
      expect(parsed).toEqual({});
    });

    it('存储目录不存在时应自动创建', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-manager-test-'));
      const nestedPath = path.join(dir, 'subdir', 'nested', 'config.json');
      try {
        const cmNested = createConfigManager({ configPath: nestedPath });
        await cmNested.save({ timeoutMs: 5000 });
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
  // 默认值测试
  // ============================================================
  describe('默认值', () => {
    it('getDefaults 应返回预定义的默认配置', () => {
      const defaults = createConfigManager().getDefaults();
      expect(defaults).toBeDefined();
      expect(defaults.timeoutMs).toBe(30000);
      expect(defaults.maxRetries).toBe(3);
      expect(defaults.maxFileSize).toBe(10485760);
      expect(defaults.commandTimeout).toBe(30000);
      expect(defaults.outputLimit).toBe(1048576);
      expect(defaults.hitlTimeoutMs).toBe(30000);
    });

    it('getDefaults 返回的应是新对象而非引用', () => {
      const cm = createConfigManager();
      const d1 = cm.getDefaults();
      const d2 = cm.getDefaults();
      expect(d1).toEqual(d2);
      expect(d1).not.toBe(d2);
    });
  });

  // ============================================================
  // get/set 操作测试
  // ============================================================
  describe('get/set 操作', () => {
    let tempPath: string;
    let cm: ConfigManager;

    beforeEach(() => {
      tempPath = makeTempPath();
      cm = createConfigManager({ configPath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('set 应能设置单个配置项', async () => {
      await cm.set('timeoutMs', 5000);
      expect(await cm.get('timeoutMs')).toBe(5000);
    });

    it('set 应持久化到文件', async () => {
      await cm.set('maxRetries', 5);
      const cm2 = createConfigManager({ configPath: tempPath });
      expect(await cm2.get('maxRetries')).toBe(5);
    });

    it('set 多次同一 key 应覆盖', async () => {
      await cm.set('timeoutMs', 1000);
      await cm.set('timeoutMs', 2000);
      expect(await cm.get('timeoutMs')).toBe(2000);
    });

    it('set 多个不同 key 应保留所有值', async () => {
      await cm.set('timeoutMs', 5000);
      await cm.set('maxRetries', 3);
      await cm.set('hitlTimeoutMs', 10000);
      expect(await cm.get('timeoutMs')).toBe(5000);
      expect(await cm.get('maxRetries')).toBe(3);
      expect(await cm.get('hitlTimeoutMs')).toBe(10000);
    });

    it('get 不存在的 key 应返回 undefined', async () => {
      expect(await cm.get('nonexistent')).toBeUndefined();
    });

    it('set 空字符串 key 不应报错', async () => {
      await cm.set('', 'value');
      expect(await cm.get('')).toBe('value');
    });

    it('set 值为 null 应正常存储', async () => {
      await cm.set('timeoutMs', null);
      expect(await cm.get('timeoutMs')).toBeNull();
    });
  });

  // ============================================================
  // reset 重置测试
  // ============================================================
  describe('reset 重置', () => {
    let tempPath: string;
    let cm: ConfigManager;

    beforeEach(async () => {
      tempPath = makeTempPath();
      cm = createConfigManager({ configPath: tempPath });
      await cm.set('timeoutMs', 5000);
      await cm.set('maxRetries', 10);
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('reset 应清空所有配置', async () => {
      await cm.reset();
      const config = await cm.load();
      expect(config).toEqual({});
    });

    it('reset 应持久化空配置', async () => {
      await cm.reset();
      const cm2 = createConfigManager({ configPath: tempPath });
      expect(await cm2.load()).toEqual({});
    });

    it('reset 后 get 应返回 undefined', async () => {
      await cm.reset();
      expect(await cm.get('timeoutMs')).toBeUndefined();
    });

    it('reset 后仍可 set 新值', async () => {
      await cm.reset();
      await cm.set('timeoutMs', 15000);
      expect(await cm.get('timeoutMs')).toBe(15000);
    });
  });

  // ============================================================
  // 错误处理测试
  // ============================================================
  describe('错误处理', () => {
    it('文件内容为无效 JSON 应返回空配置', async () => {
      const tempPath = makeTempPath();
      try {
        fs.writeFileSync(tempPath, 'not valid json', 'utf-8');
        const cm = createConfigManager({ configPath: tempPath });
        const config = await cm.load();
        expect(config).toEqual({});
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('文件内容为非对象 JSON 应返回空配置', async () => {
      const tempPath = makeTempPath();
      try {
        fs.writeFileSync(tempPath, '"just a string"', 'utf-8');
        const cm = createConfigManager({ configPath: tempPath });
        const config = await cm.load();
        expect(config).toEqual({});
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('文件内容为 JSON 数组应返回空配置', async () => {
      const tempPath = makeTempPath();
      try {
        fs.writeFileSync(tempPath, '[1, 2, 3]', 'utf-8');
        const cm = createConfigManager({ configPath: tempPath });
        const config = await cm.load();
        expect(config).toEqual({});
      } finally {
        try { fs.unlinkSync(tempPath); } catch {}
        try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
      }
    });

    it('无效路径下 save 不应抛出异常', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const tempPath = path.join(blocker, 'config.json');
        const cm = createConfigManager({ configPath: tempPath });
        await expect(cm.save({ timeoutMs: 5000 })).resolves.not.toThrow();
      } finally {
        fs.rmSync(baseDir, { recursive: true, force: true });
      }
    });

    it('无效路径下 set 不应抛出异常', async () => {
      const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-invalid-'));
      try {
        const blocker = path.join(baseDir, 'blocker');
        fs.writeFileSync(blocker, 'block');
        const tempPath = path.join(blocker, 'config.json');
        const cm = createConfigManager({ configPath: tempPath });
        await expect(cm.set('key', 'value')).resolves.not.toThrow();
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
    let cm: ConfigManager;

    beforeEach(() => {
      tempPath = makeTempPath();
      cm = createConfigManager({ configPath: tempPath });
    });

    afterEach(() => {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.rmdirSync(path.dirname(tempPath)); } catch {}
    });

    it('大量 set 操作应正常', async () => {
      for (let i = 0; i < 100; i++) {
        await cm.set(`key-${i}`, i);
      }
      expect(await cm.get('key-0')).toBe(0);
      expect(await cm.get('key-99')).toBe(99);
    });

    it('set 值为 0 应正常存储', async () => {
      await cm.set('timeoutMs', 0);
      expect(await cm.get('timeoutMs')).toBe(0);
    });

    it('set 值为 false 应正常存储', async () => {
      await cm.set('enabled', false);
      expect(await cm.get('enabled')).toBe(false);
    });

    it('set 值为空字符串应正常存储', async () => {
      await cm.set('name', '');
      expect(await cm.get('name')).toBe('');
    });

    it('set 值为对象应正常存储', async () => {
      const obj = { a: 1, b: { c: 2 } };
      await cm.set('nested', obj);
      expect(await cm.get('nested')).toEqual(obj);
    });
  });
});