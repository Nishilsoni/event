import type { Request } from 'express';

/** A request whose body has already passed validateBody with the matching schema. */
export type ValidatedRequest<Body> = Request<Record<string, string>, unknown, Body>;

/** A request whose query has already passed validateQuery with the matching schema. */
export type ValidatedQueryRequest<Query> = Request<Record<string, string>, unknown, unknown, Query>;
