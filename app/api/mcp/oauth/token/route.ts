import { NextResponse } from 'next/server';
import {
  signMcpToken,
  verifyMcpToken,
  verifyPkceS256,
  verifySupabaseAdminProfile,
} from '@/lib/mcp/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    {
      status,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

async function parseTokenBody(req: Request): Promise<Record<string, string>> {
  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = (await req.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json || {})) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
    return out;
  }

  const rawText = await req.text();
  const params = new URLSearchParams(rawText);
  const out: Record<string, string> = {};
  for (const [k, v] of Array.from(params.entries())) {
    out[k] = v;
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const body = await parseTokenBody(req);
    const grantType = body.grant_type;

    if (grantType === 'authorization_code') {
      const { code, redirect_uri, client_id, code_verifier } = body;
      if (!code || !code_verifier) {
        return oauthError('invalid_request', 'Missing code or code_verifier.');
      }

      const payload = verifyMcpToken(code, 'auth_code');
      if (!payload) {
        return oauthError('invalid_grant', 'Invalid or expired authorization code.');
      }

      if (client_id && payload.clientId !== client_id) {
        return oauthError('invalid_grant', 'client_id mismatch.');
      }

      if (redirect_uri && payload.redirectUri !== redirect_uri) {
        return oauthError('invalid_grant', 'redirect_uri mismatch.');
      }

      if (!payload.codeChallenge || !verifyPkceS256(code_verifier, payload.codeChallenge)) {
        return oauthError('invalid_grant', 'PKCE code_verifier verification failed.');
      }

      const accessToken = signMcpToken(
        {
          type: 'access',
          sub: payload.sub,
          email: payload.email,
          role: 'admin',
          scopes: payload.scopes,
          clientId: payload.clientId,
        },
        3600
      );

      const refreshToken = signMcpToken(
        {
          type: 'refresh',
          sub: payload.sub,
          email: payload.email,
          role: 'admin',
          scopes: payload.scopes,
          clientId: payload.clientId,
        },
        60 * 60 * 24 * 30
      );

      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: refreshToken,
          scope: payload.scopes.join(' '),
        },
        {
          status: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    if (grantType === 'refresh_token') {
      const { refresh_token, client_id } = body;
      if (!refresh_token) {
        return oauthError('invalid_request', 'Missing refresh_token.');
      }

      const payload = verifyMcpToken(refresh_token, 'refresh');
      if (!payload) {
        return oauthError('invalid_grant', 'Invalid or expired refresh_token.');
      }

      if (client_id && payload.clientId !== client_id) {
        return oauthError('invalid_grant', 'client_id mismatch.');
      }

      const isStillAdmin = await verifySupabaseAdminProfile(payload.sub);
      if (!isStillAdmin) {
        return oauthError('invalid_grant', 'Admin account is no longer authorized.', 403);
      }

      const accessToken = signMcpToken(
        {
          type: 'access',
          sub: payload.sub,
          email: payload.email,
          role: 'admin',
          scopes: payload.scopes,
          clientId: payload.clientId,
        },
        3600
      );

      const newRefreshToken = signMcpToken(
        {
          type: 'refresh',
          sub: payload.sub,
          email: payload.email,
          role: 'admin',
          scopes: payload.scopes,
          clientId: payload.clientId,
        },
        60 * 60 * 24 * 30
      );

      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: newRefreshToken,
          scope: payload.scopes.join(' '),
        },
        {
          status: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    return oauthError('unsupported_grant_type', `Unsupported grant_type: ${grantType || 'none'}`);
  } catch {
    return oauthError('server_error', 'Failed to process OAuth token request.', 500);
  }
}
