import { NextResponse } from 'next/server';
import { getMcpBaseUrl } from '@/lib/mcp/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const baseUrl = getMcpBaseUrl(req);

  return NextResponse.json(
    {
      resource: `${baseUrl}/api/mcp`,
      authorization_servers: [baseUrl],
      scopes_supported: ['mcp:read', 'mcp:write'],
      bearer_methods_supported: ['header'],
    },
    {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
    }
  );
}
