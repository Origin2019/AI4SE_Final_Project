import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { RepairAction } from '../types';

export interface RepairHistoryEntry {
  taskId: string;
  description: string;
  status: 'completed' | 'failed';
  actions: RepairAction[];
  createdAt: Date;
  completedAt: Date;
  error?: string;
}

export interface RepairHistoryOptions {
  storagePath?: string;
}

export interface RepairHistory {
  addEntry(entry: RepairHistoryEntry): Promise<void>;
  getEntries(): Promise<RepairHistoryEntry[]>;
  getEntry(taskId: string): Promise<RepairHistoryEntry | null>;
  getEntriesByStatus(status: 'completed' | 'failed'): Promise<RepairHistoryEntry[]>;
  clear(): Promise<void>;
  getCount(): Promise<number>;
}

interface SerializedEntry {
  taskId: string;
  description: string;
  status: 'completed' | 'failed';
  actions: RepairAction[];
  createdAt: string;
  completedAt: string;
  error?: string;
}

function serializeEntry(entry: RepairHistoryEntry): SerializedEntry {
  return {
    taskId: entry.taskId,
    description: entry.description,
    status: entry.status,
    actions: entry.actions,
    createdAt: entry.createdAt.toISOString(),
    completedAt: entry.completedAt.toISOString(),
    ...(entry.error !== undefined ? { error: entry.error } : {}),
  };
}

function deserializeEntry(data: SerializedEntry): RepairHistoryEntry {
  return {
    taskId: data.taskId,
    description: data.description,
    status: data.status,
    actions: data.actions,
    createdAt: new Date(data.createdAt),
    completedAt: new Date(data.completedAt),
    ...(data.error !== undefined ? { error: data.error } : {}),
  };
}

export function createRepairHistory(options?: RepairHistoryOptions): RepairHistory {
  const storagePath = options?.storagePath ?? path.join(os.homedir(), '.coding-agent', 'repair-history.json');
  let entries: RepairHistoryEntry[] = [];
  let loaded = false;

  async function ensureLoaded(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      const data = await fs.promises.readFile(storagePath, 'utf-8');
      const parsed: SerializedEntry[] = JSON.parse(data);
      entries = parsed.map(deserializeEntry);
    } catch {
      entries = [];
    }
  }

  async function persist(): Promise<void> {
    try {
      const dir = path.dirname(storagePath);
      await fs.promises.mkdir(dir, { recursive: true });
      const serialized = entries.map(serializeEntry);
      await fs.promises.writeFile(storagePath, JSON.stringify(serialized, null, 2), 'utf-8');
    } catch {
      // 持久化失败静默处理，内存中数据仍保留
    }
  }

  return {
    async addEntry(entry: RepairHistoryEntry): Promise<void> {
      await ensureLoaded();
      entries.push(entry);
      await persist();
    },

    async getEntries(): Promise<RepairHistoryEntry[]> {
      await ensureLoaded();
      return entries.map(e => ({ ...e }));
    },

    async getEntry(taskId: string): Promise<RepairHistoryEntry | null> {
      await ensureLoaded();
      const matching = entries.filter(e => e.taskId === taskId);
      if (matching.length === 0) return null;
      return { ...matching[matching.length - 1] };
    },

    async getEntriesByStatus(status: 'completed' | 'failed'): Promise<RepairHistoryEntry[]> {
      await ensureLoaded();
      return entries.filter(e => e.status === status).map(e => ({ ...e }));
    },

    async clear(): Promise<void> {
      await ensureLoaded();
      entries = [];
      await persist();
    },

    async getCount(): Promise<number> {
      await ensureLoaded();
      return entries.length;
    },
  };
}