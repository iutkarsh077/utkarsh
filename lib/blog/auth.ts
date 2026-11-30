import { createHash, timingSafeEqual } from "node:crypto";

/** Minimum length for BLOG_API_KEY so a weak key can't be brute-forced. */
export const BLOG_API_KEY_MIN_LENGTH = 32;

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Check `Authorization: Bearer <key>` (or `x-blog-api-key: <key>`) against
 * BLOG_API_KEY. Hashing first makes the comparison constant-time regardless
 * of the provided key's length.
 */
export function isAuthorizedBlogWriter(headers: Headers, configuredKey = process.env.BLOG_API_KEY): boolean {
  if (!configuredKey || configuredKey.length < BLOG_API_KEY_MIN_LENGTH) return false;

  const authorization = headers.get("authorization") ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice("bearer ".length).trim()
    : "";
  const provided = bearer || headers.get("x-blog-api-key")?.trim() || "";
  if (!provided) return false;

  return timingSafeEqual(digest(provided), digest(configuredKey));
}
