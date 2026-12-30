import type { Context } from "hono";
import { createHash } from "node:crypto";
import { one, type UserRow } from "./db.js";

export const SESSION_COOKIE = "bivon_session";
/** Cookie Secure só quando a instalação é pública em https (APP_URL). */
export const cookieSecure = (): string => ((process.env.APP_URL ?? "").startsWith("https://") ? "; Secure" : "");
export const sha = (v: string): string => createHash("sha256").update(v).digest("hex");
export const err = (c: Context, code: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503) =>
  c.json({ error: code }, status);
export const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
export async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  try {
    const body = (await c.req.json()) as unknown;
    return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const buckets = new Map<string, { count: number; resetAt: number }>();
/** IP do cliente: o que a Cloudflare informa; senão o salto mais à direita, escrito pelo nosso proxy. */
export function clientIp(c: Context): string {
  return c.req.header("cf-connecting-ip")?.trim()
    || c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim()
    || "local";
}
export function rateLimited(c: Context, bucket: string, limit: number, windowMs = 15 * 60_000): boolean {
  const key = `${bucket}:${clientIp(c)}`;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}
export function requireUser(c: Context): UserRow | null {
  const cookie = c.req.header("cookie") ?? "";
  const match = cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const token = match.slice(SESSION_COOKIE.length + 1);
  const session = one<{ user_id: number; expires_at: number }>(
    "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?", sha(token));
  if (!session || session.expires_at < Date.now()) return null;
  return one<UserRow>("SELECT * FROM users WHERE id = ?", session.user_id) ?? null;
}
export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}
export async function readImageField(
  form: FormData, field: string,
): Promise<{ bytes: Uint8Array | null; mime: string | null; invalid: boolean }> {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return { bytes: null, mime: null, invalid: false };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  return { bytes: mime ? bytes : null, mime, invalid: !mime };
}
export const publicUser = (u: UserRow) => ({ id: u.id, name: u.name, email: u.email, plan: u.plan });
