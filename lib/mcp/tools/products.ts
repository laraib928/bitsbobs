import 'server-only';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createAdminClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/database.types';
import { formatPenceGbp } from '../security';
import { executeMcpTool, type McpToolContext } from '../toolWrapper';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatProductRow(p: any) {
  const trade = Array.isArray(p.product_trade_prices)
    ? p.product_trade_prices[0]
    : p.product_trade_prices;
  const stk = Array.isArray(p.stock) ? p.stock[0] : p.stock;
  const cat = Array.isArray(p.categories) ? p.categories[0] : p.categories;

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    code: p.code,
    barcode: p.barcode,
    category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : { id: p.category_id },
    shortLine: p.short_line,
    description: p.description,
    features: p.features || [],
    pricing: {
      retailPricePence: p.retail_price_pence,
      retailPriceFormatted: formatPenceGbp(p.retail_price_pence),
      isSpecialOffer: p.is_special_offer,
      offerPricePence: p.offer_price_pence,
      offerPriceFormatted: p.offer_price_pence ? formatPenceGbp(p.offer_price_pence) : null,
      wholesalePackPricePence: trade?.wholesale_pack_price_pence ?? null,
      wholesalePackPriceFormatted: trade?.wholesale_pack_price_pence
        ? formatPenceGbp(trade.wholesale_pack_price_pence)
        : null,
      unitsPerPack: trade?.units_per_pack ?? 6,
      minPacks: trade?.min_packs ?? 1,
    },
    stock: {
      packsInStock: stk?.packs_in_stock ?? 0,
      lowStockAt: stk?.low_stock_at ?? 10,
    },
    visibility: {
      isActive: p.is_active,
      visibleToPublic: p.visible_to_public,
      visibleToTrade: p.visible_to_trade,
      isBestSeller: p.is_best_seller,
      isNewArrival: p.is_new_arrival,
    },
    updatedAt: p.updated_at,
  };
}

export function registerProductTools(server: McpServer, ctx: McpToolContext) {
  // 1. get_products
  server.registerTool(
    'get_products',
    {
      description: 'List products with pagination and optional visibility/category/active filters.',
      inputSchema: {
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
        categoryId: z.string().uuid().optional(),
        isActive: z.boolean().optional(),
        visibleToPublic: z.boolean().optional(),
        visibleToTrade: z.boolean().optional(),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_products', requiredScope: 'mcp:read', actionType: 'read', args },
        async (input) => {
          const supabase = createAdminClient();
          let query = supabase
            .from('products')
            .select(
              `
              *,
              categories (id, name, slug),
              product_trade_prices (wholesale_pack_price_pence, units_per_pack, min_packs),
              stock (packs_in_stock, low_stock_at)
            `,
              { count: 'exact' }
            )
            .order('created_at', { ascending: false })
            .range(input.offset, input.offset + input.limit - 1);

          if (input.categoryId) query = query.eq('category_id', input.categoryId);
          if (typeof input.isActive === 'boolean') query = query.eq('is_active', input.isActive);
          if (typeof input.visibleToPublic === 'boolean') {
            query = query.eq('visible_to_public', input.visibleToPublic);
          }
          if (typeof input.visibleToTrade === 'boolean') {
            query = query.eq('visible_to_trade', input.visibleToTrade);
          }

          const { data, count, error } = await query;
          if (error) throw new Error(error.message);

          return {
            total: count ?? data?.length ?? 0,
            limit: input.limit,
            offset: input.offset,
            products: (data || []).map(formatProductRow),
          };
        }
      )
  );

  // 2. get_product_by_id
  server.registerTool(
    'get_product_by_id',
    {
      description: 'Retrieve full details for a single product by its UUID, slug, or product code.',
      inputSchema: {
        productId: z.string().min(1, 'Product ID, slug, or code is required'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_product_by_id', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ productId }) => {
          const supabase = createAdminClient();
          const trimmed = productId.trim();
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

          let query = supabase.from('products').select(`
            *,
            categories (id, name, slug),
            product_trade_prices (wholesale_pack_price_pence, units_per_pack, min_packs),
            stock (packs_in_stock, low_stock_at),
            product_images (id, path, alt, sort_order)
          `);

          query = isUuid
            ? query.eq('id', trimmed)
            : query.or(`slug.eq.${trimmed},code.eq.${trimmed}`);

          const { data, error } = await query.maybeSingle();
          if (error) throw new Error(error.message);
          if (!data) throw new Error(`Product not found for identifier: ${trimmed}`);

          return {
            ...formatProductRow(data),
            images: (data.product_images || []).sort((a: any, b: any) => a.sort_order - b.sort_order),
            seo: {
              title: data.seo_title,
              description: data.seo_description,
            },
          };
        }
      )
  );

  // 3. search_products
  server.registerTool(
    'search_products',
    {
      description: 'Search products by name, product code, barcode, short line, or description.',
      inputSchema: {
        query: z.string().trim().min(1, 'Search query cannot be empty').max(120),
        limit: z.number().int().min(1).max(50).default(20),
        includeInactive: z.boolean().default(false),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'search_products', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ query, limit, includeInactive }) => {
          const supabase = createAdminClient();
          const safeTerm = query.replace(/[,%()]/g, ' ').trim();
          let dbQuery = supabase
            .from('products')
            .select(`
              *,
              categories (id, name, slug),
              product_trade_prices (wholesale_pack_price_pence, units_per_pack, min_packs),
              stock (packs_in_stock, low_stock_at)
            `)
            .or(
              `name.ilike.%${safeTerm}%,code.ilike.%${safeTerm}%,barcode.ilike.%${safeTerm}%,short_line.ilike.%${safeTerm}%`
            )
            .order('is_best_seller', { ascending: false })
            .limit(limit);

          if (!includeInactive) {
            dbQuery = dbQuery.eq('is_active', true);
          }

          const { data, error } = await dbQuery;
          if (error) throw new Error(error.message);

          return {
            query,
            count: data?.length ?? 0,
            products: (data || []).map(formatProductRow),
          };
        }
      )
  );

  // 4. get_product_categories
  server.registerTool(
    'get_product_categories',
    {
      description: 'List all product categories with active status and product counts.',
      inputSchema: {
        includeInactive: z.boolean().default(false),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'get_product_categories', requiredScope: 'mcp:read', actionType: 'read', args },
        async ({ includeInactive }) => {
          const supabase = createAdminClient();
          let catQuery = supabase
            .from('categories')
            .select('id, name, slug, parent_id, sort_order, is_active')
            .order('sort_order', { ascending: true });

          if (!includeInactive) {
            catQuery = catQuery.eq('is_active', true);
          }

          const { data: categories, error } = await catQuery;
          if (error) throw new Error(error.message);

          const { data: productCounts } = await supabase
            .from('products')
            .select('category_id, is_active');

          const countMap = new Map<string, number>();
          for (const p of productCounts || []) {
            if (p.is_active) {
              countMap.set(p.category_id, (countMap.get(p.category_id) || 0) + 1);
            }
          }

          return {
            categories: (categories || []).map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              parentId: c.parent_id,
              sortOrder: c.sort_order,
              isActive: c.is_active,
              activeProductCount: countMap.get(c.id) || 0,
            })),
          };
        }
      )
  );

  // 5. create_product
  server.registerTool(
    'create_product',
    {
      description: 'Create a new product with retail price, wholesale trade pack price, and initial stock.',
      inputSchema: {
        name: z.string().trim().min(1).max(160),
        categoryId: z.string().uuid('categoryId must be a valid category UUID'),
        code: z.string().trim().min(1).max(40),
        barcode: z.string().trim().max(64).optional(),
        shortLine: z.string().trim().max(140).optional(),
        description: z.string().trim().min(1),
        features: z.array(z.string().trim()).default([]),
        retailPricePence: z.number().int().positive('retailPricePence must be > 0'),
        wholesalePackPricePence: z.number().int().positive('wholesalePackPricePence must be > 0'),
        unitsPerPack: z.number().int().min(1).default(6),
        minPacks: z.number().int().min(1).default(1),
        initialPacksInStock: z.number().int().min(0).default(0),
        lowStockAt: z.number().int().min(0).default(10),
        visibleToPublic: z.boolean().default(true),
        visibleToTrade: z.boolean().default(true),
        isBestSeller: z.boolean().default(false),
        isNewArrival: z.boolean().default(false),
        slug: z.string().trim().optional(),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'create_product', requiredScope: 'mcp:write', actionType: 'write', args },
        async (input) => {
          const supabase = createAdminClient();
          const productId = crypto.randomUUID();
          const baseSlug = slugify(input.slug || input.name) || `product-${Date.now()}`;

          // Ensure category exists
          const { data: cat } = await supabase
            .from('categories')
            .select('id')
            .eq('id', input.categoryId)
            .maybeSingle();
          if (!cat) {
            throw new Error(`Category not found: ${input.categoryId}`);
          }

          const shortLine =
            input.shortLine?.trim() || input.description.split('\n')[0].slice(0, 140);

          const { error: prodErr } = await supabase.from('products').insert({
            id: productId,
            name: input.name,
            slug: baseSlug,
            code: input.code,
            barcode: input.barcode || null,
            category_id: input.categoryId,
            short_line: shortLine,
            description: input.description,
            features: input.features.filter(Boolean),
            retail_price_pence: input.retailPricePence,
            visible_to_public: input.visibleToPublic,
            visible_to_trade: input.visibleToTrade,
            is_best_seller: input.isBestSeller,
            is_new_arrival: input.isNewArrival,
            is_active: true,
          });
          if (prodErr) throw new Error(prodErr.message);

          const { error: tradeErr } = await supabase.from('product_trade_prices').insert({
            product_id: productId,
            wholesale_pack_price_pence: input.wholesalePackPricePence,
            units_per_pack: input.unitsPerPack,
            min_packs: input.minPacks,
          });
          if (tradeErr) throw new Error(tradeErr.message);

          const { error: stockErr } = await supabase.from('stock').insert({
            product_id: productId,
            packs_in_stock: input.initialPacksInStock,
            low_stock_at: input.lowStockAt,
          });
          if (stockErr) throw new Error(stockErr.message);

          return {
            created: true,
            productId,
            slug: baseSlug,
            name: input.name,
            retailPriceFormatted: formatPenceGbp(input.retailPricePence),
            wholesalePackPriceFormatted: formatPenceGbp(input.wholesalePackPricePence),
            packsInStock: input.initialPacksInStock,
          };
        }
      )
  );

  // 6. update_product
  server.registerTool(
    'update_product',
    {
      description: 'Update non-pricing product metadata, visibility, category, or trade pack configuration.',
      inputSchema: {
        productId: z.string().uuid('productId must be a valid UUID'),
        name: z.string().trim().min(1).max(160).optional(),
        code: z.string().trim().min(1).max(40).optional(),
        barcode: z.string().trim().max(64).nullable().optional(),
        categoryId: z.string().uuid().optional(),
        shortLine: z.string().trim().max(140).optional(),
        description: z.string().trim().min(1).optional(),
        features: z.array(z.string().trim()).optional(),
        visibleToPublic: z.boolean().optional(),
        visibleToTrade: z.boolean().optional(),
        isBestSeller: z.boolean().optional(),
        isNewArrival: z.boolean().optional(),
        isActive: z.boolean().optional(),
        unitsPerPack: z.number().int().min(1).optional(),
        minPacks: z.number().int().min(1).optional(),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'update_product', requiredScope: 'mcp:write', actionType: 'write', args },
        async (input) => {
          const supabase = createAdminClient();
          const { data: existing, error: fetchErr } = await supabase
            .from('products')
            .select('id, name')
            .eq('id', input.productId)
            .maybeSingle();

          if (fetchErr) throw new Error(fetchErr.message);
          if (!existing) throw new Error(`Product not found: ${input.productId}`);

          const updatePayload: Database['public']['Tables']['products']['Update'] = {
            updated_at: new Date().toISOString(),
          };
          if (input.name !== undefined) updatePayload.name = input.name;
          if (input.code !== undefined) updatePayload.code = input.code;
          if (input.barcode !== undefined) updatePayload.barcode = input.barcode;
          if (input.categoryId !== undefined) updatePayload.category_id = input.categoryId;
          if (input.shortLine !== undefined) updatePayload.short_line = input.shortLine;
          if (input.description !== undefined) updatePayload.description = input.description;
          if (input.features !== undefined) updatePayload.features = input.features.filter(Boolean);
          if (input.visibleToPublic !== undefined) updatePayload.visible_to_public = input.visibleToPublic;
          if (input.visibleToTrade !== undefined) updatePayload.visible_to_trade = input.visibleToTrade;
          if (input.isBestSeller !== undefined) updatePayload.is_best_seller = input.isBestSeller;
          if (input.isNewArrival !== undefined) updatePayload.is_new_arrival = input.isNewArrival;
          if (input.isActive !== undefined) updatePayload.is_active = input.isActive;

          const { error: updErr } = await supabase
            .from('products')
            .update(updatePayload)
            .eq('id', input.productId);
          if (updErr) throw new Error(updErr.message);

          if (input.unitsPerPack !== undefined || input.minPacks !== undefined) {
            const tradeUpdate: Database['public']['Tables']['product_trade_prices']['Update'] = {
              updated_at: new Date().toISOString(),
            };
            if (input.unitsPerPack !== undefined) tradeUpdate.units_per_pack = input.unitsPerPack;
            if (input.minPacks !== undefined) tradeUpdate.min_packs = input.minPacks;

            const { error: tradeErr } = await supabase
              .from('product_trade_prices')
              .update(tradeUpdate)
              .eq('product_id', input.productId);
            if (tradeErr) throw new Error(tradeErr.message);
          }

          return {
            updated: true,
            productId: input.productId,
            updatedFields: Object.keys(updatePayload).filter((k) => k !== 'updated_at'),
          };
        }
      )
  );

  // 7. update_product_price (Requires explicit confirmation)
  server.registerTool(
    'update_product_price',
    {
      description:
        'Update retail price, special offer price, or wholesale pack price for a product. Requires confirm=true.',
      inputSchema: {
        productId: z.string().uuid('productId must be a valid UUID'),
        retailPricePence: z.number().int().positive().optional(),
        wholesalePackPricePence: z.number().int().positive().optional(),
        isSpecialOffer: z.boolean().optional(),
        offerPricePence: z.number().int().positive().nullable().optional(),
        confirm: z.boolean().describe('Must be true to confirm price modification'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'update_product_price', requiredScope: 'mcp:write', actionType: 'write', args },
        async (input) => {
          if (!input.confirm) {
            throw new Error(
              'Confirmation required: pass confirm=true to update product pricing.'
            );
          }
          if (
            input.retailPricePence === undefined &&
            input.wholesalePackPricePence === undefined &&
            input.isSpecialOffer === undefined &&
            input.offerPricePence === undefined
          ) {
            throw new Error('At least one price field must be provided.');
          }

          const supabase = createAdminClient();
          const { data: before } = await supabase
            .from('products')
            .select(
              'id, name, retail_price_pence, is_special_offer, offer_price_pence, product_trade_prices(wholesale_pack_price_pence)'
            )
            .eq('id', input.productId)
            .maybeSingle();

          if (!before) throw new Error(`Product not found: ${input.productId}`);

          const prodUpdate: Database['public']['Tables']['products']['Update'] = {
            updated_at: new Date().toISOString(),
          };
          if (input.retailPricePence !== undefined) prodUpdate.retail_price_pence = input.retailPricePence;
          if (input.isSpecialOffer !== undefined) prodUpdate.is_special_offer = input.isSpecialOffer;
          if (input.offerPricePence !== undefined) prodUpdate.offer_price_pence = input.offerPricePence;

          const { error: prodErr } = await supabase
            .from('products')
            .update(prodUpdate)
            .eq('id', input.productId);
          if (prodErr) throw new Error(prodErr.message);

          if (input.wholesalePackPricePence !== undefined) {
            const { error: tradeErr } = await supabase
              .from('product_trade_prices')
              .upsert(
                {
                  product_id: input.productId,
                  wholesale_pack_price_pence: input.wholesalePackPricePence,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'product_id' }
              );
            if (tradeErr) throw new Error(tradeErr.message);
          }

          return {
            updated: true,
            productId: input.productId,
            productName: before.name,
            previousRetailPrice: formatPenceGbp(before.retail_price_pence),
            newRetailPrice: formatPenceGbp(input.retailPricePence ?? before.retail_price_pence),
            newWholesalePackPrice:
              input.wholesalePackPricePence !== undefined
                ? formatPenceGbp(input.wholesalePackPricePence)
                : undefined,
          };
        }
      )
  );

  // 8. delete_product (Restricted & Confirmation Required)
  server.registerTool(
    'delete_product',
    {
      description:
        'Restricted destructive tool: deactivate (soft-delete) or permanently delete a product. Requires confirm=true and confirmProductCode matching the product code.',
      inputSchema: {
        productId: z.string().uuid('productId must be a valid UUID'),
        confirm: z.boolean().describe('Must be true to proceed'),
        confirmProductCode: z
          .string()
          .trim()
          .min(1, 'Must provide the exact product code to confirm deletion'),
        hardDelete: z
          .boolean()
          .default(false)
          .describe('If false (default), archives/deactivates the product safely. Hard delete fails if orders reference this product.'),
      },
    },
    async (args) =>
      executeMcpTool(
        ctx,
        { toolName: 'delete_product', requiredScope: 'mcp:write', actionType: 'destructive', args },
        async ({ productId, confirm, confirmProductCode, hardDelete }) => {
          if (!confirm) {
            throw new Error('Confirmation required: pass confirm=true to delete a product.');
          }

          const supabase = createAdminClient();
          const { data: existing, error: fetchErr } = await supabase
            .from('products')
            .select('id, name, code')
            .eq('id', productId)
            .maybeSingle();

          if (fetchErr) throw new Error(fetchErr.message);
          if (!existing) throw new Error(`Product not found: ${productId}`);

          if (existing.code.trim().toLowerCase() !== confirmProductCode.trim().toLowerCase()) {
            throw new Error(
              `Confirmation code mismatch: provided "${confirmProductCode}" does not match product code "${existing.code}".`
            );
          }

          if (!hardDelete) {
            const { error: softErr } = await supabase
              .from('products')
              .update({
                is_active: false,
                visible_to_public: false,
                visible_to_trade: false,
                updated_at: new Date().toISOString(),
              })
              .eq('id', productId);

            if (softErr) throw new Error(softErr.message);

            return {
              deleted: true,
              mode: 'soft_delete',
              productId,
              name: existing.name,
              message: 'Product deactivated and hidden from public and trade storefronts.',
            };
          }

          // Check order_items before hard deleting to protect historical order integrity
          const { count: orderItemRefs } = await supabase
            .from('order_items')
            .select('id', { count: 'exact', head: true })
            .eq('product_id', productId);

          if ((orderItemRefs || 0) > 0) {
            throw new Error(
              `Cannot hard-delete product "${existing.name}" because it is referenced by ${orderItemRefs} historical order item(s). Use hardDelete=false to archive it safely.`
            );
          }

          const { error: delErr } = await supabase.from('products').delete().eq('id', productId);
          if (delErr) throw new Error(delErr.message);

          return {
            deleted: true,
            mode: 'hard_delete',
            productId,
            name: existing.name,
          };
        }
      )
  );
}
