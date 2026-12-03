import 'server-only';
import crypto from 'crypto';
import type { McpActor, McpScope } from './auth';

export type McpActionType = 'read' | 'write' | 'destructive';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

// In-memory sliding window per serverless instance (protects against bursts)
const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Checks per-actor rate limit (default 120 requests / 60 seconds).
 */
export function checkMcpRateLimit(actorKey: string): {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
} {
  const maxRequests = Math.max(10, Number(process.env.MCP_RATE_LIMIT_MAX || 120));
  const windowMs = 60_000;
  const now = Date.now();

  const existing = rateLimitStore.get(actorKey);
  if (!existing || existing.resetAt <= now) {
    const entry: RateLimitEntry = { count: 1, resetAt: now + windowMs };
    rateLimitStore.set(actorKey, entry);
    return {
      allowed: true,
      limit: maxRequests,
      remaining: maxRequests - 1,
      resetAt: entry.resetAt,
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, maxRequests - existing.count);

  // Periodically prune expired entries to prevent unbounded memory growth
  if (rateLimitStore.size > 500) {
    for (const [key, val] of Array.from(rateLimitStore.entries())) {
      if (val.resetAt <= now) rateLimitStore.delete(key);
    }
  }

  return {
    allowed: existing.count <= maxRequests,
    limit: maxRequests,
    remaining,
    resetAt: existing.resetAt,
  };
}

/**
 * Checks whether the authenticated actor holds the required scope.
 */
export function hasScope(actor: McpActor, required: McpScope): boolean {
  if (actor.role !== 'admin') return false;
  return actor.scopes.includes(required);
}

/**
 * Sanitizes arguments before writing to audit logs (redacts sensitive fields).
 */
function redactArgs(args: unknown): unknown {
  if (!args || typeof args !== 'object') return args;
  if (Array.isArray(args)) return args.map(redactArgs);

  const sensitiveKeys = new Set([
    'password',
    'token',
    'secret',
    'apiKey',
    'authorization',
    'confirmationCode',
  ]);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
    if (sensitiveKeys.has(k)) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null) {
      out[k] = redactArgs(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Structured audit trail logger for every MCP tool execution.
 */
export function logMcpAudit(entry: {
  requestId?: string;
  actor: McpActor;
  tool: string;
  actionType: McpActionType;
  status: 'success' | 'denied' | 'error';
  durationMs: number;
  args?: unknown;
  error?: string;
}) {
  const payload = {
    event: 'mcp_audit',
    timestamp: new Date().toISOString(),
    requestId: entry.requestId || crypto.randomUUID(),
    actorId: entry.actor.id,
    actorEmail: entry.actor.email,
    authMethod: entry.actor.authMethod,
    tool: entry.tool,
    actionType: entry.actionType,
    status: entry.status,
    durationMs: entry.durationMs,
    args: redactArgs(entry.args),
    ...(entry.error ? { error: entry.error } : {}),
  };

  if (entry.status === 'error' || entry.status === 'denied') {
    console.warn(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}

/**
 * Sanitizes errors before returning them to Claude so internal secrets or DB internals never leak.
 */
export function sanitizeMcpError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message || 'An unexpected error occurred.';
    // Never leak keys or connection strings
    if (
      msg.includes('eyJ') ||
      msg.includes('sk_') ||
      msg.includes('sb_secret') ||
      msg.includes('re_') ||
      msg.includes('postgres://')
    ) {
      return 'Internal service configuration error. Check server logs.';
    }
    return msg;
  }
  return 'An unexpected error occurred while processing the MCP request.';
}

/**
 * Formats an integer pence amount into GBP string (e.g., 1499 -> "£14.99").
 */
export function formatPenceGbp(pence: number | null | undefined): string {
  const val = typeof pence === 'number' && !Number.isNaN(pence) ? pence : 0;
  return `£${(val / 100).toFixed(2)}`;
}

/**
 * Masks an email address for PII-protected list views (e.g., "laraib@gmail.com" -> "la***@gmail.com").
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes('@')) return 'N/A';
  const [local, domain] = email.split('@');
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

/**
 * Masks a phone number for PII-protected views (keeps last 4 digits).
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone || phone.trim().length < 4) return 'Not provided';
  const clean = phone.trim();
  return `***${clean.slice(-4)}`;
}
