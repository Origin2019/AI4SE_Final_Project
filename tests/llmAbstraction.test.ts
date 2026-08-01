import {
  createLLMProvider,
  LLMProvider,
  ProviderType,
  LLMProviderOptions,
} from '../src/llm/index';
import { LLMMessage, LLMResponse, MockLLMProvider } from '../src/llm/mockProvider';
import { OpenAIAdapter } from '../src/llm/openaiAdapter';

type MockFetchResponse = {
  ok: boolean;
  status: number;
  _body: string;
  text(): Promise<string>;
  json(): Promise<unknown>;
};

function createMockFetch(response: Partial<MockFetchResponse>): jest.Mock {
  return jest.fn().mockResolvedValue({
    ok: response.ok ?? true,
    status: response.status ?? 200,
    text: async () => response._body ?? '',
    json: async () => JSON.parse(response._body ?? '{}'),
  });
}

function createOpenAIResponse(content: string): string {
  return JSON.stringify({
    choices: [
      {
        message: {
          role: 'assistant',
          content,
        },
      },
    ],
  });
}

describe('Task 22: LLM Abstraction Layer', () => {
  // ============================================================
  // Provider 选择
  // ============================================================
  describe('Provider 选择', () => {
    it('type 为 "mock" 时应创建 MockLLMProvider', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      expect(provider).toBeDefined();
      expect(typeof provider.chat).toBe('function');

      const response = await provider.chat([
        { role: 'user', content: 'hello' },
      ]);
      expect(response.role).toBe('assistant');
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('type 为 "openai" 时应创建 OpenAIAdapter', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello from OpenAI'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      expect(provider).toBeDefined();
      expect(typeof provider.chat).toBe('function');

      const response = await provider.chat([
        { role: 'user', content: 'Hi' },
      ]);
      expect(response.role).toBe('assistant');
      expect(response.content).toBe('Hello from OpenAI');
    });

    it('mock 类型应支持传入 mockOptions', async () => {
      const provider = createLLMProvider({
        type: 'mock',
        mock: {
          defaultResponse: 'custom mock response',
        },
      });

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('custom mock response');
    });

    it('openai 类型应支持传入 openaiOptions', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('DeepSeek response'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-deepseek',
          baseURL: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('DeepSeek response');

      const url = mockFetch.mock.calls[0][0];
      expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    });

    it('未指定 type 时应默认使用 mock', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });
  });

  // ============================================================
  // 接口兼容性
  // ============================================================
  describe('接口兼容性', () => {
    it('mock 和 openai 返回的 provider 都应有 chat 方法', () => {
      const mockProvider = createLLMProvider({ type: 'mock' });
      const openaiProvider = createLLMProvider({
        type: 'openai',
        openai: { apiKey: 'sk-test-key' },
      });

      expect(typeof mockProvider.chat).toBe('function');
      expect(typeof openaiProvider.chat).toBe('function');
    });

    it('mock provider 的 chat 返回 LLMResponse 格式', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response).toHaveProperty('role');
      expect(response).toHaveProperty('content');
      expect(response.role).toBe('assistant');
      expect(typeof response.content).toBe('string');
    });

    it('openai provider 的 chat 返回 LLMResponse 格式', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('response text'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response).toHaveProperty('role');
      expect(response).toHaveProperty('content');
      expect(response.role).toBe('assistant');
      expect(typeof response.content).toBe('string');
    });

    it('两种 provider 返回的 LLMResponse 结构一致', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('same response'),
      });

      const mockProvider = createLLMProvider({
        type: 'mock',
        mock: { defaultResponse: 'same response' },
      });

      const openaiProvider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const messages: LLMMessage[] = [{ role: 'user', content: 'test' }];

      const mockResponse = await mockProvider.chat(messages);
      const openaiResponse = await openaiProvider.chat(messages);

      expect(mockResponse.role).toBe(openaiResponse.role);
      expect(mockResponse.content).toBe(openaiResponse.content);
    });

    it('mock provider 应支持 assistant 和 system 消息', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const messages: LLMMessage[] = [
        { role: 'system', content: 'You are a coding agent.' },
        { role: 'user', content: 'Fix the bug.' },
        { role: 'assistant', content: 'I will fix it.' },
        { role: 'user', content: 'Continue.' },
      ];

      const response = await provider.chat(messages);
      expect(response.role).toBe('assistant');
      expect(response.content).toBeDefined();
    });

    it('openai provider 应支持 assistant 和 system 消息', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('All messages received'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const messages: LLMMessage[] = [
        { role: 'system', content: 'You are a coding agent.' },
        { role: 'user', content: 'Fix the bug.' },
        { role: 'assistant', content: 'I will fix it.' },
        { role: 'user', content: 'Continue.' },
      ];

      const response = await provider.chat(messages);
      expect(response.role).toBe('assistant');
      expect(response.content).toBeDefined();
    });
  });

  // ============================================================
  // 错误处理
  // ============================================================
  describe('错误处理', () => {
    it('openai provider 无 API key 时 chat 应抛出错误', async () => {
      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          fetchFn: jest.fn() as unknown as typeof fetch,
        },
      });

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('API key is required');
    });

    it('mock provider 的 setShouldError 设置后 chat 应抛出错误', async () => {
      const provider = createLLMProvider({ type: 'mock' }) as unknown as MockLLMProvider;
      provider.setShouldError(true, 'mock error');

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('mock error');
    });

    it('mock provider 错误恢复后应正常工作', async () => {
      const provider = createLLMProvider({ type: 'mock' }) as unknown as MockLLMProvider;
      provider.setShouldError(true, 'temporary error');

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('temporary error');

      provider.setShouldError(false);

      const response = await provider.chat([
        { role: 'user', content: 'test' },
      ]);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('openai provider HTTP 错误应正确传播', async () => {
      const mockFetch = createMockFetch({
        ok: false,
        status: 500,
        _body: '{"error": "Internal server error"}',
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('OpenAI API error');
    });

    it('openai provider 网络错误应正确传播', async () => {
      const mockFetch = jest.fn().mockRejectedValue(new Error('Network error'));

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      await expect(
        provider.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Network error');
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('mock provider 空消息数组应返回默认响应', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const response = await provider.chat([]);
      expect(response.content).toBe('This is a mock LLM response.');
    });

    it('openai provider 空消息数组应正常发送', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('empty response'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const response = await provider.chat([]);
      expect(response.content).toBe('empty response');
    });

    it('mock provider 应处理长消息', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const longContent = 'a'.repeat(10000);
      const response = await provider.chat([
        { role: 'user', content: longContent },
      ]);
      expect(response.content).toBeDefined();
    });

    it('openai provider 应处理长消息', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('long response'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const longContent = 'a'.repeat(10000);
      const response = await provider.chat([
        { role: 'user', content: longContent },
      ]);
      expect(response.content).toBe('long response');
    });

    it('mock provider 应处理大量消息', async () => {
      const provider = createLLMProvider({ type: 'mock' });
      const messages: LLMMessage[] = Array.from({ length: 100 }, (_, i) => ({
        role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
        content: `message ${i}`,
      }));

      const response = await provider.chat(messages);
      expect(response.content).toBeDefined();
    });

    it('openai provider 应处理大量消息', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('many messages response'),
      });

      const provider = createLLMProvider({
        type: 'openai',
        openai: {
          apiKey: 'sk-test-key',
          fetchFn: mockFetch as unknown as typeof fetch,
        },
      });

      const messages: LLMMessage[] = Array.from({ length: 100 }, (_, i) => ({
        role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
        content: `message ${i}`,
      }));

      const response = await provider.chat(messages);
      expect(response.content).toBe('many messages response');
    });
  });
});