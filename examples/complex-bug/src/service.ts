import { User, CreateUserInput } from './types';
import { validateUserInput } from './validator';

let nextId = 1;
const users: User[] = [];

export function createUser(input: CreateUserInput): User {
  const errors = validateUserInput(input);
  if (errors.length > 0) {
    throw new Error(`验证失败: ${errors.join(', ')}`);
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
  return users.filter((u) => u.status !== 'inactive'); // BUG: 应该只过滤 active 状态
}

export function getUsersSortedByName(): User[] {
  return [...users].sort((a, b) => b.name.localeCompare(a.name)); // BUG: 应该是 a.name.localeCompare(b.name)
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
}