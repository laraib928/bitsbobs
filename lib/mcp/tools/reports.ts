import 'server-only';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createAdminClient } from '@/lib/supabase/server';
import { formatPenceGbp } from '../security';
import { executeMcpTool, type McpToolContext } from '../toolWrapper';

const EXCLUDED_REVENUE_STATUSES = new Set(['cancelled', 'refunded', 'failed']);

function computeDateFromPeriod(period: 'today' | '7days' | '30days' | '90days' | 'all'): string | null {
  if (period === 'all') return null;
  const now = new Date();
  if (period === 'today') {
    now.setUTCHours(0, 0, 0, 0);
    return now.toISOString();
  }
  const days = period === '7days' ? 7 : period === '30days' ? 30 : 90;
  now.setUTCDate(now.getUTCDate() - days);
  return now.toISOString();
}

export function registerReportTools(server: McpServer, ctx: McpToolContext) {
  // 22. get_total_sales
  server.registerTool(
    'get_total_sales',
    {
      description: 'Calculate overall gross sales revenue, order count, average order value, and channel split (public vs trade).',
      inputSchema: {
        channel: z.enum(['all', 'public', 'trade']).default('all'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_total_sales', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ channel }) => {
          const supabase = createAdminClient();
          let query = supabase
            .from('orders')
            .select('channel, total_pence, vat_pence, delivery_pence, status, paid_at');

          if (channel !== 'all') {
            query = query.eq('channel', channel);
          }

          const { data, error } = await query;
          if (error) throw new Error(error.message);

          let totalPence = 0;
          let tradePence = 0;
          let publicPence = 0;
          let vatPence = 0;
          let orderCount = 0;
          let paidOrderCount = 0;

          for (const o of data || []) {
            if (EXCLUDED_REVENUE_STATUSES.has(o.status)) continue;
            const amt = o.total_pence || 0;
            orderCount += 1;
            if (o.paid_at) paidOrderCount += 1;
            totalPence += amt;
            vatPence += o.vat_pence || 0;
            if (o.channel === 'trade') tradePence += amt;
            else publicPence += amt;
          }

          const avgOrderPence = orderCount > 0 ? Math.round(totalPence / orderCount) : 0;

          return {
            channel,
            orderCount,
            paidOrderCount,
            totalSalesPence: totalPence,
            totalSalesFormatted: formatPenceGbp(totalPence),
            totalVatFormatted: formatPenceGbp(vatPence),
            averageOrderValueFormatted: formatPenceGbp(avgOrderPence),
            breakdown: {
              tradeSalesFormatted: formatPenceGbp(tradePence),
              publicSalesFormatted: formatPenceGbp(publicPence),
            },
          };
        }
      )
  );

  // 23. get_sales_report
  server.registerTool(
    'get_sales_report',
    {
      description: 'Generate a sales report for a predefined period or custom ISO date range.',
      inputSchema: {
        period: z.enum(['today', '7days', '30days', '90days', 'all']).default('30days'),
        dateFrom: z.string().optional().describe('Optional ISO start date (overrides period)'),
        dateTo: z.string().optional().describe('Optional ISO end date'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_sales_report', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ period, dateFrom, dateTo }) => {
          const supabase = createAdminClient();
          const startIso = dateFrom || computeDateFromPeriod(period);

          let query = supabase
            .from('orders')
            .select('channel, total_pence, subtotal_pence, delivery_pence, vat_pence, status, created_at');

          if (startIso) query = query.gte('created_at', startIso);
          if (dateTo) query = query.lte('created_at', dateTo);

          const { data, error } = await query;
          if (error) throw new Error(error.message);

          let revenuePence = 0;
          let tradeRevenuePence = 0;
          let publicRevenuePence = 0;
          let tradeOrders = 0;
          let publicOrders = 0;
          let excludedOrders = 0;

          for (const o of data || []) {
            if (EXCLUDED_REVENUE_STATUSES.has(o.status)) {
              excludedOrders += 1;
              continue;
            }
            const amt = o.total_pence || 0;
            revenuePence += amt;
            if (o.channel === 'trade') {
              tradeOrders += 1;
              tradeRevenuePence += amt;
            } else {
              publicOrders += 1;
              publicRevenuePence += amt;
            }
          }

          const totalOrders = tradeOrders + publicOrders;

          return {
            period: dateFrom ? 'custom' : period,
            dateFrom: startIso,
            dateTo: dateTo || null,
            totalOrders,
            excludedOrders,
            totalRevenuePence: revenuePence,
            totalRevenueFormatted: formatPenceGbp(revenuePence),
            averageOrderValueFormatted: formatPenceGbp(
              totalOrders > 0 ? Math.round(revenuePence / totalOrders) : 0
            ),
            channels: {
              trade: { orders: tradeOrders, revenueFormatted: formatPenceGbp(tradeRevenuePence) },
              public: { orders: publicOrders, revenueFormatted: formatPenceGbp(publicRevenuePence) },
            },
          };
        }
      )
  );

  // 24. get_daily_sales
  server.registerTool(
    'get_daily_sales',
    {
      description: 'Get daily sales revenue and order counts over the last N days.',
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14),
        channel: z.enum(['all', 'public', 'trade']).default('all'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_daily_sales', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ days, channel }) => {
          const supabase = createAdminClient();
          const startDate = new Date();
          startDate.setUTCDate(startDate.getUTCDate() - days);
          startDate.setUTCHours(0, 0, 0, 0);

          let query = supabase
            .from('orders')
            .select('created_at, total_pence, status, channel')
            .gte('created_at', startDate.toISOString())
            .order('created_at', { ascending: true });

          if (channel !== 'all') query = query.eq('channel', channel);

          const { data, error } = await query;
          if (error) throw new Error(error.message);

          const dailyMap = new Map<string, { orders: number; revenuePence: number }>();
          for (const o of data || []) {
            if (EXCLUDED_REVENUE_STATUSES.has(o.status)) continue;
            const dayKey = o.created_at.slice(0, 10);
            const cur = dailyMap.get(dayKey) || { orders: 0, revenuePence: 0 };
            cur.orders += 1;
            cur.revenuePence += o.total_pence || 0;
            dailyMap.set(dayKey, cur);
          }

          const series = Array.from(dailyMap.entries()).map(([date, stats]) => ({
            date,
            orders: stats.orders,
            revenuePence: stats.revenuePence,
            revenueFormatted: formatPenceGbp(stats.revenuePence),
          }));

          return { days, channel, series };
        }
      )
  );

  // 25. get_monthly_sales
  server.registerTool(
    'get_monthly_sales',
    {
      description: 'Get monthly sales revenue and order counts over the last N months.',
      inputSchema: {
        months: z.number().int().min(1).max(24).default(12),
        channel: z.enum(['all', 'public', 'trade']).default('all'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_monthly_sales', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ months, channel }) => {
          const supabase = createAdminClient();
          const startDate = new Date();
          startDate.setUTCMonth(startDate.getUTCMonth() - months);
          startDate.setUTCDate(1);
          startDate.setUTCHours(0, 0, 0, 0);

          let query = supabase
            .from('orders')
            .select('created_at, total_pence, status, channel')
            .gte('created_at', startDate.toISOString())
            .order('created_at', { ascending: true });

          if (channel !== 'all') query = query.eq('channel', channel);

          const { data, error } = await query;
          if (error) throw new Error(error.message);

          const monthMap = new Map<string, { orders: number; revenuePence: number }>();
          for (const o of data || []) {
            if (EXCLUDED_REVENUE_STATUSES.has(o.status)) continue;
            const monthKey = o.created_at.slice(0, 7); // YYYY-MM
            const cur = monthMap.get(monthKey) || { orders: 0, revenuePence: 0 };
            cur.orders += 1;
            cur.revenuePence += o.total_pence || 0;
            monthMap.set(monthKey, cur);
          }

          const series = Array.from(monthMap.entries()).map(([month, stats]) => ({
            month,
            orders: stats.orders,
            revenuePence: stats.revenuePence,
            revenueFormatted: formatPenceGbp(stats.revenuePence),
          }));

          return { months, channel, series };
        }
      )
  );

  // 26. get_best_selling_products
  server.registerTool(
    'get_best_selling_products',
    {
      description: 'Return top-selling products ranked by total revenue or total quantity sold.',
      inputSchema: {
        limit: z.number().int().min(1).max(50).default(10),
        sortBy: z.enum(['revenue', 'quantity']).default('revenue'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_best_selling_products', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ limit, sortBy }) => {
          const supabase = createAdminClient();
          const { data: items, error } = await supabase.from('order_items').select(`
            product_id,
            name_snapshot,
            product_name,
            quantity,
            line_total_pence,
            products (name, code),
            orders!inner (status)
          `);

          if (error) throw new Error(error.message);

          const agg = new Map<
            string,
            { productId: string | null; name: string; code: string; quantitySold: number; revenuePence: number }
          >();

          for (const it of items || []) {
            const ordStatus = (it.orders as any)?.status;
            if (EXCLUDED_REVENUE_STATUSES.has(ordStatus)) continue;

            const prod = it.products as { name?: string; code?: string } | null;
            const name = prod?.name || it.name_snapshot || it.product_name || 'Item';
            const code = prod?.code || 'N/A';
            const key = it.product_id || name;

            const existing = agg.get(key);
            if (existing) {
              existing.quantitySold += it.quantity || 0;
              existing.revenuePence += it.line_total_pence || 0;
            } else {
              agg.set(key, {
                productId: it.product_id,
                name,
                code,
                quantitySold: it.quantity || 0,
                revenuePence: it.line_total_pence || 0,
              });
            }
          }

          const ranked = Array.from(agg.values())
            .sort((a, b) =>
              sortBy === 'quantity' ? b.quantitySold - a.quantitySold : b.revenuePence - a.revenuePence
            )
            .slice(0, limit)
            .map((item, idx) => ({
              rank: idx + 1,
              ...item,
              revenueFormatted: formatPenceGbp(item.revenuePence),
            }));

          return { sortBy, count: ranked.length, products: ranked };
        }
      )
  );

  // 27. get_order_statistics
  server.registerTool(
    'get_order_statistics',
    {
      description: 'Get order counts and revenue totals grouped by order status and sales channel.',
      inputSchema: {},
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_order_statistics', requiredScope: 'mcp:read', actionType: 'read', args },
        async () => {
          const supabase = createAdminClient();
          const { data, error } = await supabase
            .from('orders')
            .select('status, channel, total_pence');

          if (error) throw new Error(error.message);

          const byStatus: Record<string, { count: number; totalPence: number; totalFormatted: string }> = {};
          const byChannel: Record<string, { count: number; totalPence: number; totalFormatted: string }> = {};

          for (const o of data || []) {
            const amt = o.total_pence || 0;
            if (!byStatus[o.status]) {
              byStatus[o.status] = { count: 0, totalPence: 0, totalFormatted: '£0.00' };
            }
            byStatus[o.status].count += 1;
            byStatus[o.status].totalPence += amt;
            byStatus[o.status].totalFormatted = formatPenceGbp(byStatus[o.status].totalPence);

            if (!byChannel[o.channel]) {
              byChannel[o.channel] = { count: 0, totalPence: 0, totalFormatted: '£0.00' };
            }
            byChannel[o.channel].count += 1;
            byChannel[o.channel].totalPence += amt;
            byChannel[o.channel].totalFormatted = formatPenceGbp(byChannel[o.channel].totalPence);
          }

          return {
            totalOrders: data?.length ?? 0,
            byStatus,
            byChannel,
          };
        }
      )
  );
}
