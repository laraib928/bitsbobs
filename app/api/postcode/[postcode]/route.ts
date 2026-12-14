import { NextRequest, NextResponse } from 'next/server';
import { resolvePostcodeFields } from '@/lib/data/uk-county-map';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UK_POSTCODE_NORMALIZED_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 500;
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 30;

interface CachedPostcodePayload {
  postcode: string;
  city: string;
  county: string;
  country: string;
}

const postcodeCache = new Map<
  string,
  { expiresAt: number; data: CachedPostcodePayload }
>();

const rateLimitBuckets = new Map<
  string,
  { count: number; resetAt: number }
>();

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(ip);

  if (!bucket || now >= bucket.resetAt) {
    rateLimitBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX_REQUESTS;
}

function getCached(normalized: string): CachedPostcodePayload | null {
  const entry = postcodeCache.get(normalized);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    postcodeCache.delete(normalized);
    return null;
  }
  return entry.data;
}

function setCached(normalized: string, data: CachedPostcodePayload) {
  if (postcodeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = postcodeCache.keys().next().value;
    if (oldestKey) postcodeCache.delete(oldestKey);
  }
  postcodeCache.set(normalized, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: { postcode: string } }
) {
  const rawParam = decodeURIComponent(context.params?.postcode || '');
  const normalized = rawParam.trim().replace(/\s+/g, '').toUpperCase();

  if (!normalized) {
    return NextResponse.json(
      {
        success: false,
        error: 'Please enter a UK postcode.',
      },
      { status: 400 }
    );
  }

  if (!UK_POSTCODE_NORMALIZED_REGEX.test(normalized)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Invalid UK postcode format (e.g. SW1A 1AA).',
      },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Too many postcode lookups. Please wait a moment or enter city and county manually.',
      },
      { status: 429 }
    );
  }

  const cached = getCached(normalized);
  if (cached) {
    return NextResponse.json(
      {
        success: true,
        ...cached,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=600',
        },
      }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://api.postcodes.io/postcodes/${encodeURIComponent(normalized)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    );

    if (res.status === 404) {
      return NextResponse.json(
        {
          success: false,
          error: 'Postcode not found. Please check it or enter city and county manually.',
        },
        { status: 404 }
      );
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          success: false,
          error: 'Postcode lookup is temporarily unavailable. Please enter city and county manually.',
        },
        { status: 503 }
      );
    }

    const json = await res.json();
    const result = json?.result;
    if (json?.status !== 200 || !result) {
      return NextResponse.json(
        {
          success: false,
          error: 'Postcode not found. Please check it or enter city and county manually.',
        },
        { status: 404 }
      );
    }

    const resolved = resolvePostcodeFields(result, rawParam.trim().toUpperCase());
    const payload: CachedPostcodePayload = {
      postcode: resolved.postcode,
      city: resolved.city,
      county: resolved.county,
      country: resolved.country,
    };

    setCached(normalized, payload);

    return NextResponse.json(
      {
        success: true,
        ...payload,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=600',
        },
      }
    );
  } catch (err) {
    console.warn('[api/postcode] Lookup failed or timed out:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'Unable to reach postcode service. Please enter city and county manually.',
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
