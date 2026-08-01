import {
  createMockLLMProvider,
  MockLLMProvider,
  MockScenario,
  LLMMessage,
  LLMResponse,
} from '../src/llm/mockProvider';

describe('Task 20: Mock LLM Provider', () => {
  // ============================================================
  // MockLLMProvider 创建和初始化
  // ============================================================
  describe('MockLLMProvider 创建和初始化', () => {
    it('应该能创建 MockLLMProvider 实例', () => {
      const provider = createMockLLMProvider();
      expect(provider).toBeDefined();
      expect(typeof provider.chat).toBe('function');
    });

    it('应该能创建带默认响应的实例', () => {
      const provider = createMockLLMProvider({
        defaultResponse: '自定义默认响应',
      });
      expect(provider).toBeDefined();
    });

    it('每次调用 createMockLLMProvider 应创建独立实例', async () => {
      const provider1 = createMockLLMProvider();
      const provider2 = createMockLLMProvider();

      provider1.addScenario({
        name: 'test',
        match: () => true,
        response: 'scenario-response',
      });

      const result1 = await provider1.chat([{ role: 'user', content: 'hello' }]);
      const result2 = await provider2.chat([{ role: 'user', content: 'hello' }]);

      expect(result1.content).toBe('scenario-response');
      expect(result2.content).toBe('This is a mock LLM response.');
    });
  });

  // ============================================================
  // 基本 chat 功能
  // ============================================================
  describe('基本 chat 功能', () => {
    it('无场景时应返回默认响应', async () => {
      const provider = createMockLLMProvider();
      const response = await provider.chat([
        { role: 'user', content: 'fix this bug' },
      ]);
      expect(response).toBeDefined();
      expect(response.content).toBe('This is a mock LLM response.');
      expect(response.role).toBe('assistant');
    });

    it('应返回 LLMResponse 格式的响应', async () => {
      const provider = createMockLLMProvider();
      const response = await provider.chat([
        { role: 'system', content: 'You are a coding agent.' },
        { role: 'user', content: 'fix the bug' },
      ]);
      expect(response).toHaveProperty('content');
      expect(response).toHaveProperty('role');
      expect(response.role).toBe('assistant');
      expect(typeof response.content).toBe('string');
    });

    it('应处理只有 system 消息的情况', async () => {
      const provider = createMockLLMProvider();
      const response = await provider.chat([
        { role: 'system', content: 'You are a coding agent.' },
      ]);
      expect(response.role).toBe('assistant');
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('应处理空消息数组', async () => {
      const provider = createMockLLMProvider();
      const response = await provider.chat([]);
      expect(response.content).toBe('This is a mock LLM response.');
    });
  });

  // ============================================================
  // 场景管理
  // ============================================================
  describe('场景管理', () => {
    it('addScenario 应能添加场景并匹配', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'greeting',
        match: (messages: LLMMessage[]) => messages.some((m) => m.content.includes('hello')),
        response: 'Hello! How can I help you?',
      });

      const response = await provider.chat([
        { role: 'user', content: 'hello world' },
      ]);

      expect(response.content).toBe('Hello! How can I help you?');
    });

    it('未匹配任何场景时应返回默认响应', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'specific',
        match: (messages: LLMMessage[]) => messages.some((m) => m.content.includes('specific')),
        response: 'specific response',
      });

      const response = await provider.chat([
        { role: 'user', content: 'other content' },
      ]);

      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('多个场景应按添加顺序匹配（第一个匹配获胜）', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'first',
        match: () => true,
        response: 'first response',
      });
      provider.addScenario({
        name: 'second',
        match: () => true,
        response: 'second response',
      });

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response.content).toBe('first response');
    });

    it('removeScenario 应移除指定场景', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'removable',
        match: () => true,
        response: 'should be removed',
      });

      provider.removeScenario('removable');

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('removeScenario 不存在的场景不应报错', () => {
      const provider = createMockLLMProvider();
      expect(() => provider.removeScenario('nonexistent')).not.toThrow();
    });

    it('clearScenarios 应清空所有场景', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 's1',
        match: () => true,
        response: 'scenario 1',
      });
      provider.addScenario({
        name: 's2',
        match: () => true,
        response: 'scenario 2',
      });

      provider.clearScenarios();

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });
  });

  // ============================================================
  // 确定性行为
  // ============================================================
  describe('确定性行为', () => {
    it('相同输入应返回相同输出', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'fix-bug',
        match: (messages: LLMMessage[]) =>
          messages.some((m) => m.content.includes('fix the bug')),
        response: 'I will fix the bug by editing the file.',
      });

      const messages: LLMMessage[] = [
        { role: 'user', content: 'fix the bug in src/app.ts' },
      ];

      const response1 = await provider.chat(messages);
      const response2 = await provider.chat(messages);
      const response3 = await provider.chat(messages);

      expect(response1.content).toBe(response2.content);
      expect(response2.content).toBe(response3.content);
    });

    it('多次调用无场景的相同输入应返回相同默认响应', async () => {
      const provider = createMockLLMProvider();
      const messages: LLMMessage[] = [
        { role: 'user', content: 'some query' },
      ];

      const responses = await Promise.all([
        provider.chat(messages),
        provider.chat(messages),
        provider.chat(messages),
      ]);

      const contents = responses.map((r: LLMResponse) => r.content);
      expect(new Set(contents).size).toBe(1);
    });

    it('setDefaultResponse 后的默认响应应是确定的', async () => {
      const provider = createMockLLMProvider();
      provider.setDefaultResponse('custom default');

      const r1 = await provider.chat([{ role: 'user', content: 'a' }]);
      const r2 = await provider.chat([{ role: 'user', content: 'b' }]);

      expect(r1.content).toBe('custom default');
      expect(r2.content).toBe('custom default');
    });
  });

  // ============================================================
  // 错误模拟
  // ============================================================
  describe('错误模拟', () => {
    it('setShouldError(true) 后 chat 应抛出错误', async () => {
      const provider = createMockLLMProvider();
      provider.setShouldError(true, '模拟的 LLM 错误');

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('模拟的 LLM 错误');
    });

    it('setShouldError(false) 后应恢复正常', async () => {
      const provider = createMockLLMProvider();
      provider.setShouldError(true, '错误');

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('错误');

      provider.setShouldError(false);

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('setShouldError 不传 message 时应使用默认错误消息', async () => {
      const provider = createMockLLMProvider();
      provider.setShouldError(true);

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Mock LLM error');
    });

    it('错误模式下场景仍应被忽略（直接抛出错误）', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'test',
        match: () => true,
        response: 'should not reach',
      });
      provider.setShouldError(true);

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Mock LLM error');
    });
  });

  // ============================================================
  // 调用跟踪
  // ============================================================
  describe('调用跟踪', () => {
    it('getCallCount 应返回 0 初始值', () => {
      const provider = createMockLLMProvider();
      expect(provider.getCallCount()).toBe(0);
    });

    it('每次 chat 调用后 getCallCount 应递增', async () => {
      const provider = createMockLLMProvider();

      await provider.chat([{ role: 'user', content: '1' }]);
      expect(provider.getCallCount()).toBe(1);

      await provider.chat([{ role: 'user', content: '2' }]);
      expect(provider.getCallCount()).toBe(2);

      await provider.chat([{ role: 'user', content: '3' }]);
      expect(provider.getCallCount()).toBe(3);
    });

    it('getCallHistory 应返回初始空数组', () => {
      const provider = createMockLLMProvider();
      expect(provider.getCallHistory()).toEqual([]);
    });

    it('getCallHistory 应返回所有调用记录', async () => {
      const provider = createMockLLMProvider();

      const messages1: LLMMessage[] = [{ role: 'user', content: 'msg1' }];
      const messages2: LLMMessage[] = [
        { role: 'system', content: 'system' },
        { role: 'user', content: 'msg2' },
      ];

      await provider.chat(messages1);
      await provider.chat(messages2);

      const history = provider.getCallHistory();
      expect(history.length).toBe(2);
      expect(history[0].messages).toEqual(messages1);
      expect(history[0].response.content).toBeDefined();
      expect(history[1].messages).toEqual(messages2);
      expect(history[1].response.content).toBeDefined();
    });

    it('resetCallTracking 应重置计数和历史', async () => {
      const provider = createMockLLMProvider();
      await provider.chat([{ role: 'user', content: 'test' }]);

      expect(provider.getCallCount()).toBe(1);
      expect(provider.getCallHistory().length).toBe(1);

      provider.resetCallTracking();

      expect(provider.getCallCount()).toBe(0);
      expect(provider.getCallHistory()).toEqual([]);
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('应处理非常长的消息内容', async () => {
      const provider = createMockLLMProvider();
      const longContent = 'a'.repeat(10000);
      const response = await provider.chat([
        { role: 'user', content: longContent },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('应处理大量消息', async () => {
      const provider = createMockLLMProvider();
      const messages: LLMMessage[] = Array.from({ length: 100 }, (_, i) => ({
        role: i % 2 === 0 ? 'user' : 'assistant' as const,
        content: `message ${i}`,
      }));

      const response = await provider.chat(messages);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('match 函数应收到完整的消息列表', async () => {
      const provider = createMockLLMProvider();
      let capturedMessages: LLMMessage[] = [];

      provider.addScenario({
        name: 'capture',
        match: (messages: LLMMessage[]) => {
          capturedMessages = messages;
          return true;
        },
        response: 'captured',
      });

      const messages: LLMMessage[] = [
        { role: 'system', content: 'system prompt' },
        { role: 'user', content: 'user query' },
      ];

      await provider.chat(messages);
      expect(capturedMessages).toEqual(messages);
    });

    it('match 抛出异常时应表现为不匹配', async () => {
      const provider = createMockLLMProvider();
      provider.addScenario({
        name: 'broken',
        match: () => {
          throw new Error('match error');
        },
        response: 'should not reach',
      });

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });
  });
});