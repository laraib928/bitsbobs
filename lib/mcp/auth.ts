import 'server-only';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/server';

export type McpScope = 'mcp:read' | 'mcp:write';

export interface McpActor {
  id: string;
  email: string;
  role: 'admin';
  authMethod: 'oauth2' | 'api_key';
  scopes: McpScope[];
  clientId?: string;
}

export interface SignedTokenPayload {
  type: 'auth_code' | 'access' | 'refresh';
  sub: string;
  email: string;
  role: 'admin';
  scopes: McpScope[];
  clientId: string;
  redirectUri?: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  iat: number;
  exp: number;
}

/**
 * Resolves the public base URL dynamically from the incoming request or Vercel/env vars.
 * Automatically supports temporary *.vercel.app URLs, localhost, or custom domains.
 */
export function getMcpBaseUrl(req?: Request): string {
  if (req) {
    const forwardedHost = req.headers.get('x-forwarded-host');
    const host = forwardedHost || req.headers.get('host');
    const proto =
      req.headers.get('x-forwarded-proto') ||
      (host?.includes('localhost') || host?.startsWith('127.0.0.1') ? 'http' : 'https');
    if (host) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
    try {
      const url = new URL(req.url);
      return url.origin.replace(/\/+$/, '');
    } catch {
      // Fall through to env
    }
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '');
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function getOAuthSecret(): string {
  const secret = process.env.MCP_OAUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error('MCP_OAUTH_SECRET is missing or too short (minimum 32 characters).');
  }
  return secret;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs a stateless HMAC-SHA256 token (used for OAuth auth codes, access tokens, refresh tokens).
 */
export function signMcpToken(payload: Omit<SignedTokenPayload, 'iat' | 'exp'>, ttlSeconds: number): string {
  const secret = getOAuthSecret();
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SignedTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${header}.${body}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());
  return `${data}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 token and checks expiration and expected token type.
 */
export function verifyMcpToken(
  token: string,
  expectedType: SignedTokenPayload['type']
): SignedTokenPayload | null {
  try {
    const secret = getOAuthSecret();
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [header, body, sig] = parts;
    const data = `${header}.${body}`;
    const expectedSig = base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());

    if (!timingSafeEqualStr(sig, expectedSig)) {
      return null;
    }

    const parsed = JSON.parse(base64UrlDecode(body)) as SignedTokenPayload;
    const now = Math.floor(Date.now() / 1000);

    if (parsed.type !== expectedType) return null;
    if (!parsed.exp || parsed.exp < now) return null;
    if (parsed.role !== 'admin') return null;

    return parsed;
  } catch {
    return null;
  }
}

/**
 * Verifies PKCE S256 code_verifier against stored code_challenge.
 */
export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  const hash = crypto.createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
  return timingSafeEqualStr(hash, codeChallenge);
}

/**
 * Verifies that a user ID still has role = 'admin' in Supabase profiles.
 */
export async function verifySupabaseAdminProfile(userId: string): Promise<boolean> {
  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from('profiles')
      .select('role, status')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return false;
    return data.role === 'admin';
  } catch {
    return false;
  }
}

export type McpAuthResult =
  | { authenticated: true; actor: McpActor }
  | { authenticated: false; error: string; wwwAuthenticate: string };

/**
 * Authenticates an incoming Streamable HTTP MCP request via:
 * 1. OAuth 2.1 Bearer access token (signed JWT issued after Supabase Admin login)
 * 2. Static Bearer MCP_API_KEY (for CLI / automated testing / token-based connectors)
 */
export async function authenticateMcpRequest(req: Request): Promise<McpAuthResult> {
  const baseUrl = getMcpBaseUrl(req);
  const wwwAuthenticate = `Bearer realm="bitsnbobs-mcp", resource_metadata="${baseUrl}/.well-known/oauth-protected-resource"`;

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return {
      authenticated: false,
      error: 'Missing or invalid Authorization Bearer token.',
      wwwAuthenticate,
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      authenticated: false,
      error: 'Empty Bearer token.',
      wwwAuthenticate,
    };
  }

  // 1. Check static MCP_API_KEY if configured
  const configuredApiKey = process.env.MCP_API_KEY?.trim();
  if (configuredApiKey && timingSafeEqualStr(token, configuredApiKey)) {
    return {
      authenticated: true,
      actor: {
        id: 'mcp-api-key',
        email: 'admin-api-key@system.local',
        role: 'admin',
        authMethod: 'api_key',
        scopes: ['mcp:read', 'mcp:write'],
      },
    };
  }

  // 2. Check OAuth 2.1 signed access token
  const payload = verifyMcpToken(token, 'access');
  if (!payload) {
    return {
      authenticated: false,
      error: 'Invalid or expired MCP access token.',
      wwwAuthenticate,
    };
  }

  // Re-verify admin role in Supabase so revoked admins are blocked immediately
  const isStillAdmin = await verifySupabaseAdminProfile(payload.sub);
  if (!isStillAdmin) {
    return {
      authenticated: false,
      error: 'Admin privileges revoked or account not found.',
      wwwAuthenticate,
    };
  }

  return {
    authenticated: true,
    actor: {
      id: payload.sub,
      email: payload.email,
      role: 'admin',
      authMethod: 'oauth2',
      scopes: Array.isArray(payload.scopes) && payload.scopes.length > 0
        ? payload.scopes
        : ['mcp:read', 'mcp:write'],
      clientId: payload.clientId,
    },
  };
}
