import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const registerSchema = z.object({
  client_name: z.string().trim().min(1).max(120).optional().default('Claude MCP Client'),
  redirect_uris: z
    .array(z.string().url())
    .min(1, 'At least one redirect_uri is required')
    .max(10),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
  scope: z.string().optional(),
  token_endpoint_auth_method: z.string().optional(),
});

function isAllowedRedirectUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'invalid_client_metadata',
          error_description: parsed.error.issues.map((i) => i.message).join(', '),
        },
        { status: 400 }
      );
    }

    const invalidUri = parsed.data.redirect_uris.find((u) => !isAllowedRedirectUri(u));
    if (invalidUri) {
      return NextResponse.json(
        {
          error: 'invalid_redirect_uri',
          error_description: `Redirect URI must use HTTPS (or localhost for development): ${invalidUri}`,
        },
        { status: 400 }
      );
    }

    const clientId = `mcp_client_${crypto.randomBytes(16).toString('hex')}`;

    return NextResponse.json(
      {
        client_id: clientId,
        client_name: parsed.data.client_name,
        redirect_uris: parsed.data.redirect_uris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: parsed.data.scope || 'mcp:read mcp:write',
        client_id_issued_at: Math.floor(Date.now() / 1000),
      },
      {
        status: 201,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Invalid JSON request body' },
      { status: 400 }
    );
  }
}
