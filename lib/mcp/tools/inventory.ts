import 'server-only';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createAdminClient } from '@/lib/supabase/server';
import { executeMcpTool, type McpToolContext } from '../toolWrapper';

function getStockStatus(packsInStock: number, lowStockAt: number): 'out_of_stock' | 'low_stock' | 'in_stock' {
  if (packsInStock <= 0) return 'out_of_stock';
  if (packsInStock <= lowStockAt) return 'low_stock';
  return 'in_stock';
}

export function registerInventoryTools(server: McpServer, ctx: McpToolContext) {
  // 15. get_inventory
  server.registerTool(
    'get_inventory',
    {
      description: 'List inventory stock levels (packs_in_stock and low_stock_at) across products.',
      inputSchema: {
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
        onlyActiveProducts: z.boolean().default(true),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_inventory', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ limit, offset, onlyActiveProducts }) => {
          const supabase = createAdminClient();
          let query = supabase
            .from('stock')
            .select(
              `
              product_id,
              packs_in_stock,
              low_stock_at,
              updated_at,
              products!inner (id, name, code, slug, is_active)
            `,
              { count: 'exact' }
            )
            .order('packs_in_stock', { ascending: true })
            .range(offset, offset + limit - 1);

          if (onlyActiveProducts) {
            query = query.eq('products.is_active', true);
          }

          const { data, count, error } = await query;
          if (error) throw new Error(error.message);

          return {
            total: count ?? data?.length ?? 0,
            limit,
            offset,
            inventory: (data || []).map((row: any) => ({
              productId: row.product_id,
              name: row.products?.name,
              code: row.products?.code,
              isActive: row.products?.is_active,
              packsInStock: row.packs_in_stock,
              lowStockAt: row.low_stock_at,
              stockStatus: getStockStatus(row.packs_in_stock, row.low_stock_at),
              updatedAt: row.updated_at,
            })),
          };
        }
      )
  );

  // 16. check_product_stock
  server.registerTool(
    'check_product_stock',
    {
      description: 'Check current stock level and low-stock threshold for a single product by UUID, slug, or code.',
      inputSchema: {
        productId: z.string().min(1, 'Product ID, slug, or code is required'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'check_product_stock', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ productId }) => {
          const supabase = createAdminClient();
          const trimmed = productId.trim();
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

          let query = supabase.from('products').select(`
            id,
            name,
            code,
            slug,
            is_active,
            stock (packs_in_stock, low_stock_at, updated_at)
          `);
          query = isUuid
            ? query.eq('id', trimmed)
            : query.or(`slug.eq.${trimmed},code.eq.${trimmed}`);

          const { data, error } = await query.maybeSingle();
          if (error) throw new Error(error.message);
          if (!data) throw new Error(`Product not found: ${trimmed}`);

          const stk = Array.isArray(data.stock) ? data.stock[0] : data.stock;
          const packs = stk?.packs_in_stock ?? 0;
          const threshold = stk?.low_stock_at ?? 10;

          return {
            productId: data.id,
            name: data.name,
            code: data.code,
            isActive: data.is_active,
            packsInStock: packs,
            lowStockAt: threshold,
            stockStatus: getStockStatus(packs, threshold),
            updatedAt: stk?.updated_at ?? null,
          };
        }
      )
  );

  // 17. update_inventory (Requires confirmation)
  server.registerTool(
    'update_inventory',
    {
      description:
        'Update product inventory either by setting an exact packs_in_stock value or applying a delta adjustment. Requires confirm=true.',
      inputSchema: {
        productId: z.string().uuid('productId must be a valid product UUID'),
        mode: z.enum(['set', 'adjust']).describe('"set" replaces packs_in_stock; "adjust" adds/subtracts deltaPacks'),
        packs: z.number().int().describe('New pack count (for mode="set") or delta (for mode="adjust")'),
        lowStockAt: z.number().int().min(0).optional(),
        confirm: z.boolean().describe('Must be true to confirm inventory modification'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'update_inventory', requiredScope: 'mcp:write', actionType: 'write', args },
        async ({ productId, mode, packs, lowStockAt, confirm }) => {
          if (!confirm) {
            throw new Error(
              'Confirmation required: pass confirm=true to update inventory levels.'
            );
          }

          const supabase = createAdminClient();
          const { data: prod } = await supabase
            .from('products')
            .select('id, name, code')
            .eq('id', productId)
            .maybeSingle();

          if (!prod) throw new Error(`Product not found: ${productId}`);

          const { data: currentStock } = await supabase
            .from('stock')
            .select('packs_in_stock, low_stock_at')
            .eq('product_id', productId)
            .maybeSingle();

          const previousPacks = currentStock?.packs_in_stock ?? 0;
          const nextPacks = mode === 'set' ? packs : previousPacks + packs;

          if (nextPacks < 0) {
            throw new Error(
              `Invalid stock level: resulting packs_in_stock (${nextPacks}) cannot be negative.`
            );
          }

          const nextThreshold = lowStockAt ?? currentStock?.low_stock_at ?? 10;

          const { error: upsertErr } = await supabase.from('stock').upsert(
            {
              product_id: productId,
              packs_in_stock: nextPacks,
              low_stock_at: nextThreshold,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'product_id' }
          );

          if (upsertErr) throw new Error(upsertErr.message);

          return {
            updated: true,
            productId,
            name: prod.name,
            code: prod.code,
            previousPacksInStock: previousPacks,
            newPacksInStock: nextPacks,
            lowStockAt: nextThreshold,
            stockStatus: getStockStatus(nextPacks, nextThreshold),
          };
        }
      )
  );

  // 18. get_low_stock_products
  server.registerTool(
    'get_low_stock_products',
    {
      description: 'Return active products whose packs_in_stock is at or below their low_stock_at threshold.',
      inputSchema: {
        includeOutOfStock: z.boolean().default(true),
        limit: z.number().int().min(1).max(100).default(50),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_low_stock_products', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ includeOutOfStock, limit }) => {
          const supabase = createAdminClient();
          const { data, error } = await supabase
            .from('stock')
            .select(
              `
              product_id,
              packs_in_stock,
              low_stock_at,
              updated_at,
              products!inner (id, name, code, is_active)
            `
            )
            .eq('products.is_active', true)
            .order('packs_in_stock', { ascending: true });

          if (error) throw new Error(error.message);

          const lowStock = (data || [])
            .filter((row: any) => {
              const isLow = row.packs_in_stock <= row.low_stock_at;
              if (!includeOutOfStock && row.packs_in_stock <= 0) return false;
              return isLow;
            })
            .slice(0, limit)
            .map((row: any) => ({
              productId: row.product_id,
              name: row.products?.name,
              code: row.products?.code,
              packsInStock: row.packs_in_stock,
              lowStockAt: row.low_stock_at,
              stockStatus: getStockStatus(row.packs_in_stock, row.low_stock_at),
            }));

          return {
            count: lowStock.length,
            products: lowStock,
          };
        }
      )
  );
}
