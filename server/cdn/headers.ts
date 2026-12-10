import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export interface CdnPolicy {
  /** Browser cache duration in seconds */
  maxAge: number;
  /** Shared CDN edge cache duration in seconds */
  sMaxAge: number;
  /** Stale-while-revalidate window at CDN edge in seconds */
  staleWhileRevalidate: number;
  /** Surrogate tag for targeted CDN purges */
  cacheTag?: string;
}

export function computeWeakEtag(payload: string): string {
  const hash = crypto.createHash('sha1').update(payload).digest('base64url').slice(0, 16);
  return `W/"${hash}"`;
}

export function buildCdnHeaders(
  policy: CdnPolicy,
  etag: string,
  cacheLayer: 'redis' | 'memory' | 'origin'
): Record<string, string> {
  const cacheControl = `public, max-age=${policy.maxAge}, s-maxage=${policy.sMaxAge}, stale-while-revalidate=${policy.staleWhileRevalidate}`;
  const cdnCacheControl = `public, max-age=${policy.sMaxAge}, stale-while-revalidate=${policy.staleWhileRevalidate}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    'CDN-Cache-Control': cdnCacheControl,
    'Surrogate-Control': `max-age=${policy.sMaxAge}, stale-while-revalidate=${policy.staleWhileRevalidate}`,
    Vary: 'Accept-Encoding',
    ETag: etag,
    'X-Zapline-Cache': cacheLayer.toUpperCase(),
  };

  if (policy.cacheTag) {
    headers['Cache-Tag'] = policy.cacheTag;
  }
  return headers;
}

export function createCdnJsonResponse(
  req: NextRequest | null,
  body: unknown,
  policy: CdnPolicy,
  cacheLayer: 'redis' | 'memory' | 'origin'
): NextResponse {
  const serialized = JSON.stringify(body);
  const etag = computeWeakEtag(serialized);
  const headers = buildCdnHeaders(policy, etag, cacheLayer);

  const ifNoneMatch = req?.headers.get('if-none-match');
  if (ifNoneMatch && ifNoneMatch.trim() === etag) {
    return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(serialized, { status: 200, headers });
}
