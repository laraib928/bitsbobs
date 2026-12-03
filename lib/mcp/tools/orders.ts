import 'server-only';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createAdminClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/database.types';
import { formatPenceGbp, maskEmail } from '../security';
import { executeMcpTool, type McpToolContext } from '../toolWrapper';

const orderStatusEnum = z.enum([
  'pending',
  'pending_payment',
  'paid',
  'packing',
  'dispatched',
  'delivered',
  'cancelled',
  'failed',
  'refunded',
]);

// Statuses Claude is permitted to transition orders into (refunded is excluded to prevent bypassing Stripe refund workflows)
const allowedMcpTargetStatuses = z.enum([
  'paid',
  'packing',
  'dispatched',
  'delivered',
  'cancelled',
]);

function formatOrderSummary(o: any) {
  return {
    id: o.id,
    orderNumber: o.order_number,
    channel: o.channel,
    status: o.status,
    customerName: o.contact_name || o.full_name || 'Guest Customer',
    emailMasked: maskEmail(o.email),
    subtotalFormatted: formatPenceGbp(o.subtotal_pence),
    deliveryFormatted: formatPenceGbp(o.delivery_pence),
    vatFormatted: formatPenceGbp(o.vat_pence),
    totalPence: o.total_pence,
    totalFormatted: formatPenceGbp(o.total_pence),
    payment: {
      isPaid: Boolean(o.paid_at),
      paidAt: o.paid_at,
      hasStripePaymentIntent: Boolean(o.stripe_payment_intent_id),
    },
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export function registerOrderTools(server: McpServer, ctx: McpToolContext) {
  // 9. get_orders
  server.registerTool(
    'get_orders',
    {
      description: 'List orders with pagination and optional status, channel, or date filters.',
      inputSchema: {
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
        status: orderStatusEnum.optional(),
        channel: z.enum(['public', 'trade']).optional(),
        dateFrom: z.string().optional().describe('ISO 8601 start date'),
        dateTo: z.string().optional().describe('ISO 8601 end date'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_orders', requiredScope: 'mcp:read', actionType: 'read', args },
        async (input) => {
          const supabase = createAdminClient();
          let query = supabase
            .from('orders')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false })
            .range(input.offset, input.offset + input.limit - 1);

          if (input.status) {
            query = query.eq('status', input.status as Database['public']['Enums']['order_status']);
          }
          if (input.channel) {
            query = query.eq('channel', input.channel as Database['public']['Enums']['order_channel']);
          }
          if (input.dateFrom) query = query.gte('created_at', input.dateFrom);
          if (input.dateTo) query = query.lte('created_at', input.dateTo);

          const { data, count, error } = await query;
          if (error) throw new Error(error.message);

          return {
            total: count ?? data?.length ?? 0,
            limit: input.limit,
            offset: input.offset,
            orders: (data || []).map(formatOrderSummary),
          };
        }
      )
  );

  // 10. get_order_by_id
  server.registerTool(
    'get_order_by_id',
    {
      description: 'Retrieve an order summary and payment status by order UUID or numeric order number.',
      inputSchema: {
        orderId: z.string().min(1, 'Order UUID or order_number is required'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_order_by_id', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ orderId }) => {
          const supabase = createAdminClient();
          const trimmed = orderId.trim().replace(/^#/, '');
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
          const isNumeric = /^\d+$/.test(trimmed);

          if (!isUuid && !isNumeric) {
            throw new Error('orderId must be a valid UUID or numeric order number.');
          }

          let query = supabase.from('orders').select('*');
          query = isUuid ? query.eq('id', trimmed) : query.eq('order_number', Number(trimmed));

          const { data, error } = await query.maybeSingle();
          if (error) throw new Error(error.message);
          if (!data) throw new Error(`Order not found: ${orderId}`);

          return formatOrderSummary(data);
        }
      )
  );

  // 11. search_orders
  server.registerTool(
    'search_orders',
    {
      description: 'Search orders by order number, customer contact name, full name, or postcode.',
      inputSchema: {
        query: z.string().trim().min(1).max(100),
        limit: z.number().int().min(1).max(50).default(20),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'search_orders', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ query, limit }) => {
          const supabase = createAdminClient();
          const trimmed = query.replace(/^#/, '').replace(/[,%()]/g, ' ').trim();
          const isNumeric = /^\d+$/.test(trimmed);

          let dbQuery = supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(limit);

          if (isNumeric) {
            dbQuery = dbQuery.eq('order_number', Number(trimmed));
          } else {
            dbQuery = dbQuery.or(
              `contact_name.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%,postcode.ilike.%${trimmed}%`
            );
          }

          const { data, error } = await dbQuery;
          if (error) throw new Error(error.message);

          return {
            query,
            count: data?.length ?? 0,
            orders: (data || []).map(formatOrderSummary),
          };
        }
      )
  );

  // 12. get_pending_orders
  server.registerTool(
    'get_pending_orders',
    {
      description: 'List orders awaiting payment or fulfillment (pending, pending_payment, paid, packing).',
      inputSchema: {
        includeAwaitingPayment: z.boolean().default(false),
        limit: z.number().int().min(1).max(100).default(30),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_pending_orders', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ includeAwaitingPayment, limit }) => {
          const supabase = createAdminClient();
          const statuses: Array<Database['public']['Enums']['order_status']> = includeAwaitingPayment
            ? ['pending', 'pending_payment', 'paid', 'packing']
            : ['paid', 'packing'];

          const { data, error } = await supabase
            .from('orders')
            .select('*')
            .in('status', statuses)
            .order('created_at', { ascending: true })
            .limit(limit);

          if (error) throw new Error(error.message);

          return {
            count: data?.length ?? 0,
            statusesChecked: statuses,
            orders: (data || []).map(formatOrderSummary),
          };
        }
      )
  );

  // 13. update_order_status (Requires confirmation & enforces payment verification rules)
  server.registerTool(
    'update_order_status',
    {
      description:
        'Update an order status (packing, dispatched, delivered, cancelled). Requires confirm=true. Cannot mark unpaid orders as packing/dispatched/delivered.',
      inputSchema: {
        orderId: z.string().uuid('orderId must be a valid order UUID'),
        newStatus: allowedMcpTargetStatuses,
        confirm: z.boolean().describe('Must be true to confirm order status change'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'update_order_status', requiredScope: 'mcp:write', actionType: 'write', args },
        async ({ orderId, newStatus, confirm }) => {
          if (!confirm) {
            throw new Error(
              'Confirmation required: pass confirm=true to update order status.'
            );
          }

          const supabase = createAdminClient();
          const { data: order, error: fetchErr } = await supabase
            .from('orders')
            .select('id, order_number, status, paid_at, stripe_payment_intent_id')
            .eq('id', orderId)
            .maybeSingle();

          if (fetchErr) throw new Error(fetchErr.message);
          if (!order) throw new Error(`Order not found: ${orderId}`);

          // Enforce payment verification business rule:
          // Never allow fulfillment statuses unless order has verified payment (paid_at set or already in paid/packing/dispatched)
          const fulfillmentStatuses = new Set(['packing', 'dispatched', 'delivered']);
          const alreadyPaidStatuses = new Set(['paid', 'packing', 'dispatched', 'delivered']);
          if (
            fulfillmentStatuses.has(newStatus) &&
            !order.paid_at &&
            !alreadyPaidStatuses.has(order.status)
          ) {
            throw new Error(
              `Business rule violation: Order #${order.order_number} has not been verified as paid (status="${order.status}"). Cannot transition to "${newStatus}".`
            );
          }

          if (newStatus === 'paid' && !order.stripe_payment_intent_id && !order.paid_at) {
            throw new Error(
              `Business rule violation: Cannot manually mark Order #${order.order_number} as "paid" without a verified Stripe PaymentIntent.`
            );
          }

          const updatePayload: Database['public']['Tables']['orders']['Update'] = {
            status: newStatus,
            updated_at: new Date().toISOString(),
          };

          const { error: updErr } = await supabase
            .from('orders')
            .update(updatePayload)
            .eq('id', orderId);

          if (updErr) throw new Error(updErr.message);

          return {
            updated: true,
            orderId,
            orderNumber: order.order_number,
            previousStatus: order.status,
            newStatus,
          };
        }
      )
  );

  // 14. get_order_details
  server.registerTool(
    'get_order_details',
    {
      description:
        'Retrieve full order line items, delivery town/postcode summary, and safe payment status by order UUID or order number.',
      inputSchema: {
        orderId: z.string().min(1, 'Order UUID or numeric order_number is required'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_order_details', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ orderId }) => {
          const supabase = createAdminClient();
          const trimmed = orderId.trim().replace(/^#/, '');
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
          const isNumeric = /^\d+$/.test(trimmed);

          if (!isUuid && !isNumeric) {
            throw new Error('orderId must be a valid UUID or numeric order number.');
          }

          let query = supabase.from('orders').select(`
            *,
            order_items (
              id,
              product_id,
              stand_id,
              name_snapshot,
              product_name,
              quantity,
              unit_price_pence,
              line_total_pence
            )
          `);
          query = isUuid ? query.eq('id', trimmed) : query.eq('order_number', Number(trimmed));

          const { data: order, error } = await query.maybeSingle();
          if (error) throw new Error(error.message);
          if (!order) throw new Error(`Order not found: ${orderId}`);

          const deliveryAddr = (order.delivery_address || {}) as Record<string, unknown>;

          return {
            ...formatOrderSummary(order),
            deliverySummary: {
              storeName: deliveryAddr.storeName || deliveryAddr.businessName || null,
              city: order.city || deliveryAddr.town || deliveryAddr.city || null,
              postcode: order.postcode || deliveryAddr.postcode || null,
            },
            items: (order.order_items || []).map((it: any) => ({
              id: it.id,
              productId: it.product_id,
              standId: it.stand_id,
              name: it.name_snapshot || it.product_name || 'Item',
              quantity: it.quantity,
              unitPriceFormatted: formatPenceGbp(it.unit_price_pence),
              lineTotalFormatted: formatPenceGbp(it.line_total_pence),
            })),
          };
        }
      )
  );
}
