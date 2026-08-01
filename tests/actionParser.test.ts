import { parseAction, ParsedAction, ActionParseResult } from '../src/agent/actionParser';

describe('Task 23: Agent Action Parser', () => {
  const taskId = 'task-123';

  // ============================================================
  // 基本 JSON 解析
  // ============================================================
  describe('基本 JSON 解析', () => {
    it('应正确解析 read 动作', () => {
      const response = JSON.stringify({
        action: 'read',
        filePath: 'src/app.ts',
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action).toBeDefined();
      expect(result.action!.type).toBe('read');
      expect(result.action!.payload.filePath).toBe('src/app.ts');
    });

    it('应正确解析 write 动作', () => {
      const response = JSON.stringify({
        action: 'write',
        filePath: 'src/app.ts',
        content: 'fixed code',
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('write');
      expect(result.action!.payload.filePath).toBe('src/app.ts');
      expect(result.action!.payload.content).toBe('fixed code');
    });

    it('应正确解析 command 动作', () => {
      const response = JSON.stringify({
        action: 'command',
        command: 'npm run build',
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('command');
      expect(result.action!.payload.command).toBe('npm run build');
    });

    it('应正确解析 test 动作', () => {
      const response = JSON.stringify({
        action: 'test',
        command: 'npm test',
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('test');
      expect(result.action!.payload.command).toBe('npm test');
    });

    it('应正确解析 finish 动作', () => {
      const response = JSON.stringify({
        action: 'finish',
        reason: 'All tests pass',
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('finish');
      expect(result.action!.payload.reason).toBe('All tests pass');
    });
  });

  // ============================================================
  // Code Block 解析
  // ============================================================
  describe('Code Block 解析', () => {
    it('应解析 ```json 代码块中的 JSON', () => {
      const response = '```json\n' + JSON.stringify({
        action: 'write',
        filePath: 'src/index.ts',
        content: 'import * from "./mod"',
      }) + '\n```';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('write');
      expect(result.action!.payload.filePath).toBe('src/index.ts');
    });

    it('应解析 ``` 代码块中的 JSON（无语言标识）', () => {
      const response = '```\n' + JSON.stringify({
        action: 'read',
        filePath: 'src/main.ts',
      }) + '\n```';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('read');
      expect(result.action!.payload.filePath).toBe('src/main.ts');
    });

    it('应忽略代码块前后的说明文字', () => {
      const response = 'Here is my action:\n```json\n' + JSON.stringify({
        action: 'command',
        command: 'npm install',
      }) + '\n```\nPlease execute this.';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('command');
      expect(result.action!.payload.command).toBe('npm install');
    });
  });

  // ============================================================
  // 无效动作处理
  // ============================================================
  describe('无效动作处理', () => {
    it('空响应应返回失败', () => {
      const result = parseAction('', taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('纯空白响应应返回失败', () => {
      const result = parseAction('   \n\t  ', taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('无效 JSON 应返回失败', () => {
      const result = parseAction('not valid json {{', taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('缺少 action 字段的 JSON 应返回失败', () => {
      const response = JSON.stringify({ filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('action 为空字符串的 JSON 应返回失败', () => {
      const response = JSON.stringify({ action: '', payload: 'data' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('未知 action 类型应返回失败', () => {
      const response = JSON.stringify({ action: 'delete', filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Unknown action type');
    });

    it('action 不是字符串类型应返回失败', () => {
      const response = JSON.stringify({ action: 123, filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  // ============================================================
  // 错误恢复
  // ============================================================
  describe('错误恢复', () => {
    it('多个 JSON 块中应取第一个有效动作', () => {
      const response = '```json\n' + JSON.stringify({
        action: 'read',
        filePath: 'src/first.ts',
      }) + '\n```\n```json\n' + JSON.stringify({
        action: 'write',
        filePath: 'src/second.ts',
        content: 'code',
      }) + '\n```';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('read');
      expect(result.action!.payload.filePath).toBe('src/first.ts');
    });

    it('返回结果中应包含原始响应', () => {
      const response = JSON.stringify({ action: 'read', filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.rawResponse).toBe(response);
    });

    it('应处理嵌套 JSON 对象', () => {
      const response = JSON.stringify({
        action: 'write',
        filePath: 'src/config.ts',
        content: 'export const config = {}',
        metadata: { author: 'agent', version: 1 },
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('write');
      expect(result.action!.payload.filePath).toBe('src/config.ts');
      expect(result.action!.payload.content).toBe('export const config = {}');
      expect((result.action!.payload.metadata as Record<string, unknown>).author).toBe('agent');
    });

    it('不含 JSON 块的纯文本响应应返回失败', () => {
      const response = 'I will fix the bug by reading the file and making changes.';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('JSON 中包含额外字段时仍应正确解析', () => {
      const response = JSON.stringify({
        action: 'command',
        command: 'npm test',
        thought: 'Running tests to verify the fix',
        confidence: 0.9,
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('command');
      expect(result.action!.payload.command).toBe('npm test');
      expect(result.action!.payload.thought).toBe('Running tests to verify the fix');
      expect(result.action!.payload.confidence).toBe(0.9);
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('应处理非常大的 JSON 响应', () => {
      const longContent = 'a'.repeat(100000);
      const response = JSON.stringify({
        action: 'write',
        filePath: 'src/large.ts',
        content: longContent,
      });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('write');
      expect(result.action!.payload.content).toBe(longContent);
    });

    it('JSON 中的 action 字段大小写应敏感', () => {
      const response = JSON.stringify({ Action: 'read', filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应处理 action 为 null 的情况', () => {
      const response = JSON.stringify({ action: null, filePath: 'src/app.ts' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应处理只有 action 字段无其他 payload 的 JSON', () => {
      const response = JSON.stringify({ action: 'finish' });

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('finish');
      expect(result.action!.payload).toEqual({});
    });

    it('应处理嵌套的 ``` 代码块', () => {
      const response = '```json\n' + JSON.stringify({
        action: 'read',
        filePath: 'src/nested.ts',
      }) + '\n```\n' + '```text\nSome other text\n```';

      const result = parseAction(response, taskId);

      expect(result.success).toBe(true);
      expect(result.action!.type).toBe('read');
      expect(result.action!.payload.filePath).toBe('src/nested.ts');
    });
  });
});