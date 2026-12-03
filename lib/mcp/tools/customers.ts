import 'server-only';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createAdminClient } from '@/lib/supabase/server';
import { formatPenceGbp, maskEmail, maskPhone } from '../security';
import { executeMcpTool, type McpToolContext } from '../toolWrapper';

export function registerCustomerTools(server: McpServer, ctx: McpToolContext) {
  // 19. search_customers (PII-protected)
  server.registerTool(
    'search_customers',
    {
      description:
        'Search trade accounts and public customers by business name, contact name, or email. Returns PII-masked summaries.',
      inputSchema: {
        query: z.string().trim().min(1, 'Search query cannot be empty').max(100),
        customerType: z.enum(['all', 'trade', 'public']).default('all'),
        limit: z.number().int().min(1).max(50).default(20),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'search_customers', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ query, customerType, limit }) => {
          const supabase = createAdminClient();
          const safeTerm = query.replace(/[,%()]/g, ' ').trim();
          const results: Array<Record<string, unknown>> = [];

          if (customerType === 'all' || customerType === 'trade') {
            const { data: profiles, error: profErr } = await supabase
              .from('profiles')
              .select('id, business_name, contact_name, email, phone, status, business_type, created_at')
              .eq('role', 'trade')
              .or(
                `business_name.ilike.%${safeTerm}%,contact_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%`
              )
              .limit(limit);

            if (profErr) throw new Error(profErr.message);

            for (const p of profiles || []) {
              results.push({
                customerType: 'trade',
                profileId: p.id,
                businessName: p.business_name,
                contactName: p.contact_name,
                emailMasked: maskEmail(p.email),
                phoneMasked: maskPhone(p.phone),
                accountStatus: p.status,
                businessType: p.business_type,
                createdAt: p.created_at,
              });
            }
          }

          if ((customerType === 'all' || customerType === 'public') && results.length < limit) {
            const { data: publicOrders, error: ordErr } = await supabase
              .from('orders')
              .select('email, contact_name, full_name, total_pence, status, created_at')
              .eq('channel', 'public')
              .or(`contact_name.ilike.%${safeTerm}%,full_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%`)
              .order('created_at', { ascending: false })
              .limit(100);

            if (ordErr) throw new Error(ordErr.message);

            const seenEmails = new Map<
              string,
              { contactName: string; email: string; ordersCount: number; totalSpentPence: number; lastOrderAt: string }
            >();

            for (const o of publicOrders || []) {
              const em = (o.email || '').toLowerCase().trim();
              if (!em) continue;
              const isValidTotal = o.status !== 'cancelled' && o.status !== 'refunded' && o.status !== 'failed';
              const amt = isValidTotal ? o.total_pence || 0 : 0;
              const existing = seenEmails.get(em);
              if (existing) {
                existing.ordersCount += 1;
                existing.totalSpentPence += amt;
              } else {
                seenEmails.set(em, {
                  contactName: o.contact_name || o.full_name || 'Guest Customer',
                  email: o.email,
                  ordersCount: 1,
                  totalSpentPence: amt,
                  lastOrderAt: o.created_at,
                });
              }
            }

            for (const c of Array.from(seenEmails.values())) {
              if (results.length >= limit) break;
              results.push({
                customerType: 'public',
                contactName: c.contactName,
                emailMasked: maskEmail(c.email),
                ordersCount: c.ordersCount,
                totalSpentFormatted: formatPenceGbp(c.totalSpentPence),
                lastOrderAt: c.lastOrderAt,
              });
            }
          }

          return {
            query,
            count: results.length,
            customers: results.slice(0, limit),
          };
        }
      )
  );

  // 20. get_customer_details (PII-minimized)
  server.registerTool(
    'get_customer_details',
    {
      description:
        'Retrieve non-sensitive customer summary (account status, order totals, town/postcode) by trade profileId UUID or email.',
      inputSchema: {
        identifier: z.string().trim().min(3, 'profileId UUID or email is required'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_customer_details', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ identifier }) => {
          const supabase = createAdminClient();
          const trimmed = identifier.trim();
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

          const { data: profile } = await supabase
            .from('profiles')
            .select('id, role, status, business_name, contact_name, email, phone, business_type, trading_address, approved_at, created_at')
            .eq(isUuid ? 'id' : 'email', isUuid ? trimmed : trimmed.toLowerCase())
            .maybeSingle();

          const lookupEmail = profile?.email || (!isUuid ? trimmed.toLowerCase() : null);

          let ordersQuery = supabase
            .from('orders')
            .select('id, total_pence, status, city, postcode, created_at');

          if (profile && lookupEmail) {
            ordersQuery = ordersQuery.or(`user_id.eq.${profile.id},email.ilike.${lookupEmail}`);
          } else if (profile) {
            ordersQuery = ordersQuery.eq('user_id', profile.id);
          } else if (lookupEmail) {
            ordersQuery = ordersQuery.ilike('email', lookupEmail);
          }

          const { data: orders, error: ordErr } = await ordersQuery.order('created_at', { ascending: false });
          if (ordErr) throw new Error(ordErr.message);

          if (!profile && (!orders || orders.length === 0)) {
            throw new Error(`Customer not found for identifier: ${trimmed}`);
          }

          const validOrders = (orders || []).filter(
            (o) => o.status !== 'cancelled' && o.status !== 'refunded' && o.status !== 'failed'
          );
          const totalSpentPence = validOrders.reduce((acc, o) => acc + (o.total_pence || 0), 0);
          const tradingAddr = (profile?.trading_address || {}) as Record<string, unknown>;
          const latestOrder = orders?.[0];

          return {
            customerType: profile ? 'trade' : 'public',
            profileId: profile?.id || null,
            businessName: profile?.business_name || null,
            contactName: profile?.contact_name || 'Guest Customer',
            emailMasked: maskEmail(profile?.email || lookupEmail),
            phoneMasked: maskPhone(profile?.phone),
            accountStatus: profile?.status || null,
            businessType: profile?.business_type || null,
            locationSummary: {
              town: tradingAddr.town || latestOrder?.city || null,
              postcodePrefix: (String(tradingAddr.postcode || latestOrder?.postcode || '').split(' ')[0]) || null,
            },
            metrics: {
              totalOrders: orders?.length ?? 0,
              completedOrActiveOrders: validOrders.length,
              totalSpentFormatted: formatPenceGbp(totalSpentPence),
              lastOrderAt: latestOrder?.created_at || null,
            },
            createdAt: profile?.created_at || null,
          };
        }
      )
  );

  // 21. get_customer_order_history
  server.registerTool(
    'get_customer_order_history',
    {
      description: 'Retrieve order history summaries for a customer by trade profileId UUID or email.',
      inputSchema: {
        identifier: z.string().trim().min(3, 'profileId UUID or email is required'),
        limit: z.number().int().min(1).max(50).default(20),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_customer_order_history', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ identifier, limit }) => {
          const supabase = createAdminClient();
          const trimmed = identifier.trim();
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

          let query = supabase
            .from('orders')
            .select('id, order_number, channel, status, total_pence, paid_at, created_at')
            .order('created_at', { ascending: false })
            .limit(limit);

          if (isUuid) {
            query = query.eq('user_id', trimmed);
          } else {
            query = query.ilike('email', trimmed.toLowerCase());
          }

          const { data, error } = await query;
          if (error) throw new Error(error.message);

          return {
            count: data?.length ?? 0,
            orders: (data || []).map((o) => ({
              id: o.id,
              orderNumber: o.order_number,
              channel: o.channel,
              status: o.status,
              totalPence: o.total_pence,
              totalFormatted: formatPenceGbp(o.total_pence),
              isPaid: Boolean(o.paid_at),
              createdAt: o.created_at,
            })),
          };
        }
      )
  );
}
