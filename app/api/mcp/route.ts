import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { authenticateMcpRequest } from '@/lib/mcp/auth';
import { createBitsBobsMcpServer } from '@/lib/mcp/server';
import { sanitizeMcpError } from '@/lib/mcp/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function corsHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, mcp-protocol-version',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
    ...extra,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

async function handleMcpHttp(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID();

  // 1. Authenticate incoming remote MCP request
  const auth = await authenticateMcpRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: auth.error,
        },
        id: null,
      },
      {
        status: 401,
        headers: corsHeaders({
          'WWW-Authenticate': auth.wwwAuthenticate,
        }),
      }
    );
  }

  // 2. Stateless Streamable HTTP transport per request (Vercel-compatible)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const server = createBitsBobsMcpServer(auth.actor, requestId);

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(req);

    // Attach CORS headers to the SDK response
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(corsHeaders())) {
      if (!headers.has(k)) headers.set(k, v);
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (err: unknown) {
    console.error(`[MCP Endpoint] Error handling request ${requestId}:`, err);
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: sanitizeMcpError(err),
        },
        id: null,
      },
      {
        status: 500,
        headers: corsHeaders(),
      }
    );
  } finally {
    await server.close().catch(() => {});
  }
}

export async function POST(req: Request) {
  return handleMcpHttp(req);
}

export async function GET(req: Request) {
  return handleMcpHttp(req);
}

export async function DELETE(req: Request) {
  return handleMcpHttp(req);
}
