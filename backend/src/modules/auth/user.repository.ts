import type { PrismaClient, User } from '../../generated/prisma/client.js';
import { ConflictError } from '../../shared/errors.js';
import { isUniqueViolation } from '../../shared/prisma.js';

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  /** Throws ConflictError EMAIL_TAKEN if the email is already registered. */
  create(user: NewUser): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
}

export function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    async create(user) {
      try {
        return await prisma.user.create({ data: user });
      } catch (error) {
        // The unique index decides, so two simultaneous registrations cannot both succeed.
        if (isUniqueViolation(error)) {
          throw new ConflictError('EMAIL_TAKEN', 'An account with this email already exists.');
        }
        throw error;
      }
    },

    findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
  };
}
