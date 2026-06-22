/**
 * anvl-session-verify — adapters.ts
 * Ready-to-use middleware for Express, Fastify, Hono, and vanilla http.IncomingMessage.
 */
import { verifyAnvlSession, extractCookie, meetsRequirement, AnvlSessionPayload, AnvlTier } from "./core";

// ── Express ───────────────────────────────────────────────────────────────
type ExpressReq = { headers: Record<string, string | string[] | undefined>; anvlSession?: AnvlSessionPayload | null };
type ExpressRes = { status: (n: number) => ExpressRes; json: (b: unknown) => void };
type NextFn     = () => void;

/**
 * Express middleware — attaches `req.anvlSession` (null if not authenticated).
 *
 * @example
 * app.use(anvlSessionMiddleware({ secret: process.env.ANVL_SESSION_SECRET! }));
 * app.get("/protected", (req, res) => {
 *   if (!req.anvlSession) return res.status(401).json({ error: "Unauthorized" });
 *   res.json({ wallet: req.anvlSession.wallet });
 * });
 */
export function anvlSessionMiddleware(opts: { secret: string }) {
  return function (req: ExpressReq, _res: ExpressRes, next: NextFn) {
    const cookie = extractCookie(req.headers["cookie"] as string | undefined);
    req.anvlSession = cookie ? verifyAnvlSession(cookie, opts.secret) : null;
    next();
  };
}

/**
 * Express middleware — rejects requests that don't meet the required tier.
 */
export function anvlRequireTier(opts: { secret: string; tier: AnvlTier }) {
  return function (req: ExpressReq, res: ExpressRes, next: NextFn) {
    const cookie  = extractCookie(req.headers["cookie"] as string | undefined);
    const session = cookie ? verifyAnvlSession(cookie, opts.secret) : null;
    if (!session) return res.status(401).json({ error: "Not authenticated" });
    if (!meetsRequirement(session, opts.tier)) {
      return res.status(403).json({ error: `Requires ${opts.tier} tier`, current: session.tier });
    }
    req.anvlSession = session;
    next();
  };
}

// ── Fastify ───────────────────────────────────────────────────────────────
type FastifyReq = { headers: Record<string, string | string[] | undefined>; anvlSession?: AnvlSessionPayload | null };
type FastifyRep = { status: (n: number) => FastifyRep; send: (b: unknown) => void };

/**
 * Fastify preHandler hook for session verification.
 *
 * @example
 * fastify.addHook("preHandler", anvlFastifyHook({ secret: process.env.ANVL_SESSION_SECRET! }));
 */
export function anvlFastifyHook(opts: { secret: string; requireTier?: AnvlTier }) {
  return async function (req: FastifyReq, reply: FastifyRep): Promise<void> {
    const cookie  = extractCookie(req.headers["cookie"] as string | undefined);
    const session = cookie ? verifyAnvlSession(cookie, opts.secret) : null;
    req.anvlSession = session;

    if (opts.requireTier) {
      if (!session) { reply.status(401).send({ error: "Not authenticated" }); return; }
      if (!meetsRequirement(session, opts.requireTier)) {
        reply.status(403).send({ error: `Requires ${opts.requireTier} tier`, current: session.tier });
        return;
      }
    }
  };
}

// ── Hono ──────────────────────────────────────────────────────────────────
type HonoCtx = {
  req:  { header: (k: string) => string | undefined };
  set:  (k: string, v: unknown) => void;
  get:  (k: string) => unknown;
  json: (b: unknown, s?: number) => unknown;
};
type HonoNext = () => Promise<unknown>;

/**
 * Hono middleware for ANVL session verification.
 *
 * @example
 * app.use("*", anvlHonoMiddleware({ secret: process.env.ANVL_SESSION_SECRET! }));
 * app.get("/protected", (c) => {
 *   const session = c.get("anvlSession") as AnvlSessionPayload | null;
 *   if (!session) return c.json({ error: "Unauthorized" }, 401);
 *   return c.json({ wallet: session.wallet });
 * });
 */
export function anvlHonoMiddleware(opts: { secret: string; requireTier?: AnvlTier }) {
  return async function (c: HonoCtx, next: HonoNext): Promise<unknown> {
    const cookie  = extractCookie(c.req.header("cookie"));
    const session = cookie ? verifyAnvlSession(cookie, opts.secret) : null;
    c.set("anvlSession", session);

    if (opts.requireTier) {
      if (!session) return c.json({ error: "Not authenticated" }, 401);
      if (!meetsRequirement(session, opts.requireTier)) {
        return c.json({ error: `Requires ${opts.requireTier} tier`, current: session.tier }, 403);
      }
    }

    return next();
  };
}

// ── Vanilla Node.js ────────────────────────────────────────────────────────
import type { IncomingMessage } from "http";

/**
 * Parse ANVL session from a raw Node.js IncomingMessage.
 * Works with any framework that exposes the raw `req` object.
 */
export function getAnvlSession(
  req: Pick<IncomingMessage, "headers">,
  secret: string
): AnvlSessionPayload | null {
  const cookie = extractCookie(req.headers["cookie"]);
  return cookie ? verifyAnvlSession(cookie, secret) : null;
}
