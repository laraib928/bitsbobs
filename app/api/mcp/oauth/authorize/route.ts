import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/server';
import { signMcpToken, type McpScope } from '@/lib/mcp/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function renderAuthorizeHtml(params: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string;
  scope: string;
  error?: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Authorize Claude AI Access | Bits 'N' Bobs Admin</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #F4F5FA;
      color: #100D22;
      display: flex;
      min-height: 100vh;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #FFFFFF;
      border-radius: 18px;
      overflow: hidden;
      border: 1px solid #E5E7EB;
      box-shadow: 0 10px 30px rgba(29, 22, 80, 0.08);
    }
    .header {
      background: #1D1650;
      padding: 24px 28px;
      color: #FFFFFF;
      border-bottom: 4px solid #FFEC00;
    }
    .header h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
    }
    .header p {
      margin: 6px 0 0;
      font-size: 13px;
      opacity: 0.85;
    }
    .body {
      padding: 28px;
    }
    .scope-box {
      background: #F8F8FC;
      border: 1px solid #E8E6F7;
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 20px;
      font-size: 13px;
    }
    .scope-box strong {
      display: block;
      color: #1D1650;
      margin-bottom: 6px;
    }
    .error {
      background: #FEF2F2;
      border: 1px solid #FECACA;
      color: #991B1B;
      border-radius: 10px;
      padding: 12px 14px;
      font-size: 13px;
      margin-bottom: 18px;
    }
    label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: #374151;
      margin-bottom: 6px;
    }
    input[type="email"], input[type="password"], select {
      width: 100%;
      padding: 11px 13px;
      border: 1px solid #D1D5DB;
      border-radius: 10px;
      font-size: 14px;
      margin-bottom: 16px;
    }
    button {
      width: 100%;
      background: #E30512;
      color: #FFFFFF;
      border: none;
      border-radius: 9999px;
      padding: 13px 20px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }
    button:hover {
      background: #C40410;
    }
    .note {
      margin-top: 14px;
      font-size: 12px;
      color: #6B7280;
      text-align: center;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>Bits 'N' Bobs &bull; MCP Authorization</h1>
      <p>Connect Claude AI to your store administration</p>
    </div>
    <div class="body">
      <div class="scope-box">
        <strong>Admin-Only Remote Access</strong>
        Sign in with your Supabase Admin account to authorize Claude AI to access products, orders, inventory, and sales reports.
      </div>
      ${params.error ? `<div class="error">${escapeHtml(params.error)}</div>` : ''}
      <form method="POST" action="/api/mcp/oauth/authorize">
        <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
        <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
        <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
        <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
        <input type="hidden" name="state" value="${escapeHtml(params.state)}" />

        <label for="email">Admin Email</label>
        <input id="email" name="email" type="email" required autocomplete="email" placeholder="admin@bitsnbobs.co" />

        <label for="password">Password</label>
        <input id="password" name="password" type="password" required autocomplete="current-password" />

        <label for="scope">Permission Level</label>
        <select id="scope" name="scope">
          <option value="mcp:read mcp:write" ${params.scope.includes('mcp:write') ? 'selected' : ''}>Read &amp; Write (Full Admin MCP Tools)</option>
          <option value="mcp:read" ${!params.scope.includes('mcp:write') ? 'selected' : ''}>Read-Only (Products, Orders, Reports)</option>
        </select>

        <button type="submit">Authorize &amp; Connect Claude</button>
      </form>
      <p class="note">
        Redirecting to: ${escapeHtml(new URL(params.redirectUri).origin)}
      </p>
    </div>
  </div>
</body>
</html>`;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const responseType = url.searchParams.get('response_type');
  const clientId = url.searchParams.get('client_id') || '';
  const redirectUri = url.searchParams.get('redirect_uri') || '';
  const codeChallenge = url.searchParams.get('code_challenge') || '';
  const codeChallengeMethod = url.searchParams.get('code_challenge_method') || 'S256';
  const state = url.searchParams.get('state') || '';
  const scope = url.searchParams.get('scope') || 'mcp:read mcp:write';

  if (responseType !== 'code' || !clientId || !redirectUri || !isAllowedRedirectUri(redirectUri)) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Missing or invalid OAuth parameters.' },
      { status: 400 }
    );
  }

  if (!codeChallenge || codeChallengeMethod !== 'S256') {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'PKCE S256 code_challenge is required.' },
      { status: 400 }
    );
  }

  const html = renderAuthorizeHtml({
    clientId,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    state,
    scope,
  });

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get('email') || '').trim();
  const password = String(form.get('password') || '');
  const clientId = String(form.get('client_id') || '');
  const redirectUri = String(form.get('redirect_uri') || '');
  const codeChallenge = String(form.get('code_challenge') || '');
  const codeChallengeMethod = String(form.get('code_challenge_method') || 'S256');
  const state = String(form.get('state') || '');
  const rawScope = String(form.get('scope') || 'mcp:read mcp:write');

  if (!clientId || !redirectUri || !isAllowedRedirectUri(redirectUri) || !codeChallenge) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Invalid OAuth authorization state.' },
      { status: 400 }
    );
  }

  const renderErr = (error: string) =>
    new NextResponse(
      renderAuthorizeHtml({
        clientId,
        redirectUri,
        codeChallenge,
        codeChallengeMethod,
        state,
        scope: rawScope,
        error,
      }),
      {
        status: 401,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      }
    );

  // 1. Authenticate against Supabase Auth
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const authClient = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (authErr || !authData.user) {
    return renderErr('Invalid email or password.');
  }

  // 2. Verify Admin Role in profiles table
  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from('profiles')
    .select('role, email')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (profile?.role !== 'admin') {
    return renderErr('Access denied: Only Admin accounts can authorize MCP access.');
  }

  // 3. Parse requested scopes
  const requestedParts = rawScope.split(/\s+/).filter(Boolean);
  const scopes: McpScope[] = [];
  if (requestedParts.includes('mcp:read')) scopes.push('mcp:read');
  if (requestedParts.includes('mcp:write')) scopes.push('mcp:write');
  if (scopes.length === 0) scopes.push('mcp:read');

  // 4. Sign short-lived (5 min) authorization code bound to PKCE challenge
  const code = signMcpToken(
    {
      type: 'auth_code',
      sub: authData.user.id,
      email: authData.user.email || profile.email || email,
      role: 'admin',
      scopes,
      clientId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
    },
    300
  );

  const callbackUrl = new URL(redirectUri);
  callbackUrl.searchParams.set('code', code);
  if (state) callbackUrl.searchParams.set('state', state);

  return NextResponse.redirect(callbackUrl.toString(), { status: 302 });
}
