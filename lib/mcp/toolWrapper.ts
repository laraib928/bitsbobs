import 'server-only';
import type { McpActor, McpScope } from './auth';
import {
  checkMcpRateLimit,
  hasScope,
  logMcpAudit,
  sanitizeMcpError,
  type McpActionType,
} from './security';

export interface McpToolContext {
  actor: McpActor;
  requestId?: string;
}

export interface McpToolResponse {
  [key: string]: unknown;
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

/**
 * Executes an MCP tool handler with uniform security enforcement:
 * - Scope verification (read vs write)
 * - Rate limiting
 * - Structured audit logging
 * - Error sanitization
 */
export async function executeMcpTool<TArgs, TResult>(
  ctx: McpToolContext,
  options: {
    toolName: string;
    requiredScope: McpScope;
    actionType: McpActionType;
    args: TArgs;
  },
  handler: (args: TArgs) => Promise<TResult>
): Promise<McpToolResponse> {
  const startedAt = Date.now();

  // 1. Rate Limit check
  const rl = checkMcpRateLimit(ctx.actor.id);
  if (!rl.allowed) {
    const errMsg = `Rate limit exceeded (${rl.limit} requests/min). Retry after ${new Date(
      rl.resetAt
    ).toISOString()}.`;
    logMcpAudit({
      requestId: ctx.requestId,
      actor: ctx.actor,
      tool: options.toolName,
      actionType: options.actionType,
      status: 'denied',
      durationMs: Date.now() - startedAt,
      args: options.args,
      error: errMsg,
    });
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({ error: errMsg }) }],
    };
  }

  // 2. Scope / Role check
  if (!hasScope(ctx.actor, options.requiredScope)) {
    const errMsg = `Permission denied: "${options.toolName}" requires "${options.requiredScope}" scope and admin privileges.`;
    logMcpAudit({
      requestId: ctx.requestId,
      actor: ctx.actor,
      tool: options.toolName,
      actionType: options.actionType,
      status: 'denied',
      durationMs: Date.now() - startedAt,
      args: options.args,
      error: errMsg,
    });
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({ error: errMsg }) }],
    };
  }

  // 3. Execute handler
  try {
    const data = await handler(options.args);
    logMcpAudit({
      requestId: ctx.requestId,
      actor: ctx.actor,
      tool: options.toolName,
      actionType: options.actionType,
      status: 'success',
      durationMs: Date.now() - startedAt,
      args: options.args,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data, null, 2),
        },
      ],
    };
  } catch (err: unknown) {
    const safeMsg = sanitizeMcpError(err);
    logMcpAudit({
      requestId: ctx.requestId,
      actor: ctx.actor,
      tool: options.toolName,
      actionType: options.actionType,
      status: 'error',
      durationMs: Date.now() - startedAt,
      args: options.args,
      error: safeMsg,
    });

    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify({ error: safeMsg }),
        },
      ],
    };
  }
}
