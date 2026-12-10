import { registerSchema } from './auth.schema.js';
import type { PasswordHasher } from './password.js';
import type { UserRepository } from './user.repository.js';

export interface AdminInput {
  name: string;
  email: string;
  password: string;
}

const envNames: Record<string, string> = {
  name: 'ADMIN_NAME',
  email: 'ADMIN_EMAIL',
  password: 'ADMIN_PASSWORD',
};

/** Reads the admin account from ADMIN_* variables, applying the same rules as registration. */
export function parseAdminEnv(env: NodeJS.ProcessEnv): AdminInput {
  const result = registerSchema.safeParse({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
  });
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const field = String(issue.path[0]);
      return `  ${envNames[field] ?? field}: ${issue.message}`;
    });
    throw new Error(`Invalid admin seed configuration:\n${problems.join('\n')}`);
  }
  return result.data;
}

/**
 * Creates the admin account, or makes the existing account with that email the admin.
 * Either way the password is set from the input, so running it again is safe.
 */
export async function seedAdmin(
  deps: { users: UserRepository; hasher: PasswordHasher },
  admin: AdminInput,
): Promise<{ id: string; email: string }> {
  const passwordHash = await deps.hasher.hash(admin.password);
  const { id, email } = await deps.users.upsertAdmin({
    name: admin.name,
    email: admin.email,
    passwordHash,
  });
  return { id, email };
}
