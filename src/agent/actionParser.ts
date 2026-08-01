import { ActionType } from '../types';

export interface ParsedAction {
  type: ActionType | 'finish';
  payload: Record<string, unknown>;
  rawResponse: string;
}

export interface ActionParseResult {
  success: boolean;
  action?: ParsedAction;
  error?: string;
}

const VALID_ACTION_TYPES: ReadonlySet<string> = new Set([
  'read',
  'write',
  'command',
  'test',
  'finish',
]);

function extractJsonBlocks(response: string): string[] {
  const blocks: string[] = [];
  const codeBlockRegex = /```(?:json)?\s*\n([\s\S]*?)\n```/g;
  let match;

  while ((match = codeBlockRegex.exec(response)) !== null) {
    blocks.push(match[1].trim());
  }

  if (blocks.length === 0) {
    blocks.push(response.trim());
  }

  return blocks;
}

function tryParseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseAction(llmResponse: string, taskId: string): ActionParseResult {
  if (!llmResponse || llmResponse.trim().length === 0) {
    return {
      success: false,
      error: 'Empty LLM response',
    };
  }

  const blocks = extractJsonBlocks(llmResponse);

  for (const block of blocks) {
    const parsed = tryParseJson(block);
    if (!parsed) {
      continue;
    }

    const actionValue = parsed.action;

    if (actionValue === undefined || actionValue === null) {
      continue;
    }

    if (typeof actionValue !== 'string') {
      continue;
    }

    const actionType = actionValue.trim();

    if (actionType.length === 0) {
      continue;
    }

    if (!VALID_ACTION_TYPES.has(actionType)) {
      return {
        success: false,
        error: `Unknown action type: ${actionType}`,
      };
    }

    const payload: Record<string, unknown> = {};
    for (const key of Object.keys(parsed)) {
      if (key !== 'action') {
        payload[key] = parsed[key];
      }
    }

    return {
      success: true,
      action: {
        type: actionType as ActionType | 'finish',
        payload,
        rawResponse: llmResponse,
      },
    };
  }

  return {
    success: false,
    error: 'No valid action found in LLM response',
  };
}