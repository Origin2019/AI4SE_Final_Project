import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';

export interface Sandbox {
  path: string;
  cleanup(): Promise<void>;
}

export async function createSandbox(templateDir: string, workRoot?: string): Promise<Sandbox> {
  const root = workRoot ?? os.tmpdir();
  const target = path.join(root, `coding-agent-web-${crypto.randomUUID()}`);
  try {
    await fs.promises.mkdir(root, { recursive: true });
    await fs.promises.cp(templateDir, target, { recursive: true });
  } catch (error) {
    try {
      await fs.promises.rm(target, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure on error path
    }
    throw error;
  }

  return {
    path: target,
    async cleanup(): Promise<void> {
      try {
        await fs.promises.rm(target, { recursive: true, force: true });
      } catch {
        // ignore cleanup failure
      }
    },
  };
}