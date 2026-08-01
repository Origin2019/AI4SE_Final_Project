import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

export interface AppConfig {
  timeoutMs?: number;
  maxRetries?: number;
  maxFileSize?: number;
  commandTimeout?: number;
  outputLimit?: number;
  hitlTimeoutMs?: number;
  [key: string]: unknown;
}

export interface ConfigManagerOptions {
  configPath?: string;
}

export interface ConfigManager {
  load(): Promise<AppConfig>;
  save(config: AppConfig): Promise<void>;
  getDefaults(): AppConfig;
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  reset(): Promise<void>;
}

const DEFAULT_CONFIG: AppConfig = {
  timeoutMs: 30000,
  maxRetries: 3,
  maxFileSize: 10485760,
  commandTimeout: 30000,
  outputLimit: 1048576,
  hitlTimeoutMs: 30000,
};

export function createConfigManager(options?: ConfigManagerOptions): ConfigManager {
  const configPath = options?.configPath ?? path.join(os.homedir(), '.coding-agent', 'config.json');
  let config: AppConfig = {};
  let loaded = false;

  async function ensureLoaded(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      const data = await fs.promises.readFile(configPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        config = parsed;
      }
    } catch {
      config = {};
    }
  }

  async function persist(): Promise<void> {
    try {
      const dir = path.dirname(configPath);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
    } catch {
      // 持久化失败静默处理
    }
  }

  return {
    async load(): Promise<AppConfig> {
      await ensureLoaded();
      return { ...config };
    },

    async save(newConfig: AppConfig): Promise<void> {
      await ensureLoaded();
      config = { ...newConfig };
      await persist();
    },

    getDefaults(): AppConfig {
      return { ...DEFAULT_CONFIG };
    },

    async get(key: string): Promise<unknown> {
      await ensureLoaded();
      return config[key];
    },

    async set(key: string, value: unknown): Promise<void> {
      await ensureLoaded();
      config[key] = value;
      await persist();
    },

    async reset(): Promise<void> {
      await ensureLoaded();
      config = {};
      await persist();
    },
  };
}