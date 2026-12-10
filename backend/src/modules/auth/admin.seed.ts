import type { PasswordHasher } from './password.js';
import type { UserRepository } from './user.repository.js';

export interface AdminInput {
  name: string;
  email: string;
  password: string;
}

export function parseAdminEnv(_env: NodeJS.ProcessEnv): AdminInput {
  return { name: '', email: '', password: '' };
}

export function seedAdmin(
  _deps: { users: UserRepository; hasher: PasswordHasher },
  _admin: AdminInput,
): Promise<void> {
  return Promise.resolve();
}
