# anvl-session-verify

Verify [ANVL](https://anvl.site) SIWS session cookies in any Node.js server framework.

Zero external dependencies — pure Node.js `crypto`. Compatible with Express, Fastify, Hono, Elysia, and any framework that exposes the raw `Cookie` header.

## Install

```bash
npm install anvl-session-verify
```

## Usage

### Express

```ts
import express from "express";
import { anvlSessionMiddleware, anvlRequireTier } from "anvl-session-verify";

const app = express();
const SECRET = process.env.ANVL_SESSION_SECRET!;

// Attach session to req.anvlSession (null if unauthenticated)
app.use(anvlSessionMiddleware({ secret: SECRET }));

app.get("/me", (req, res) => {
  if (!req.anvlSession) return res.status(401).json({ error: "Not authenticated" });
  res.json({ wallet: req.anvlSession.wallet, tier: req.anvlSession.tier });
});

// Protect a route — auto-rejects below required tier
app.get("/smith-only",
  anvlRequireTier({ secret: SECRET, tier: "smith" }),
  (req, res) => res.json({ ok: true })
);
```

### Fastify

```ts
import Fastify from "fastify";
import { anvlFastifyHook } from "anvl-session-verify";

const app = Fastify();

app.addHook("preHandler", anvlFastifyHook({
  secret:      process.env.ANVL_SESSION_SECRET!,
  requireTier: "smith", // optional — omit to just attach session
}));

app.get("/protected", async (req) => {
  return { wallet: req.anvlSession?.wallet };
});
```

### Hono

```ts
import { Hono } from "hono";
import { anvlHonoMiddleware, AnvlSessionPayload } from "anvl-session-verify";

const app = new Hono();

app.use("*", anvlHonoMiddleware({ secret: process.env.ANVL_SESSION_SECRET! }));

app.get("/me", (c) => {
  const session = c.get("anvlSession") as AnvlSessionPayload | null;
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ wallet: session.wallet, tier: session.tier });
});
```

### Vanilla Node.js

```ts
import http from "http";
import { getAnvlSession } from "anvl-session-verify";

http.createServer((req, res) => {
  const session = getAnvlSession(req, process.env.ANVL_SESSION_SECRET!);
  if (!session) {
    res.writeHead(401);
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }
  res.writeHead(200);
  res.end(JSON.stringify({ wallet: session.wallet }));
}).listen(3000);
```

## API

### `verifyAnvlSession(cookieValue, secret)`

Core verification function. Returns `AnvlSessionPayload | null`.

### `extractCookie(cookieHeader)`

Extracts the `anvl_session` value from a raw `Cookie` header string.

### `meetsRequirement(session, requiredTier)`

Returns `true` if the session's tier is >= the required tier.

```ts
meetsRequirement(session, "smith")   // true if smith or legend
meetsRequirement(session, "legend")  // true only if legend
```

### `AnvlSessionPayload`

```ts
interface AnvlSessionPayload {
  wallet:    string;    // Solana public key (base58)
  tier:      AnvlTier; // "free" | "smith" | "legend"
  balance:   number;   // $ANVL balance at time of sign-in
  expiresAt: number;   // Unix timestamp (ms)
  issuedAt:  number;   // Unix timestamp (ms)
}
```

## Important

- `ANVL_SESSION_SECRET` must be **identical** to the one used in your ANVL deployment
- Sessions expire after 7 days (set by ANVL server)
- Balance is **cached at sign-in time** — refresh session to get updated balance

## License

MIT
