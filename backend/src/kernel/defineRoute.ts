import type { AuthUser } from "@milk/shared";
import type { Request, RequestHandler, Response } from "express";
import type { z } from "zod";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";
import { parseWith } from "../middlewares/validate.js";
import { ApiError } from "./ApiError.js";
import { sendResult, type RouteResult } from "./ApiResponse.js";
import { runIdempotent } from "./idempotency.js";
import type { Access } from "./permissions.js";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export interface RouteContext<P, Q, B, U> {
  params: P;
  query: Q;
  body: B;
  user: U;
  req: Request;
  res: Response;
}

/** A finished route, ready to mount. Handlers include auth, permission checks and validation. */
export interface RouteDefinition {
  method: HttpMethod;
  path: string;
  access: Access | "public";
  summary: string;
  handlers: RequestHandler[];
}

type Parser<T> = (req: Request) => T;

interface BuilderState<P, Q, B, U> {
  method: HttpMethod;
  path: string;
  access: Access | "public";
  summary: string;
  middleware: RequestHandler[];
  parseParams: Parser<P>;
  parseQuery: Parser<Q>;
  parseBody: Parser<B>;
  resolveUser: Parser<U>;
}

class RouteBuilder<P, Q, B, U> {
  constructor(private readonly state: BuilderState<P, Q, B, U>) {}

  /** Validates URL params; failures are 400. */
  params<S extends z.ZodType>(schema: S): RouteBuilder<z.output<S>, Q, B, U> {
    return new RouteBuilder({ ...this.state, parseParams: (req) => parseWith(schema, req.params, "params") });
  }

  /** Validates the query string; failures are 422 with field errors. */
  query<S extends z.ZodType>(schema: S): RouteBuilder<P, z.output<S>, B, U> {
    return new RouteBuilder({ ...this.state, parseQuery: (req) => parseWith(schema, req.query, "query") });
  }

  /** Validates the JSON body; failures are 422 with field errors. */
  body<S extends z.ZodType>(schema: S): RouteBuilder<P, Q, z.output<S>, U> {
    return new RouteBuilder({ ...this.state, parseBody: (req) => parseWith(schema, req.body ?? {}, "body") });
  }

  /** Extra middleware (for example a rate limiter) that runs before validation. */
  use(...middleware: RequestHandler[]): RouteBuilder<P, Q, B, U> {
    return new RouteBuilder({ ...this.state, middleware: [...this.state.middleware, ...middleware] });
  }

  describe(summary: string): RouteBuilder<P, Q, B, U> {
    return new RouteBuilder({ ...this.state, summary });
  }

  /** Finishes the route. Return a RouteResult, or nothing if the handler wrote the response itself. */
  handle(handler: (ctx: RouteContext<P, Q, B, U>) => RouteResult | void | Promise<RouteResult | void>): RouteDefinition {
    const { state } = this;
    const guards: RequestHandler[] = [];
    if (state.access !== "public") {
      guards.push(authenticate);
      guards.push(authorize(state.access));
    }
    const run: RequestHandler = async (req, res) => {
      const ctx: RouteContext<P, Q, B, U> = {
        params: state.parseParams(req),
        query: state.parseQuery(req),
        body: state.parseBody(req),
        user: state.resolveUser(req),
        req,
        res,
      };
      // Signed-in POSTs honour an Idempotency-Key header, so a retried save never happens twice.
      const result = state.method === "post" && req.user
        ? await runIdempotent(req, res, req.user.id, () => Promise.resolve(handler(ctx)))
        : await handler(ctx);
      if (result) sendResult(res, result);
    };
    return {
      method: state.method,
      path: state.path,
      access: state.access,
      summary: state.summary,
      handlers: [...guards, ...state.middleware, run],
    };
  }
}

const noInput = (): undefined => undefined;

function requireUser(req: Request): AuthUser {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
}

/** A protected route: the user is signed in and has the access permission(s). */
export function defineRoute(method: HttpMethod, path: string, access: Access) {
  return new RouteBuilder<undefined, undefined, undefined, AuthUser>({
    method, path, access, summary: "", middleware: [],
    parseParams: noInput, parseQuery: noInput, parseBody: noInput, resolveUser: requireUser,
  });
}

/** A public route: no sign-in required; user is set only if a valid token was sent by an upstream step. */
export function definePublicRoute(method: HttpMethod, path: string) {
  return new RouteBuilder<undefined, undefined, undefined, AuthUser | undefined>({
    method, path, access: "public", summary: "", middleware: [],
    parseParams: noInput, parseQuery: noInput, parseBody: noInput, resolveUser: (req) => req.user,
  });
}
