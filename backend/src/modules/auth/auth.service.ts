import type { User } from '../../generated/prisma/client.js';
import { UnauthorizedError } from '../../shared/errors.js';
import type { PasswordHasher } from './password.js';
import type { TokenService } from './token.service.js';
import type { UserRepository } from './user.repository.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

/** A user as the API may show it: never the password hash. */
export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

export interface AuthService {
  register(input: RegisterInput): Promise<PublicUser>;
  login(input: LoginInput): Promise<{ token: string; user: PublicUser }>;
}

export function createAuthService(deps: {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}): AuthService {
  const { users, hasher, tokens } = deps;

  // Checked when the email is unknown, so that failure costs a bcrypt comparison like a wrong password.
  let decoyHash: Promise<string> | undefined;
  const getDecoyHash = () => (decoyHash ??= hasher.hash('decoy password, never a real one'));

  return {
    async register({ name, email, password }) {
      const passwordHash = await hasher.hash(password);
      return toPublicUser(await users.create({ name, email, passwordHash }));
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      const matches = await hasher.verify(password, user?.passwordHash ?? (await getDecoyHash()));
      if (!user || !matches) {
        // One message for both cases, so the response does not reveal which emails exist.
        throw new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const token = await tokens.sign({ userId: user.id, role: user.role });
      return { token, user: toPublicUser(user) };
    },
  };
}

// An allow-list, so a column added to User later is not exposed by accident.
function toPublicUser({ id, name, email, role, createdAt }: User): PublicUser {
  return { id, name, email, role, createdAt };
}
