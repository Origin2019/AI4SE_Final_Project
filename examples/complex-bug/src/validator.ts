import { CreateUserInput } from './types';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+[a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$/;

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
}