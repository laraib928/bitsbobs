import 'server-only';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpActor } from './auth';
import { registerProductTools } from './tools/products';
import { registerOrderTools } from './tools/orders';
import { registerInventoryTools } from './tools/inventory';
import { registerCustomerTools } from './tools/customers';
import { registerReportTools } from './tools/reports';
import type { McpToolContext } from './toolWrapper';

/**
 * Factory creating a stateless, request-scoped McpServer bound to the authenticated admin actor.
 */
export function createBitsBobsMcpServer(actor: McpActor, requestId?: string): McpServer {
  const server = new McpServer({
    name: 'bitsnbobs-ecommerce-mcp',
    version: '1.0.0',
  });

  const ctx: McpToolContext = { actor, requestId };

  registerProductTools(server, ctx);
  registerOrderTools(server, ctx);
  registerInventoryTools(server, ctx);
  registerCustomerTools(server, ctx);
  registerReportTools(server, ctx);

  return server;
}
