import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_IMAGES_DIR = path.join(ROOT, 'public', 'images');
const RAW_JSON_PATH = path.join(DATA_DIR, 'shopify-products.json');
const CSV_PATH = path.join(DATA_DIR, 'products.csv');
const REPORT_PATH = path.join(DATA_DIR, 'import-report.json');

const SKIP_BY_NAME_MATCH_CODES = new Set([
  '136', // Nail Glue (existing 304)
  '139', // False Nails (existing 302)
  '431', // Birthday Candles (existing 314)
  '134', // Nail Scissors (existing 309)
  '132', // Stainless Steel Fingernail Clippers (existing 301)
  '122', // Tweezers (existing 306)
  '133', // Stainless Steel Toenail Clippers (existing 308)
]);

const NEEDS_CLIENT_INPUT_HANDLES = new Set([
  '80-hook-display-stand',
  'rack-of-40',
  'hooks',
  'small-paint-brush',
]);

const NEEDS_CLIENT_INPUT_CODES = new Set(['548']);

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const idx = trimmed.indexOf('=');
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripHtml(html) {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&pound;/gi, '£')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function extractCode(product) {
  const rawSku = (product.variants?.[0]?.sku || '').trim();
  const cleanSku = rawSku.replace(/^sku\s*:\s*/i, '').trim();
  if (cleanSku) return cleanSku;

  const handle = product.handle || '';
  const match = handle.match(/(?:^|-)(\d{3,4})(?:-|$)/);
  if (match) return match[1];

  const titleMatch = (product.title || '').match(/\b(\d{3,4})\b/);
  if (titleMatch) return titleMatch[1];
  return '';
}

function cleanSlug(handle, code) {
  let s = (handle || '').toLowerCase().trim();
  s = s.replace(/-x\d+$/i, '');
  if (code) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`-${escaped}(?=-|$)`, 'gi'), '');
    s = s.replace(new RegExp(`^${escaped}-`, 'gi'), '');
  }
  s = s.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return s || handle;
}

function extractRrp(bodyHtml) {
  if (!bodyHtml) return '';
  const text = stripHtml(bodyHtml);
  const m = text.match(/RRP\s*:?\s*£\s*(\d+(?:\.\d{1,2})?)/i);
  if (m) return Number(m[1]).toFixed(2);
  return '';
}

function extractUnitsPerPack(product, bodyText, code) {
  // Approved rule #5: 524 Pack of 3 Brass Cup Hooks is sold in packs of 6
  if (code === '524') return 6;
  const title = product.title || '';
  const handle = product.handle || '';
  const mText = `${title} ${handle} ${bodyText}`.match(/(?:pack\s*of|x)\s*(\d+)/i);
  if (mText) {
    const n = Number(mText[1]);
    if (n > 0 && n <= 100) return n;
  }
  return 6;
}

function mapCategory(rawCategory, productCode, productName, existingCategories) {
  const norm = (rawCategory || '').trim().toLowerCase();
  const bySlug = new Map(existingCategories.map((c) => [c.slug.toLowerCase(), c]));
  const byName = new Map(existingCategories.map((c) => [c.name.toLowerCase(), c]));

  // Approved rule #6: explicit mappings for Nursery, Haberdashery, and uncategorized stationery
  if (['234', '250', '233'].includes(productCode) || norm === 'nursery' || norm === 'haberdashery') {
    return bySlug.get('household') || null;
  }
  if (['440', '413'].includes(productCode)) {
    return bySlug.get('stationery') || null;
  }

  if (!norm) return null;
  if (byName.has(norm)) return byName.get(norm);
  if (bySlug.has(norm.replace(/\s+/g, '-'))) return bySlug.get(norm.replace(/\s+/g, '-'));

  if (norm === 'hair products') return bySlug.get('hair-products') || null;
  if (norm === 'cosmetics') return bySlug.get('cosmetics') || null;
  if (norm === 'diy') return bySlug.get('diy') || null;
  if (norm === 'first aid') return bySlug.get('first-aid') || null;
  if (norm === 'hardware') return bySlug.get('hardware') || null;
  if (norm === 'household') return bySlug.get('household') || null;
  if (norm === 'stationery') return bySlug.get('stationery') || null;
  if (norm === 'kitchenware') return bySlug.get('kitchenware') || null;
  if (norm === 'party') return bySlug.get('party') || null;

  return null;
}

async function downloadAndResizeImage(imageUrl, slug) {
  const fileName = `${slug}.jpg`;
  const destPath = path.join(PUBLIC_IMAGES_DIR, fileName);
  const publicPath = `/images/${fileName}`;

  if (fs.existsSync(destPath)) {
    return { ok: true, publicPath, reused: true };
  }

  const res = await fetch(imageUrl, {
    headers: { 'User-Agent': 'BitsNBobs-Catalog-Migrator/1.0' },
  });
  if (!res.ok) {
    return { ok: false, error: `HTTP ${res.status}` };
  }

  const arrBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrBuf);

  await sharp(buf)
    .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toFile(destPath);

  return { ok: true, publicPath, reused: false };
}

async function main() {
  loadEnvLocal();
  const isExecute = process.argv.includes('--execute');

  if (!fs.existsSync(RAW_JSON_PATH)) {
    throw new Error(`Missing ${RAW_JSON_PATH}. Run --dry-run first to fetch Shopify JSON.`);
  }
  if (!fs.existsSync(PUBLIC_IMAGES_DIR)) {
    fs.mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
  }

  const shopifyProducts = JSON.parse(fs.readFileSync(RAW_JSON_PATH, 'utf8'));

  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const [{ data: existingProducts, error: pErr }, { data: existingCategories, error: cErr }] =
    await Promise.all([
      sb.from('products').select('id, code, name, slug, category_id'),
      sb.from('categories').select('id, name, slug, parent_id'),
    ]);

  if (pErr) throw new Error(pErr.message);
  if (cErr) throw new Error(cErr.message);

  const existingByCode = new Map(
    (existingProducts || []).map((p) => [String(p.code).trim().toLowerCase(), p])
  );
  const usedSlugs = new Set((existingProducts || []).map((p) => p.slug.toLowerCase()));

  const report = {
    mode: isExecute ? 'EXECUTE' : 'DRY_RUN',
    created: [],
    skipped: [],
    needsClientInput: [],
    noImageFound: [],
    flaggedForReview: [],
  };

  // Handle duplicate 567 (Wall plugs): prefer 8273183441192 (£3.32), skip 8163995681064 (£6.00)
  const importedCodesThisRun = new Set();

  // Sort so 8273183441192 (£3.32) comes before 8163995681064 (£6.00) for code 567
  const sortedProducts = [...shopifyProducts].sort((a, b) => {
    if (a.id === 8273183441192) return -1;
    if (b.id === 8273183441192) return 1;
    return 0;
  });

  for (const sp of sortedProducts) {
    const code = extractCode(sp);
    const name = (sp.title || '').trim();
    const handle = sp.handle || '';

    // 1. Skip items flagged as needing client input
    if (NEEDS_CLIENT_INPUT_HANDLES.has(handle) || NEEDS_CLIENT_INPUT_CODES.has(code)) {
      report.needsClientInput.push({
        code: code || '(missing)',
        handle,
        name,
        reason: code === '548' ? 'Missing RRP' : 'Missing code and/or RRP',
      });
      continue;
    }

    // 2. Skip existing code matches (including 301, 304, 312 conflicts)
    if (code && existingByCode.has(code.toLowerCase())) {
      const existing = existingByCode.get(code.toLowerCase());
      report.skipped.push({
        code,
        name,
        reason: `Already exists or code conflict with existing "${existing.name}" (code ${existing.code})`,
      });
      continue;
    }

    // 3. Skip 7 name matches with different Shopify codes
    if (code && SKIP_BY_NAME_MATCH_CODES.has(code)) {
      report.skipped.push({
        code,
        name,
        reason: 'Matches existing site product by name (skipped per approval)',
      });
      continue;
    }

    // 4. Handle duplicate code 567 in Shopify
    if (code && importedCodesThisRun.has(code.toLowerCase())) {
      report.flaggedForReview.push({
        code,
        name,
        handle,
        price: sp.variants?.[0]?.price,
        reason:
          'Duplicate Shopify entry for code 567 (Wall plugs, £6.00 pack price vs £3.32 on the imported 567 entry). Skipped duplicate.',
      });
      continue;
    }

    const bodyText = stripHtml(sp.body_html || '');
    const retailPrice = extractRrp(sp.body_html || '');
    const tradePackPrice = sp.variants?.[0]?.price ? Number(sp.variants[0].price).toFixed(2) : '';
    const unitsPerPack = extractUnitsPerPack(sp, bodyText, code);
    const cols = Array.isArray(sp._collections) ? sp._collections : [];
    const mappedCat =
      cols
        .map((c) => mapCategory(c, code, name, existingCategories || []))
        .find(Boolean) || mapCategory('', code, name, existingCategories || []);

    if (!mappedCat) {
      report.flaggedForReview.push({
        code,
        name,
        reason: `Could not map category (collections: ${cols.join(', ') || 'none'})`,
      });
      continue;
    }

    if (!retailPrice || !tradePackPrice) {
      report.needsClientInput.push({
        code,
        name,
        reason: 'Missing retail or trade price',
      });
      continue;
    }

    let slug = cleanSlug(handle, code);
    if (usedSlugs.has(slug)) {
      slug = code ? `${slug}-${code.toLowerCase()}` : `${slug}-${sp.id}`;
    }
    usedSlugs.add(slug);
    if (code) importedCodesThisRun.add(code.toLowerCase());

    if (code === '567') {
      report.flaggedForReview.push({
        code: '567',
        name,
        handle,
        tradePackPrice: `£${tradePackPrice}`,
        retailPrice: `£${retailPrice}`,
        reason:
          'Imported Wall plugs (£3.32 pack price); duplicate Shopify entry wall-plugs-567-x6 (£6.00) was skipped — please verify final price.',
      });
    }

    if (code === '524') {
      report.flaggedForReview.push({
        code: '524',
        name,
        tradePackPrice: `£${tradePackPrice}`,
        retailPrice: `£${retailPrice}`,
        unitsPerPack: 6,
        reason: 'Set units_per_pack=6 per approval (3 refers to hooks per card, not packs sold).',
      });
    }

    const imageUrl = sp.images?.[0]?.src || '';
    let imagePublicPath = null;

    if (!imageUrl) {
      report.noImageFound.push({ code, name, slug });
    } else if (isExecute) {
      try {
        const imgRes = await downloadAndResizeImage(imageUrl, slug);
        if (imgRes.ok) {
          imagePublicPath = imgRes.publicPath;
        } else {
          report.noImageFound.push({ code, name, slug, error: imgRes.error });
        }
      } catch (imgErr) {
        report.noImageFound.push({ code, name, slug, error: imgErr.message });
      }
      await sleep(120); // polite image download throttle
    } else {
      imagePublicPath = `/images/${slug}.jpg`;
    }

    if (!isExecute) {
      report.created.push({ code, name, slug, category: mappedCat.name, imagePath: imagePublicPath });
      continue;
    }

    // Step 6 & 8: Insert as HIDDEN with stock = 0
    const productId = crypto.randomUUID();
    const retailPricePence = Math.round(Number(retailPrice) * 100);
    const wholesalePackPricePence = Math.round(Number(tradePackPrice) * 100);
    const shortLine = (bodyText.split('\n')[0] || name).slice(0, 140);

    const { error: prodErr } = await sb.from('products').insert({
      id: productId,
      name,
      slug,
      code,
      category_id: mappedCat.id,
      short_line: shortLine,
      description: bodyText || name,
      features: [],
      retail_price_pence: retailPricePence,
      visible_to_public: false,
      visible_to_trade: false,
      is_best_seller: false,
      is_new_arrival: false,
      is_special_offer: false,
      is_active: false,
      seo_title: `${name} | Bits N Bobs`,
    });

    if (prodErr) {
      report.flaggedForReview.push({ code, name, reason: `DB insert error: ${prodErr.message}` });
      continue;
    }

    const { error: tradeErr } = await sb.from('product_trade_prices').insert({
      product_id: productId,
      wholesale_pack_price_pence: wholesalePackPricePence,
      units_per_pack: unitsPerPack,
      min_packs: 1,
    });
    if (tradeErr) {
      report.flaggedForReview.push({ code, name, reason: `Trade price insert error: ${tradeErr.message}` });
    }

    const { error: stockErr } = await sb.from('stock').insert({
      product_id: productId,
      packs_in_stock: 0,
      low_stock_at: 10,
    });
    if (stockErr) {
      report.flaggedForReview.push({ code, name, reason: `Stock insert error: ${stockErr.message}` });
    }

    if (imagePublicPath) {
      const { error: imgDbErr } = await sb.from('product_images').insert({
        product_id: productId,
        path: imagePublicPath,
        alt: name,
        sort_order: 0,
      });
      if (imgDbErr) {
        report.flaggedForReview.push({ code, name, reason: `Image DB insert error: ${imgDbErr.message}` });
      }
    }

    report.created.push({
      id: productId,
      code,
      name,
      slug,
      category: mappedCat.name,
      retailPricePence,
      wholesalePackPricePence,
      unitsPerPack,
      imagePath: imagePublicPath,
    });
  }

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log('\n=== IMPORT REPORT SUMMARY ===');
  console.log({
    mode: report.mode,
    createdCount: report.created.length,
    skippedCount: report.skipped.length,
    needsClientInputCount: report.needsClientInput.length,
    noImageFoundCount: report.noImageFound.length,
    flaggedForReviewCount: report.flaggedForReview.length,
    reportPath: REPORT_PATH,
  });
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
