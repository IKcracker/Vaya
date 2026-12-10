const LOOPBACK_HOST = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i;

function toUrl(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

/** True for addresses that only work on the machine itself (localhost and friends). */
export function isLoopbackUrl(url: URL) {
  return LOOPBACK_HOST.test(url.hostname);
}

/**
 * The site's public address, used for links that leave the server: payment checkout and
 * return pages, password-reset emails, metadata and the sitemap.
 *
 * On a Vercel deployment a localhost value (easily copied over from a local .env) is
 * skipped in favour of the deployment's own domain, because phones, email recipients and
 * PayFast can't reach localhost.
 */
export function getSiteUrl() {
  const deployed = Boolean(process.env.VERCEL_ENV);
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const url = toUrl(candidate);
    if (!url || (deployed && isLoopbackUrl(url))) continue;
    return url;
  }

  return new URL("http://localhost:3000");
}
