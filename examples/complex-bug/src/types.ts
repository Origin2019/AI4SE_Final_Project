export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface User {
  id: number;
  name: string;
  email: string;
  status: UserStatus;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  status?: UserStatus;
}