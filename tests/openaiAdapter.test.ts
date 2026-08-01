import {
  createOpenAIAdapter,
  OpenAIAdapter,
  OpenAIAdapterOptions,
} from '../src/llm/openaiAdapter';
import { LLMMessage, LLMResponse } from '../src/llm/mockProvider';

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

describe('Task 21: OpenAI-Compatible LLM Adapter', () => {
  // ============================================================
  // 创建和初始化
  // ============================================================
  describe('创建和初始化', () => {
    it('应该能创建 OpenAIAdapter 实例', () => {
      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
      });
      expect(adapter).toBeDefined();
      expect(typeof adapter.chat).toBe('function');
      expect(typeof adapter.getModel).toBe('function');
      expect(typeof adapter.setModel).toBe('function');
    });

    it('默认模型应为 gpt-4', () => {
      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
      });
      expect(adapter.getModel()).toBe('gpt-4');
    });

    it('应支持自定义模型', () => {
      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        model: 'gpt-3.5-turbo',
      });
      expect(adapter.getModel()).toBe('gpt-3.5-turbo');
    });

    it('setModel 应更新模型', () => {
      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
      });
      adapter.setModel('deepseek-chat');
      expect(adapter.getModel()).toBe('deepseek-chat');
    });
  });

  // ============================================================
  // API 调用格式化
  // ============================================================
  describe('API 调用格式化', () => {
    it('应使用正确的默认 baseURL', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'Hi' }]);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const url = mockFetch.mock.calls[0][0];
      expect(url).toBe('https://api.openai.com/v1/chat/completions');
    });

    it('应支持自定义 baseURL', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        baseURL: 'https://api.deepseek.com/v1',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'Hi' }]);

      const url = mockFetch.mock.calls[0][0];
      expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    });

    it('应设置正确的 HTTP 方法和请求头', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'Hi' }]);

      const init = mockFetch.mock.calls[0][1];
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(init.headers['Authorization']).toBe('Bearer sk-test-key');
    });

    it('请求体应包含 model 和 messages', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        model: 'gpt-4',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const messages: LLMMessage[] = [
        { role: 'system', content: 'You are a coding agent.' },
        { role: 'user', content: 'Fix the bug.' },
      ];

      await adapter.chat(messages);

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.model).toBe('gpt-4');
      expect(body.messages).toEqual([
        { role: 'system', content: 'You are a coding agent.' },
        { role: 'user', content: 'Fix the bug.' },
      ]);
    });

    it('应支持 assistant 角色的消息', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const messages: LLMMessage[] = [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi there!' },
        { role: 'user', content: 'How are you?' },
      ];

      await adapter.chat(messages);

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.messages.length).toBe(3);
      expect(body.messages[1].role).toBe('assistant');
    });

    it('setModel 后应使用新模型', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        model: 'gpt-4',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      adapter.setModel('gpt-4-turbo');
      await adapter.chat([{ role: 'user', content: 'Hi' }]);

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.model).toBe('gpt-4-turbo');
    });
  });

  // ============================================================
  // 响应解析
  // ============================================================
  describe('响应解析', () => {
    it('应正确解析 OpenAI 响应格式', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('I fixed the bug.'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const response = await adapter.chat([
        { role: 'user', content: 'Fix the bug.' },
      ]);

      expect(response).toEqual({
        role: 'assistant',
        content: 'I fixed the bug.',
      });
    });

    it('应返回 LLMResponse 格式（含 role 和 content）', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Some response'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const response = await adapter.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response).toHaveProperty('role');
      expect(response).toHaveProperty('content');
      expect(response.role).toBe('assistant');
      expect(typeof response.content).toBe('string');
    });

    it('应处理多 choices 返回（取第一个）', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({
          choices: [
            { message: { role: 'assistant', content: 'first' } },
            { message: { role: 'assistant', content: 'second' } },
          ],
        }),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const response = await adapter.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response.content).toBe('first');
    });

    it('应处理空字符串响应', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse(''),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const response = await adapter.chat([
        { role: 'user', content: 'test' },
      ]);

      expect(response.content).toBe('');
    });
  });

  // ============================================================
  // 错误处理
  // ============================================================
  describe('错误处理', () => {
    it('无 API key 时应抛出错误', async () => {
      const adapter = createOpenAIAdapter({
        fetchFn: jest.fn() as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('API key is required');
    });

    it('空字符串 API key 时应抛出错误', async () => {
      const adapter = createOpenAIAdapter({
        apiKey: '',
        fetchFn: jest.fn() as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('API key is required');
    });

    it('fetch 网络错误时应抛出', async () => {
      const mockFetch = jest.fn().mockRejectedValue(new Error('Network error'));

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Network error');
    });

    it('HTTP 401 应抛出认证错误', async () => {
      const mockFetch = createMockFetch({
        ok: false,
        status: 401,
        _body: '{"error": "Invalid API key"}',
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-invalid-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Authentication failed');
    });

    it('HTTP 429 应抛出速率限制错误', async () => {
      const mockFetch = createMockFetch({
        ok: false,
        status: 429,
        _body: '{"error": "Rate limit exceeded"}',
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('Rate limit exceeded');
    });

    it('HTTP 500 应抛出 API 错误', async () => {
      const mockFetch = createMockFetch({
        ok: false,
        status: 500,
        _body: '{"error": "Internal server error"}',
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('OpenAI API error');
    });

    it('HTTP 错误响应中应包含状态码', async () => {
      const mockFetch = createMockFetch({
        ok: false,
        status: 503,
        _body: 'Service Unavailable',
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow(/503/);
    });

    it('响应无 choices 时应抛出错误', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({ choices: [] }),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('empty choices');
    });

    it('响应无 choices 字段时应抛出错误', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({}),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('empty choices');
    });

    it('响应 content 为 null 时应抛出错误', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({
          choices: [{ message: { role: 'assistant', content: null } }],
        }),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('invalid response format');
    });

    it('响应 content 为数字时应抛出错误', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({
          choices: [{ message: { role: 'assistant', content: 123 } }],
        }),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('invalid response format');
    });

    it('响应缺少 message 字段时应抛出错误', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: JSON.stringify({
          choices: [{ index: 0 }],
        }),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('invalid response format');
    });

    it('响应 JSON 格式错误时应抛出', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: 'not valid json',
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow();
    });

    it('timeout 后应抛出超时错误', async () => {
      jest.useFakeTimers();

      const mockFetch = jest.fn().mockImplementation((_url: string, init?: { signal?: AbortSignal }) => {
        return new Promise((_resolve, reject) => {
          if (init?.signal) {
            init.signal.addEventListener('abort', () => {
              const error = new Error('The operation was aborted');
              error.name = 'AbortError';
              reject(error);
            });
          }
        });
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        timeout: 50,
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const chatPromise = adapter.chat([{ role: 'user', content: 'test' }]);

      jest.advanceTimersByTime(100);

      await expect(chatPromise).rejects.toThrow('timed out');

      jest.useRealTimers();
    });
  });

  // ============================================================
  // 认证
  // ============================================================
  describe('认证', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
      delete process.env.OPENAI_API_KEY;
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('应使用 options 中的 apiKey', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-from-options',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'test' }]);

      const init = mockFetch.mock.calls[0][1];
      expect(init.headers['Authorization']).toBe('Bearer sk-from-options');
    });

    it('options 中无 apiKey 时应回退到环境变量', async () => {
      process.env.OPENAI_API_KEY = 'sk-from-env';

      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'test' }]);

      const init = mockFetch.mock.calls[0][1];
      expect(init.headers['Authorization']).toBe('Bearer sk-from-env');
    });

    it('options apiKey 应优先于环境变量', async () => {
      process.env.OPENAI_API_KEY = 'sk-from-env';

      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Hello'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-from-options',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await adapter.chat([{ role: 'user', content: 'test' }]);

      const init = mockFetch.mock.calls[0][1];
      expect(init.headers['Authorization']).toBe('Bearer sk-from-options');
    });

    it('无 apiKey（options 和 env 都无）时应抛出错误', async () => {
      delete process.env.OPENAI_API_KEY;

      const adapter = createOpenAIAdapter({
        fetchFn: jest.fn() as unknown as typeof fetch,
      });

      await expect(
        adapter.chat([{ role: 'user', content: 'test' }])
      ).rejects.toThrow('API key is required');
    });
  });

  // ============================================================
  // 边界条件
  // ============================================================
  describe('边界条件', () => {
    it('应处理空消息数组', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('No messages provided'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const response = await adapter.chat([]);
      expect(response.content).toBe('No messages provided');
    });

    it('应处理非常长的消息内容', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Long response'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const longContent = 'a'.repeat(10000);
      const response = await adapter.chat([
        { role: 'user', content: longContent },
      ]);

      expect(response.content).toBe('Long response');
    });

    it('应处理大量消息', async () => {
      const mockFetch = createMockFetch({
        ok: true,
        status: 200,
        _body: createOpenAIResponse('Response'),
      });

      const adapter = createOpenAIAdapter({
        apiKey: 'sk-test-key',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      const messages: LLMMessage[] = Array.from({ length: 100 }, (_, i) => ({
        role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
        content: `message ${i}`,
      }));

      const response = await adapter.chat(messages);
      expect(response.content).toBe('Response');
    });
  });
});