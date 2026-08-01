import { LLMMessage, LLMResponse } from './mockProvider';
import {
  createMockLLMProvider,
  MockLLMProvider,
  MockLLMProviderOptions,
  MockScenario,
  MockLLMCallRecord,
} from './mockProvider';
import {
  createOpenAIAdapter,
  OpenAIAdapter,
  OpenAIAdapterOptions,
} from './openaiAdapter';

export interface LLMProvider {
  chat(messages: LLMMessage[]): Promise<LLMResponse>;
}

export type ProviderType = 'mock' | 'openai';

export interface LLMProviderOptions {
  type: ProviderType;
  mock?: MockLLMProviderOptions;
  openai?: OpenAIAdapterOptions;
}

export function createLLMProvider(options: LLMProviderOptions): LLMProvider {
  switch (options.type) {
    case 'mock':
      return createMockLLMProvider(options.mock);
    case 'openai':
      return createOpenAIAdapter(options.openai);
    default: {
      const _exhaustive: never = options.type;
      throw new Error(`Unknown provider type: ${_exhaustive}`);
    }
  }
}

export {
  LLMMessage,
  LLMResponse,
  createMockLLMProvider,
  MockLLMProvider,
  MockLLMProviderOptions,
  MockScenario,
  MockLLMCallRecord,
  createOpenAIAdapter,
  OpenAIAdapter,
  OpenAIAdapterOptions,
};