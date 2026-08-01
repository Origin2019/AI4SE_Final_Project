import * as fs from 'fs/promises';
import * as path from 'path';

export interface ReadFileResult {
  success: boolean;
  content?: string;
  error?: string;
  filePath: string;
  size?: number;
}

export interface ReadFileOptions {
  projectPath: string;
  maxFileSize?: number;
}

const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function readFile(
  filePath: string,
  options: ReadFileOptions
): Promise<ReadFileResult> {
  const { projectPath, maxFileSize = DEFAULT_MAX_FILE_SIZE } = options;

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

  try {
    const stat = await fs.stat(resolvedFilePath);

    if (stat.isDirectory()) {
      return {
        success: false,
        error: `Cannot read directory: ${filePath}`,
        filePath,
      };
    }

    if (stat.size > maxFileSize) {
      return {
        success: false,
        error: `File size (${stat.size} bytes) exceeds maximum allowed size (${maxFileSize} bytes)`,
        filePath,
        size: stat.size,
      };
    }

    const content = await fs.readFile(resolvedFilePath, 'utf-8');

    return {
      success: true,
      content,
      filePath,
      size: stat.size,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {
        success: false,
        error: `File not found: ${filePath}`,
        filePath,
      };
    }
    return {
      success: false,
      error: `Failed to read file: ${(error as Error).message}`,
      filePath,
    };
  }
}