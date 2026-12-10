import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/config/env.js';

const validEnv = {
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/app',
  JWT_SECRET: 'a'.repeat(32),
};

describe('loadConfig', () => {
  it('reads a valid environment, defaulting the token lifetime to one hour', () => {
    expect(loadConfig(validEnv)).toEqual({
      port: 4000,
      databaseUrl: 'postgresql://user:pass@localhost:5432/app',
      jwt: { secret: 'a'.repeat(32), expiresInSeconds: 3600 },
    });
  });

  it('uses JWT_EXPIRES_IN_SECONDS when set', () => {
    expect(loadConfig({ ...validEnv, JWT_EXPIRES_IN_SECONDS: '900' }).jwt.expiresInSeconds).toBe(
      900,
    );
  });

  it('fails fast, naming every missing variable', () => {
    expect(() => loadConfig({})).toThrow(
      /PORT: is required[\s\S]*DATABASE_URL: is required[\s\S]*JWT_SECRET: is required/,
    );
  });

  it.each(['', '   ', 'abc', '0', '65536', '40.5'])('rejects PORT=%j', (port) => {
    expect(() => loadConfig({ ...validEnv, PORT: port })).toThrow(/PORT/);
  });

  it.each(['not-a-url', 'mysql://user:pass@localhost/app'])('rejects DATABASE_URL=%j', (url) => {
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: url })).toThrow(/DATABASE_URL/);
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: 'a'.repeat(31) })).toThrow(
      /JWT_SECRET: must be at least 32 characters/,
    );
  });

  it.each(['0', '-5', '1.5', 'abc'])('rejects JWT_EXPIRES_IN_SECONDS=%j', (value) => {
    expect(() => loadConfig({ ...validEnv, JWT_EXPIRES_IN_SECONDS: value })).toThrow(
      /JWT_EXPIRES_IN_SECONDS/,
    );
  });
});
