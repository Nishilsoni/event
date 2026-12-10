import { describe, expect, it } from 'vitest';
import { parseAdminEnv } from '../../../src/modules/auth/admin.seed.js';

const validEnv = {
  ADMIN_NAME: 'Ada Admin',
  ADMIN_EMAIL: '  Admin@Example.com ',
  ADMIN_PASSWORD: 'admin-password',
};

describe('parseAdminEnv', () => {
  it('reads the admin from the environment, normalising the email like registration does', () => {
    expect(parseAdminEnv(validEnv)).toEqual({
      name: 'Ada Admin',
      email: 'admin@example.com',
      password: 'admin-password',
    });
  });

  it('fails fast, naming every missing variable', () => {
    expect(() => parseAdminEnv({})).toThrow(
      /ADMIN_NAME: is required[\s\S]*ADMIN_EMAIL: is required[\s\S]*ADMIN_PASSWORD: is required/,
    );
  });

  it('applies the registration rules', () => {
    expect(() =>
      parseAdminEnv({ ...validEnv, ADMIN_EMAIL: 'not-an-email', ADMIN_PASSWORD: 'short' }),
    ).toThrow(
      /ADMIN_EMAIL: must be a valid email address[\s\S]*ADMIN_PASSWORD: must be at least 8/,
    );
  });
});
