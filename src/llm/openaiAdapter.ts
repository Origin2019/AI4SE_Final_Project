import { LLMMessage, LLMResponse } from './mockProvider';

type FetchFn = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  }
) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}>;

export interface OpenAIAdapterOptions {
  apiKey?: string;
  baseURL?: string;
  model?: string;
  timeout?: number;
  fetchFn?: FetchFn;
}

export interface OpenAIAdapter {
  chat(messages: LLMMessage[]): Promise<LLMResponse>;
  getModel(): string;
  setModel(model: string): void;
}

export function createOpenAIAdapter(options?: OpenAIAdapterOptions): OpenAIAdapter {
  const apiKey = options?.apiKey ?? process.env.OPENAI_API_KEY ?? '';
  const baseURL = options?.baseURL ?? 'https://api.openai.com/v1';
  let model = options?.model ?? 'gpt-4';
  const timeout = options?.timeout ?? 30000;
  const fetchFn: FetchFn = options?.fetchFn ?? ((globalThis as Record<string, unknown>).fetch as FetchFn);

  async function chat(messages: LLMMessage[]): Promise<LLMResponse> {
    if (!apiKey) {
      throw new Error('API key is required. Set OPENAI_API_KEY environment variable or pass apiKey in options.');
    }

    const body = JSON.stringify({
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetchFn(`${baseURL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        if (response.status === 401) {
          throw new Error(`Authentication failed: Invalid API key (status ${response.status})`);
        }
        if (response.status === 429) {
          throw new Error(`Rate limit exceeded (status ${response.status})`);
        }
        throw new Error(`OpenAI API error (status ${response.status}): ${errorBody}`);
      }

      const data = await response.json();
      const dataObj = data as Record<string, unknown>;

      if (!dataObj.choices || !Array.isArray(dataObj.choices) || dataObj.choices.length === 0) {
        throw new Error('OpenAI API returned empty choices');
      }

      const firstChoice = dataObj.choices[0] as Record<string, unknown>;
      const message = firstChoice.message as Record<string, unknown> | undefined;

      if (!message || typeof message.content !== 'string') {
        throw new Error('OpenAI API returned invalid response format');
      }

      return {
        role: 'assistant',
        content: message.content,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timed out after ${timeout}ms`);
      }
      throw error;
    }
  }

  function getModel(): string {
    return model;
  }

  function setModel(newModel: string): void {
    model = newModel;
  }

  return {
    chat,
    getModel,
    setModel,
  };
}