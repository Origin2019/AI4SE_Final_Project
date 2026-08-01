import * as path from 'path';
import * as os from 'os';
import { createRepairHistory, RepairHistory, RepairHistoryOptions } from './repairHistory';
import { createConfigManager, ConfigManager, ConfigManagerOptions } from './configManager';
import { createHITLHistory, HITLHistory, HITLHistoryOptions } from './hitlHistory';

export {
  createRepairHistory,
  createConfigManager,
  createHITLHistory,
};

export type {
  RepairHistory,
  RepairHistoryOptions,
  ConfigManager,
  ConfigManagerOptions,
  HITLHistory,
  HITLHistoryOptions,
};

export { RepairHistoryEntry } from './repairHistory';
export { AppConfig } from './configManager';
export { HITLHistoryEntry } from './hitlHistory';

export interface MemorySystemOptions {
  storageDir?: string;
}

export interface MemorySystem {
  getRepairHistory(): RepairHistory;
  getConfigManager(): ConfigManager;
  getHITLHistory(): HITLHistory;
}

export function createMemorySystem(options?: MemorySystemOptions): MemorySystem {
  const storageDir = options?.storageDir ?? path.join(os.homedir(), '.coding-agent');

  const repairHistory = createRepairHistory({
    storagePath: path.join(storageDir, 'repair-history.json'),
  });

  const configManager = createConfigManager({
    configPath: path.join(storageDir, 'config.json'),
  });

  const hitlHistory = createHITLHistory({
    storagePath: path.join(storageDir, 'hitl-history.json'),
  });

  return {
    getRepairHistory(): RepairHistory {
      return repairHistory;
    },
    getConfigManager(): ConfigManager {
      return configManager;
    },
    getHITLHistory(): HITLHistory {
      return hitlHistory;
    },
  };
}