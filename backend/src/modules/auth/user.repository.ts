import type { PrismaClient, User } from '../../generated/prisma/client.js';

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  create(user: NewUser): Promise<User>;
}

export function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    create: (user) => prisma.user.create({ data: user }),
  };
}
