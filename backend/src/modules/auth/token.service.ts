import { type JWTPayload, SignJWT, errors, jwtVerify } from 'jose';
import { z } from 'zod';
import { Role } from '../../generated/prisma/client.js';
import type { Clock } from '../../shared/clock.js';
import { UnauthorizedError } from '../../shared/errors.js';

export interface TokenClaims {
  userId: string;
  role: Role;
}

export interface TokenService {
  sign(claims: TokenClaims): Promise<string>;
  /** Returns the claims of a valid token; throws UnauthorizedError TOKEN_EXPIRED or INVALID_TOKEN. */
  verify(token: string): Promise<TokenClaims>;
}

const claimsSchema = z.object({ sub: z.uuid(), role: z.enum(Role) });

const invalidToken = () =>
  new UnauthorizedError('INVALID_TOKEN', 'Your session is invalid. Please log in again.');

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

    async verify(token) {
      let payload: JWTPayload;
      try {
        // Only HS256 is accepted, so unsigned (alg "none") or other-algorithm tokens fail here.
        ({ payload } = await jwtVerify(token, key, {
          algorithms: ['HS256'],
          currentDate: clock.now(),
          requiredClaims: ['exp'],
        }));
      } catch (error) {
        if (error instanceof errors.JWTExpired) {
          throw new UnauthorizedError(
            'TOKEN_EXPIRED',
            'Your session has expired. Please log in again.',
          );
        }
        if (error instanceof errors.JOSEError) throw invalidToken();
        throw error;
      }

      const claims = claimsSchema.safeParse(payload);
      if (!claims.success) throw invalidToken();
      return { userId: claims.data.sub, role: claims.data.role };
    },
  };
}
