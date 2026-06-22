/**
 * anvl-session-verify — core.ts
 * Pure Node.js crypto — zero external dependencies.
 * Mirrors ANVL's lib/auth/session.ts exactly so cookies are compatible.
 */
import crypto from "crypto";

export type AnvlTier = "free" | "smith" | "legend";

export interface AnvlSessionPayload {
  wallet:    string;
  tier:      AnvlTier;
  balance:   number;
  expiresAt: number;
  issuedAt:  number;
}

const COOKIE_NAME = "anvl_session";
const SEP         = ".";

function hmac(secret: string, data: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

/**
 * Verify an ANVL session cookie value.
 *
 * @param cookieValue  Raw cookie value (the string after `anvl_session=`)
 * @param secret       ANVL_SESSION_SECRET from env (must match the server)
 * @returns Parsed session payload, or null if invalid/expired/tampered
 */
export function verifyAnvlSession(
  cookieValue: string,
  secret: string
): AnvlSessionPayload | null {
  if (!cookieValue || !secret) return null;

  try {
    const lastDot = cookieValue.lastIndexOf(SEP);
    if (lastDot === -1) return null;

    const payload = cookieValue.slice(0, lastDot);
    const sig     = cookieValue.slice(lastDot + 1);

    // Constant-time signature comparison
    const expected = hmac(secret, payload);
    if (expected.length !== sig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AnvlSessionPayload;

    // Check expiry
    if (data.expiresAt < Date.now()) return null;

    // Validate required fields
    if (!data.wallet || !data.tier || typeof data.balance !== "number") return null;

    return data;
  } catch {
    return null;
  }
}

/**
 * Extract session cookie from a raw `Cookie` header string.
 */
export function extractCookie(cookieHeader: string | undefined | null): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(COOKIE_NAME + "="));
  return match ? match.slice(COOKIE_NAME.length + 1) : null;
}

/**
 * Tier rank for comparison.
 */
export const TIER_RANK: Record<AnvlTier, number> = { free: 0, smith: 1, legend: 2 };

export function meetsRequirement(session: AnvlSessionPayload, required: AnvlTier): boolean {
  return TIER_RANK[session.tier] >= TIER_RANK[required];
}
