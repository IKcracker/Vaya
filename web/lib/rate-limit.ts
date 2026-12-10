/**
 * A small fixed-window limit per caller IP, kept in memory. Each server instance counts on its own,
 * so this only stops a single client hammering an endpoint; spending caps belong with the provider
 * (for Google, the daily quotas in the Cloud console).
 */
const windows = new Map<string, { count: number; resetAt: number }>();

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** True when the caller may go ahead; false once they used up `limit` calls in the current window. */
export function allowRequest(request: Request, bucket: string, limit: number, windowMs = 60_000) {
  const now = Date.now();
  const key = `${bucket}:${clientIp(request)}`;
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    if (windows.size > 5_000) {
      for (const [entry, value] of windows) {
        if (value.resetAt <= now) windows.delete(entry);
      }
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  current.count += 1;
  return current.count <= limit;
}
