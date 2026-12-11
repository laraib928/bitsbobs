/**
 * Build /data/products.csv from /data/shopify-products.json
 * Also writes validation report + category membership.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');

const EXISTING = [
  { code: '321', name: 'Hair Grips', slug: 'hair-grips' },
  { code: '307', name: 'Nit Combs', slug: 'nit-combs' },
  { code: '309', name: 'Nail Scissors', slug: 'nail-scissors' },
  { code: '314', name: 'Birthday Candles', slug: 'birthday-candles' },
  { code: '302', name: 'False Nails', slug: 'false-nails' },
  { code: '318', name: 'Large Vent Brush', slug: 'large-vent-brush' },
  { code: '305', name: 'Nail File Sapphire', slug: 'nail-file-sapphire' },
  { code: '308', name: 'Stainless Steel Toenail Clippers', slug: 'stainless-steel-toenail-clippers' },
  { code: '335', name: 'Paint Brush', slug: 'paint-brush' },
  { code: '340', name: 'Waiter\'s Friend Opener', slug: 'waiters-friend-opener' },
  { code: '304', name: 'Nail Glue', slug: 'nail-glue' },
  { code: '312', name: 'Gents Comb', slug: 'gents-comb' },
  { code: '303', name: 'Nail Emery Boards, pack of 5', slug: 'nail-emery-boards-pack-of-5' },
  { code: '306', name: 'Tweezers', slug: 'tweezers' },
  { code: '301', name: 'Stainless Steel Fingernail Clippers', slug: 'stainless-steel-fingernail-clippers' },
  { code: '317', name: 'Radial Hair Brush', slug: 'radial-hair-brush' },
  { code: '315', name: 'Handle Comb', slug: 'handle-comb' },
  { code: '341', name: 'Potato Peeler', slug: 'potato-peeler' },
];

const EXISTING_CODES = new Set(EXISTING.map((p) => p.code));

const SITE_CATEGORIES = [
  'Cosmetics',
  'Household',
  'DIY',
  'Kitchenware',
  'Hair Products',
  'Party',
  'First Aid',
  'Hardware',
  'Stationery',
];

/** Prefer these collection handles for category assignment (exclude mega-collections). */
const COLLECTION_PRIORITY = [
  'cosmetics',
  'hair-products',
  'first-aid',
  'party',
  'kitchenware',
  'stationery',
  'stationary',
  'diy-1',
  'hardware',
  'household',
  'haberdashery',
  'electrical',
  'nursery',
  'laces',
  'jewellery',
  'stands',
];

const COLLECTION_TO_SITE = {
  cosmetics: 'Cosmetics',
  'hair-products': 'Hair Products',
  'first-aid': 'First Aid',
  party: 'Party',
  kitchenware: 'Kitchenware',
  stationery: 'Stationery',
  stationary: 'Stationery',
  'diy-1': 'DIY',
  diy: 'DIY',
  hardware: 'Hardware',
  household: 'Household',
  // Unmapped / need user decision:
  haberdashery: null,
  electrical: null,
  nursery: null,
  laces: null,
  jewellery: null,
  stands: null,
  candy: null,
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&pound;/gi, '£')
    .replace(/&#163;/g, '£')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCode(product) {
  const rawSku = String(product.variants?.[0]?.sku || '').trim();
  const skuDigits = rawSku.match(/(\d{2,4})\s*$/);
  if (skuDigits) return skuDigits[1];

  const handle = String(product.handle || '');
  // e.g. hairgrips-321-x6, birthday-candles-431-x6, nail-glue-x6 (no code)
  const handleCode = handle.match(/(?:^|-)(\d{2,4})(?:-x6)?$/i);
  if (handleCode) return handleCode[1];

  const mid = handle.match(/-(\d{2,4})-/);
  if (mid) return mid[1];

  return '';
}

function extractRrpPounds(bodyHtml) {
  const text = stripHtml(bodyHtml);
  // RRP:£0.99 or RRP: £1.99 or RRP £0.99
  const m = text.match(/RRP\s*:?\s*(?:\u00a3|£|GBP)?\s*(\d+(?:\.\d{1,2})?)/i);
  if (!m) return null;
  return m[1];
}

function extractUnitsPerPack(bodyHtml) {
  const text = stripHtml(bodyHtml);
  const m =
    text.match(/packs?\s+of\s+(\d+)/i) ||
    text.match(/supplied\s+in\s+packs?\s+of\s+(\d+)/i) ||
    text.match(/comes\s+in\s+packs?\s+of\s+(\d+)/i) ||
    text.match(/sold\s+in\s+packs?\s+of\s+(\d+)/i);
  if (m) return Number(m[1]);
  return 6;
}

function slugFromHandle(handle, code) {
  let slug = String(handle || '')
    .toLowerCase()
    .replace(/-x-?6$/i, '')
    .replace(/-x6$/i, '');
  if (code) {
    // remove trailing -CODE
    const re = new RegExp(`-${code}$`);
    slug = slug.replace(re, '');
  }
  slug = slug
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
  return slug || handle;
}

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'BitsNBobs-CatalogueImport/1.0 (authorized by site owner)',
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function loadCollectionMembership() {
  const meta = await fetchJson('https://bitsnbobs.co/collections.json?limit=250');
  fs.writeFileSync(
    path.join(dataDir, 'shopify-collections-meta.json'),
    JSON.stringify(meta, null, 2)
  );

  /** @type {Map<string, string[]>} handle -> collection handles */
  const membership = new Map();

  for (const col of meta.collections || []) {
    // Skip mega / non-category collections
    if (['shop', 'diy', 'frontpage', 'smart-collection'].includes(col.handle)) continue;

    let page = 1;
    for (;;) {
      const url = `https://bitsnbobs.co/collections/${col.handle}/products.json?limit=250&page=${page}`;
      process.stdout.write(`  collection ${col.handle} page ${page}...\n`);
      const data = await fetchJson(url);
      const list = data.products || [];
      if (list.length === 0) break;
      for (const p of list) {
        const arr = membership.get(p.handle) || [];
        arr.push(col.handle);
        membership.set(p.handle, arr);
      }
      page += 1;
      await sleep(800);
    }
  }

  fs.writeFileSync(
    path.join(dataDir, 'shopify-collection-membership.json'),
    JSON.stringify(Object.fromEntries(membership), null, 2)
  );
  return membership;
}

function pickCategory(collectionHandles) {
  const ordered = COLLECTION_PRIORITY.filter((h) => collectionHandles.includes(h));
  for (const h of ordered) {
    const mapped = COLLECTION_TO_SITE[h];
    if (mapped) return { category: mapped, source: h, needsDecision: false };
  }
  for (const h of ordered) {
    if (COLLECTION_TO_SITE[h] === null) {
      return { category: h, source: h, needsDecision: true };
    }
  }
  if (collectionHandles.length) {
    return {
      category: collectionHandles[0],
      source: collectionHandles[0],
      needsDecision: true,
    };
  }
  return { category: '', source: '', needsDecision: true };
}

function ensureUniqueSlug(base, used) {
  let slug = base;
  let n = 2;
  while (used.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  used.add(slug);
  return slug;
}

async function main() {
  const raw = JSON.parse(
    fs.readFileSync(path.join(dataDir, 'shopify-products.json'), 'utf8')
  );
  const products = raw.products || [];
  console.log(`Loaded ${products.length} Shopify products`);

  console.log('Fetching collection membership...');
  const membership = await loadCollectionMembership();

  const usedSlugs = new Set(EXISTING.map((p) => p.slug));
  const rows = [];
  const codeMap = new Map(); // code -> rows

  for (const p of products) {
    const code = extractCode(p);
    const name = String(p.title || '').trim();
    const baseSlug = slugFromHandle(p.handle, code);
    const slug = ensureUniqueSlug(baseSlug, usedSlugs);
    const cols = membership.get(p.handle) || [];
    const catInfo = pickCategory(cols);
    const trade = p.variants?.[0]?.price ?? '';
    const rrp = extractRrpPounds(p.body_html);
    const units = extractUnitsPerPack(p.body_html);
    const description = stripHtml(p.body_html);
    const image_url = p.images?.[0]?.src || p.image?.src || '';
    const in_stock = Boolean(p.variants?.[0]?.available);

    const row = {
      code,
      name,
      slug,
      handle: p.handle,
      category: catInfo.category,
      category_source: catInfo.source,
      category_needs_decision: catInfo.needsDecision ? 'yes' : 'no',
      collections: cols.join('|'),
      trade_pack_price: trade,
      retail_price: rrp == null ? '' : rrp,
      units_per_pack: units,
      description,
      image_url,
      in_stock: in_stock ? 'true' : 'false',
      existing_match: EXISTING_CODES.has(code) ? 'yes' : 'no',
      sku_raw: String(p.variants?.[0]?.sku || ''),
    };
    rows.push(row);
    if (code) {
      if (!codeMap.has(code)) codeMap.set(code, []);
      codeMap.get(code).push(row);
    }
  }

  // CSV (requested columns + extras for review)
  const headers = [
    'code',
    'name',
    'slug',
    'category',
    'trade_pack_price',
    'retail_price',
    'units_per_pack',
    'description',
    'image_url',
    'in_stock',
    'handle',
    'sku_raw',
    'category_source',
    'category_needs_decision',
    'collections',
    'existing_match',
  ];
  const csvLines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')),
  ];
  fs.writeFileSync(path.join(dataDir, 'products.csv'), csvLines.join('\n'), 'utf8');
  console.log(`Wrote data/products.csv (${rows.length} rows)`);

  // --- Matching report ---
  console.log('\n=== EXISTING PRODUCT CODE MATCHES ===');
  const matches = [];
  const conflicts = [];
  for (const ex of EXISTING) {
    const shopifyRows = codeMap.get(ex.code) || [];
    if (shopifyRows.length === 0) {
      conflicts.push({
        type: 'existing_code_not_on_shopify',
        existing: ex,
        shopify: null,
      });
      console.log(`NO MATCH on Shopify for existing ${ex.code} ${ex.name}`);
      continue;
    }
    for (const s of shopifyRows) {
      const nameClose =
        s.name.toLowerCase().includes(ex.name.toLowerCase().split(' ')[0]) ||
        ex.name.toLowerCase().includes(s.name.toLowerCase().split(' ')[0]);
      matches.push({ existing: ex, shopify: s, nameClose });
      console.log(
        `MATCH code ${ex.code}: site "${ex.name}" (${ex.slug}) <-> Shopify "${s.name}" (${s.handle}) sku="${s.sku_raw}"`
      );
      if (!nameClose) {
        conflicts.push({
          type: 'same_code_different_name',
          existing: ex,
          shopify: s,
        });
        console.log(`  !! NAME CONFLICT for code ${ex.code}`);
      }
    }
  }

  // Also find Shopify products that look like existing by name but different code
  console.log('\n=== POSSIBLE NAME MATCHES WITH DIFFERENT CODES ===');
  for (const ex of EXISTING) {
    const needle = ex.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    for (const r of rows) {
      if (r.code === ex.code) continue;
      const hay = r.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (
        hay === needle ||
        hay.includes(needle) ||
        needle.includes(hay) ||
        (ex.slug && r.handle.includes(ex.slug.replace(/-/g, '')))
      ) {
        console.log(
          `NAME~ code site ${ex.code} "${ex.name}" vs Shopify ${r.code || '(none)'} "${r.name}" (${r.handle})`
        );
        conflicts.push({
          type: 'same_name_different_code',
          existing: ex,
          shopify: r,
        });
      }
    }
  }

  // Validation
  const missingCodes = rows.filter((r) => !r.code);
  const missingRrp = rows.filter((r) => !r.retail_price);
  const missingImage = rows.filter((r) => !r.image_url);
  const duplicateCodes = [...codeMap.entries()].filter(([, list]) => list.length > 1);
  const oddPrices = rows.filter((r) => {
    const trade = Number(r.trade_pack_price);
    const rrp = Number(r.retail_price);
    if (!r.trade_pack_price || Number.isNaN(trade)) return true;
    if (trade <= 0) return true;
    if (trade > 100 && r.handle !== '80-hook-display-stand') return true; // pack prices usually small
    if (r.retail_price && (Number.isNaN(rrp) || rrp <= 0 || rrp > 50)) return true;
    if (r.retail_price && trade > 0 && rrp * 6 < trade * 0.5) return true; // rough sanity
    return false;
  });
  const needsCat = rows.filter((r) => r.category_needs_decision === 'yes');
  const unmappedCats = [...new Set(needsCat.map((r) => r.category).filter(Boolean))];

  const report = {
    total: rows.length,
    existingCodesOnSite: EXISTING.map((e) => e.code),
    matchedExistingCodes: matches.map((m) => ({
      code: m.existing.code,
      siteName: m.existing.name,
      shopifyName: m.shopify.name,
      shopifyHandle: m.shopify.handle,
    })),
    conflicts,
    missingCodes: missingCodes.map((r) => ({ handle: r.handle, name: r.name, sku: r.sku_raw })),
    missingRrp: missingRrp.map((r) => ({ handle: r.handle, name: r.name, code: r.code })),
    missingImage: missingImage.map((r) => ({ handle: r.handle, name: r.name, code: r.code })),
    duplicateCodes: duplicateCodes.map(([code, list]) => ({
      code,
      products: list.map((r) => ({ handle: r.handle, name: r.name })),
    })),
    oddPrices: oddPrices.map((r) => ({
      handle: r.handle,
      name: r.name,
      code: r.code,
      trade_pack_price: r.trade_pack_price,
      retail_price: r.retail_price,
    })),
    categoryNeedsDecision: unmappedCats,
    categoryNeedsDecisionProducts: needsCat.map((r) => ({
      handle: r.handle,
      code: r.code,
      name: r.name,
      category: r.category,
      collections: r.collections,
    })),
    siteCategories: SITE_CATEGORIES,
    importCandidates: rows.filter((r) => r.existing_match !== 'yes').length,
    skipExisting: rows.filter((r) => r.existing_match === 'yes').length,
  };

  fs.writeFileSync(
    path.join(dataDir, 'import-validation-report.json'),
    JSON.stringify(report, null, 2)
  );

  console.log('\n=== VALIDATION SUMMARY ===');
  console.log('Total Shopify products:', rows.length);
  console.log('Skip (existing code match):', report.skipExisting);
  console.log('Import candidates:', report.importCandidates);
  console.log('Missing codes:', missingCodes.length);
  console.log('Missing RRP:', missingRrp.length);
  console.log('Missing images:', missingImage.length);
  console.log('Duplicate codes:', duplicateCodes.length);
  console.log('Odd prices:', oddPrices.length);
  console.log('Unmapped Shopify collections needing decision:', unmappedCats.join(', ') || '(none)');
  console.log('Wrote data/import-validation-report.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
