import { LLMProvider, LLMMessage, LLMResponse } from '../llm';

const SIMPLE_BUG_ACTIONS = [
  JSON.stringify({ action: 'read', filePath: 'src/calculator.ts' }),
  JSON.stringify({
    action: 'write',
    filePath: 'src/calculator.ts',
    content: `function add(a, b) {
  return a + b;
}
function subtract(a, b) { return a - b; }
function multiply(a, b) { return a * b; }
function divide(a, b) {
  if (b === 0) throw new Error('除数不能为零');
  return a / b;
}
module.exports = { add, subtract, multiply, divide };`,
  }),
  JSON.stringify({
    action: 'write',
    filePath: 'package.json',
    content: '{"name":"simple-bug","scripts":{"test":"node test.js"}}',
  }),
  JSON.stringify({ action: 'command', command: 'npm install --no-audit --no-fund' }),
  JSON.stringify({ action: 'test' }),
];

const COMPLEX_BUG_ACTIONS = [
  JSON.stringify({ action: 'read', filePath: 'src/service.ts' }),
  JSON.stringify({
    action: 'write',
    filePath: 'src/service.ts',
    content: `import { User, CreateUserInput } from './types';
import { validateUserInput } from './validator';

let nextId = 1;
const users: User[] = [];

export function createUser(input: CreateUserInput): User {
  const errors = validateUserInput(input);
  if (errors.length > 0) {
    throw new Error(\`验证失败: \${errors.join(', ')}\`);
  }

  const user: User = {
    id: nextId++,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    status: input.status || 'active',
    createdAt: new Date(),
  };

  users.push(user);
  return user;
}

export function getUserById(id: number): User | undefined {
  return users.find((u) => u.id === id);
}

export function getAllUsers(): User[] {
  return [...users];
}

export function getActiveUsers(): User[] {
  return users.filter((u) => u.status === 'active');
}

export function getUsersSortedByName(): User[] {
  return [...users].sort((a, b) => a.name.localeCompare(b.name));
}

export function deleteUser(id: number): boolean {
  const index = users.findIndex((u) => u.id === id);
  if (index === -1) {
    return false;
  }
  users.splice(index, 1);
  return true;
}

export function updateUserStatus(id: number, status: User['status']): User | undefined {
  const user = users.find((u) => u.id === id);
  if (!user) {
    return undefined;
  }
  user.status = status;
  return user;
}

export function resetUsers(): void {
  users.length = 0;
  nextId = 1;
}`,
  }),
  JSON.stringify({
    action: 'write',
    filePath: 'src/validator.ts',
    content: `import { CreateUserInput } from './types';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]*\\.[a-zA-Z]{2,}$/;

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email);
}

export function validateUserInput(input: CreateUserInput): string[] {
  const errors: string[] = [];

  if (!input.name || input.name.trim().length === 0) {
    errors.push('用户名不能为空');
  }

  if (input.name && input.name.trim().length < 2) {
    errors.push('用户名至少需要 2 个字符');
  }

  if (!input.email || input.email.trim().length === 0) {
    errors.push('邮箱不能为空');
  } else if (!validateEmail(input.email)) {
    errors.push('邮箱格式无效');
  }

  return errors;
}`,
  }),
  JSON.stringify({
    action: 'write',
    filePath: 'package.json',
    content: '{"name":"complex-bug","scripts":{"test":"node test.js"}}',
  }),
  JSON.stringify({ action: 'command', command: 'npm install --no-audit --no-fund' }),
  JSON.stringify({ action: 'test' }),
];

export function createDemoMockLLM(projectId: string): LLMProvider {
  let callCount = 0;
  const actions = projectId === 'complex-bug' ? COMPLEX_BUG_ACTIONS : SIMPLE_BUG_ACTIONS;

  return {
    async chat(_messages: LLMMessage[]): Promise<LLMResponse> {
      const action = actions[callCount];
      callCount++;
      if (action) {
        return { role: 'assistant', content: action };
      }
      return { role: 'assistant', content: JSON.stringify({ action: 'finish', reason: 'all steps completed' }) };
    },
  };
}