import { describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../../../src/modules/auth/auth.service.js';
import type { PasswordHasher } from '../../../src/modules/auth/password.js';
import type { TokenService } from '../../../src/modules/auth/token.service.js';
import type { UserRepository } from '../../../src/modules/auth/user.repository.js';

describe('AuthService.login with an unknown email', () => {
  it('still compares a password hash, so timing does not reveal which emails exist', async () => {
    const verify = vi.fn<PasswordHasher['verify']>().mockResolvedValue(false);
    const service = createAuthService({
      users: {
        create: vi.fn<UserRepository['create']>(),
        findByEmail: vi.fn<UserRepository['findByEmail']>().mockResolvedValue(null),
        upsertAdmin: vi.fn<UserRepository['upsertAdmin']>(),
      },
      hasher: { hash: vi.fn<PasswordHasher['hash']>().mockResolvedValue('$2b$04$dummy'), verify },
      tokens: { sign: vi.fn<TokenService['sign']>(), verify: vi.fn<TokenService['verify']>() },
    });

    await expect(
      service.login({ email: 'nobody@example.com', password: 'whatever' }),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(verify).toHaveBeenCalledOnce();
  });
});
