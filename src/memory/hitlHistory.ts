import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

export interface HITLHistoryEntry {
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

export interface HITLHistoryOptions {
  storagePath?: string;
}

export interface HITLHistory {
  addEntry(entry: HITLHistoryEntry): Promise<void>;
  getEntries(): Promise<HITLHistoryEntry[]>;
  getEntry(actionId: string): Promise<HITLHistoryEntry | null>;
  getEntriesByApproval(approved: boolean): Promise<HITLHistoryEntry[]>;
  getEntriesByActionType(actionType: string): Promise<HITLHistoryEntry[]>;
  clear(): Promise<void>;
  getCount(): Promise<number>;
}

interface SerializedEntry {
  actionId: string;
  actionType: 'command' | 'write' | 'delete' | 'other';
  description: string;
  command?: string;
  filePath?: string;
  details: Record<string, unknown>;
  approved: boolean;
  reason?: string;
  timestamp: string;
}

function serializeEntry(entry: HITLHistoryEntry): SerializedEntry {
  const result: SerializedEntry = {
    actionId: entry.actionId,
    actionType: entry.actionType,
    description: entry.description,
    details: entry.details,
    approved: entry.approved,
    timestamp: entry.timestamp.toISOString(),
  };
  if (entry.command !== undefined) {
    result.command = entry.command;
  }
  if (entry.filePath !== undefined) {
    result.filePath = entry.filePath;
  }
  if (entry.reason !== undefined) {
    result.reason = entry.reason;
  }
  return result;
}

function deserializeEntry(data: SerializedEntry): HITLHistoryEntry {
  const result: HITLHistoryEntry = {
    actionId: data.actionId,
    actionType: data.actionType,
    description: data.description,
    details: data.details,
    approved: data.approved,
    timestamp: new Date(data.timestamp),
  };
  if (data.command !== undefined) {
    result.command = data.command;
  }
  if (data.filePath !== undefined) {
    result.filePath = data.filePath;
  }
  if (data.reason !== undefined) {
    result.reason = data.reason;
  }
  return result;
}

export function createHITLHistory(options?: HITLHistoryOptions): HITLHistory {
  const storagePath = options?.storagePath ?? path.join(os.homedir(), '.coding-agent', 'hitl-history.json');
  let entries: HITLHistoryEntry[] = [];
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
      // 持久化失败静默处理
    }
  }

  return {
    async addEntry(entry: HITLHistoryEntry): Promise<void> {
      await ensureLoaded();
      entries.push(entry);
      await persist();
    },

    async getEntries(): Promise<HITLHistoryEntry[]> {
      await ensureLoaded();
      return entries.map(e => ({ ...e, details: { ...e.details } }));
    },

    async getEntry(actionId: string): Promise<HITLHistoryEntry | null> {
      await ensureLoaded();
      const matching = entries.filter(e => e.actionId === actionId);
      if (matching.length === 0) return null;
      const last = matching[matching.length - 1];
      return { ...last, details: { ...last.details } };
    },

    async getEntriesByApproval(approved: boolean): Promise<HITLHistoryEntry[]> {
      await ensureLoaded();
      return entries
        .filter(e => e.approved === approved)
        .map(e => ({ ...e, details: { ...e.details } }));
    },

    async getEntriesByActionType(actionType: string): Promise<HITLHistoryEntry[]> {
      await ensureLoaded();
      return entries
        .filter(e => e.actionType === actionType)
        .map(e => ({ ...e, details: { ...e.details } }));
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