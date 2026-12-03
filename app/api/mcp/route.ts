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

function unauthorizedResponse(error: string, wwwAuthenticate: string) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: error,
      },
      id: null,
    },
    {
      status: 401,
      headers: corsHeaders({
        'WWW-Authenticate': wwwAuthenticate,
      }),
    }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

export async function POST(req: Request) {
  const requestId = crypto.randomUUID();

  // 1. Authenticate incoming remote MCP request
  const auth = await authenticateMcpRequest(req);
  if (!auth.authenticated) {
    return unauthorizedResponse(auth.error, auth.wwwAuthenticate);
  }

  // 2. Stateless Streamable HTTP transport with JSON responses for Vercel serverless reliability.
  // Note: Do NOT close server/transport in a finally block before Response body is read.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = createBitsBobsMcpServer(auth.actor, requestId);

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(req);

    // Materialize response body before closing server so stream/buffer is never truncated
    const bodyText = await response.text();
    await server.close().catch(() => {});

    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(corsHeaders())) {
      if (!headers.has(k)) headers.set(k, v);
    }

    return new NextResponse(bodyText || null, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (err: unknown) {
    await server.close().catch(() => {});
    console.error(`[MCP Endpoint] Error handling POST request ${requestId}:`, err);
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
  }
}

export async function GET(req: Request) {
  // Authenticate first so unauthenticated GET probes still receive OAuth WWW-Authenticate challenge
  const auth = await authenticateMcpRequest(req);
  if (!auth.authenticated) {
    return unauthorizedResponse(auth.error, auth.wwwAuthenticate);
  }

  // Per MCP Streamable HTTP specification: stateless servers that do not keep open
  // background server-initiated SSE streams MUST return 405 Method Not Allowed on GET.
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method Not Allowed: This stateless MCP server handles requests via POST.',
      },
      id: null,
    },
    {
      status: 405,
      headers: corsHeaders({
        Allow: 'POST, DELETE, OPTIONS',
      }),
    }
  );
}

export async function DELETE(req: Request) {
  const auth = await authenticateMcpRequest(req);
  if (!auth.authenticated) {
    return unauthorizedResponse(auth.error, auth.wwwAuthenticate);
  }

  // Stateless server has no persistent session state to tear down
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}
