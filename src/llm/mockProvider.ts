export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMResponse {
  role: 'assistant';
  content: string;
}

export interface MockScenario {
  name: string;
  match: (messages: LLMMessage[]) => boolean;
  response: string;
}

export interface MockLLMCallRecord {
  messages: LLMMessage[];
  response: LLMResponse;
}

export interface MockLLMProviderOptions {
  defaultResponse?: string;
  scenarios?: MockScenario[];
}

export interface MockLLMProvider {
  chat(messages: LLMMessage[]): Promise<LLMResponse>;
  addScenario(scenario: MockScenario): void;
  removeScenario(name: string): void;
  clearScenarios(): void;
  setDefaultResponse(response: string): void;
  setShouldError(shouldError: boolean, errorMessage?: string): void;
  getCallCount(): number;
  getCallHistory(): MockLLMCallRecord[];
  resetCallTracking(): void;
}

export function createMockLLMProvider(options?: MockLLMProviderOptions): MockLLMProvider {
  let defaultResponse = options?.defaultResponse ?? 'This is a mock LLM response.';
  const scenarios: MockScenario[] = options?.scenarios ?? [];
  let shouldError = false;
  let errorMessage = 'Mock LLM error';
  let callCount = 0;
  const callHistory: MockLLMCallRecord[] = [];

  async function chat(messages: LLMMessage[]): Promise<LLMResponse> {
    callCount++;

    if (shouldError) {
      throw new Error(errorMessage);
    }

    let responseContent = defaultResponse;

    for (const scenario of scenarios) {
      try {
        if (scenario.match(messages)) {
          responseContent = scenario.response;
          break;
        }
      } catch {
        continue;
      }
    }

    const response: LLMResponse = {
      role: 'assistant',
      content: responseContent,
    };

    callHistory.push({ messages, response });
    return response;
  }

  function addScenario(scenario: MockScenario): void {
    scenarios.push(scenario);
  }

  function removeScenario(name: string): void {
    const index = scenarios.findIndex((s) => s.name === name);
    if (index !== -1) {
      scenarios.splice(index, 1);
    }
  }

  function clearScenarios(): void {
    scenarios.length = 0;
  }

  function setDefaultResponse(response: string): void {
    defaultResponse = response;
  }

  function setShouldError(flag: boolean, msg?: string): void {
    shouldError = flag;
    if (msg !== undefined) {
      errorMessage = msg;
    }
  }

  function getCallCount(): number {
    return callCount;
  }

  function getCallHistory(): MockLLMCallRecord[] {
    return [...callHistory];
  }

  function resetCallTracking(): void {
    callCount = 0;
    callHistory.length = 0;
  }

  return {
    chat,
    addScenario,
    removeScenario,
    clearScenarios,
    setDefaultResponse,
    setShouldError,
    getCallCount,
    getCallHistory,
    resetCallTracking,
  };
}