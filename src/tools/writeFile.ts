import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as path from 'path';

export interface WriteFileResult {
  success: boolean;
  error?: string;
  filePath: string;
  size?: number;
  backupPath?: string;
}

export interface WriteFileOptions {
  projectPath: string;
  backup?: boolean;
  maxFileSize?: number;
}

const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function writeFile(
  filePath: string,
  content: string,
  options: WriteFileOptions
): Promise<WriteFileResult> {
  const { projectPath, backup = false, maxFileSize = DEFAULT_MAX_FILE_SIZE } = options;

  const resolvedFilePath = path.resolve(projectPath, filePath);
  const resolvedProjectPath = path.resolve(projectPath);

  if (
    resolvedFilePath !== resolvedProjectPath &&
    !resolvedFilePath.startsWith(resolvedProjectPath + path.sep)
  ) {
    return {
      success: false,
      error: `Access denied: file is outside the project directory`,
      filePath,
    };
  }

  if (content.length > maxFileSize) {
    return {
      success: false,
      error: `Content size (${content.length} bytes) exceeds maximum allowed size (${maxFileSize} bytes)`,
      filePath,
    };
  }

  try {
    const stat = await fs.stat(resolvedFilePath).catch(() => null);
    if (stat !== null && stat.isDirectory()) {
      return {
        success: false,
        error: `Path is a directory: ${filePath}`,
        filePath,
      };
    }
  } catch (error) {
    return {
      success: false,
      error: `Failed to check file: ${(error as Error).message}`,
      filePath,
    };
  }

  let backupPath: string | undefined;
  if (backup && fsSync.existsSync(resolvedFilePath)) {
    const timestamp = Date.now();
    backupPath = resolvedFilePath + `.backup.${timestamp}`;
    try {
      await fs.copyFile(resolvedFilePath, backupPath);
    } catch (error) {
      return {
        success: false,
        error: `Failed to create backup: ${(error as Error).message}`,
        filePath,
      };
    }
  }

  const dir = path.dirname(resolvedFilePath);
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch (error) {
    return {
      success: false,
      error: `Failed to create directory: ${(error as Error).message}`,
      filePath,
    };
  }

  try {
    await fs.writeFile(resolvedFilePath, content, 'utf-8');
  } catch (error) {
    return {
      success: false,
      error: `Failed to write file: ${(error as Error).message}`,
      filePath,
    };
  }

  return {
    success: true,
    filePath,
    size: content.length,
    backupPath,
  };
}