import type { User } from '../../generated/prisma/client.js';
import type { PasswordHasher } from './password.js';
import type { UserRepository } from './user.repository.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

/** A user as the API may show it: never the password hash. */
export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

export interface AuthService {
  register(input: RegisterInput): Promise<PublicUser>;
}

export function createAuthService(deps: {
  users: UserRepository;
  hasher: PasswordHasher;
}): AuthService {
  const { users, hasher } = deps;
  return {
    async register({ name, email, password }) {
      const passwordHash = await hasher.hash(password);
      return toPublicUser(await users.create({ name, email, passwordHash }));
    },
  };
}

// An allow-list, so a column added to User later is not exposed by accident.
function toPublicUser({ id, name, email, role, createdAt }: User): PublicUser {
  return { id, name, email, role, createdAt };
}
