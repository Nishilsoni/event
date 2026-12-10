import { SignJWT } from 'jose';
import type { Role } from '../../generated/prisma/client.js';
import type { Clock } from '../../shared/clock.js';

export interface TokenClaims {
  userId: string;
  role: Role;
}

export interface TokenService {
  sign(claims: TokenClaims): Promise<string>;
  verify(token: string): Promise<TokenClaims>;
}

export function createTokenService(options: {
  secret: string;
  expiresInSeconds: number;
  clock: Clock;
}): TokenService {
  const { expiresInSeconds, clock } = options;
  const key = new TextEncoder().encode(options.secret);

  return {
    sign({ userId, role }) {
      const issuedAt = Math.floor(clock.now().getTime() / 1000);
      return new SignJWT({ role })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + expiresInSeconds)
        .sign(key);
    },

    verify() {
      return Promise.reject(new Error('Not implemented'));
    },
  };
}
