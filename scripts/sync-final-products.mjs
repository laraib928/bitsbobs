import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const XLSX_PATH = path.join(DATA_DIR, 'PRODUCTS_FILE_FOR_WEBSITE.xlsx');
const ROUNDING_CSV_PATH = path.join(DATA_DIR, 'price-rounding-review.csv');
const DRY_RUN_REPORT_PATH = path.join(DATA_DIR, 'sync-dry-run-report.json');

const EXACT_RETAIL_BY_TRADE_PENCE = new Map([
  [332, [99]],
  [402, [119]],
  [504, [149]],
  [672, [199]],
  [306, [89]],
  [599, [179]],
  [835, [249]],
]);

const UPPERCASE_TOKENS = new Set(['USB', 'UK', 'US', 'PVC', 'PTFE', 'UPVC', 'PVA', 'TV', 'DIY']);
const LOWERCASE_TOKENS = new Set(['mm']);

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

function toCleanTitleCase(raw) {
  const collapsed = String(raw || '').replace(/\s+/g, ' ').trim();
  return collapsed
    .split(' ')
    .map((word, idx) => {
      if (!word) return '';
      // Handle tokens like "75MM", "25MM", "32MM", "38MM"
      const numMm = word.match(/^(\d+)(mm)$/i);
      if (numMm) return `${numMm[1]}mm`;
      // Handle "13AMP" -> "13amp"
      if (/^13amp$/i.test(word)) return '13amp';
      // Handle "M6"
      if (/^m\d+$/i.test(word)) return word.toUpperCase();

      const upper = word.toUpperCase();
      if (upper === 'IPHONE') return 'iPhone';
      if (UPPERCASE_TOKENS.has(upper)) return upper;
      if (LOWERCASE_TOKENS.has(word.toLowerCase())) return word.toLowerCase();

      // Keep small connector words lowercase unless first word
      if (idx > 0 && ['&', 'X', 'OF', 'FOR', 'IN', 'AND'].includes(upper)) {
        return upper === '&' ? '&' : word.toLowerCase();
      }

      // Handle apostrophes like WAITER'S -> Waiter's
      return word
        .toLowerCase()
        .replace(/(^|[-'/])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
    })
    .join(' ');
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function parseExcelRows() {
  if (!fs.existsSync(XLSX_PATH)) {
    throw new Error(`Missing Excel file at ${XLSX_PATH}`);
  }
  const wb = XLSX.readFile(XLSX_PATH, { cellText: true, cellNF: true });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const ref = XLSX.utils.decode_range(ws['!ref']);

  const rawRows = [];
  for (let r = ref.s.r + 1; r <= ref.e.r; r++) {
    const cellA = ws[XLSX.utils.encode_cell({ r, c: 0 })];
    const cellB = ws[XLSX.utils.encode_cell({ r, c: 1 })];
    const cellC = ws[XLSX.utils.encode_cell({ r, c: 2 })];
    const cellD = ws[XLSX.utils.encode_cell({ r, c: 3 })];
    const cellE = ws[XLSX.utils.encode_cell({ r, c: 4 })];

    if (!cellA || cellA.v === undefined || cellA.v === null || String(cellA.v).trim() === '') {
      continue;
    }

    const code = String(cellA.v).trim();
    const rawName = String(cellB?.v ?? '').trim();
    const name = toCleanTitleCase(rawName);

    // Read BARCODE strictly as 13-digit text, never float
    let barcode = '';
    if (cellC && cellC.v !== undefined && cellC.v !== null && String(cellC.v).trim() !== '') {
      if (typeof cellC.v === 'number') {
        barcode = Math.round(cellC.v).toString().padStart(13, '0');
      } else {
        barcode = String(cellC.v).trim();
      }
    }

    const tradePrice = Number(cellE?.v ?? 0);
    const wholesalePackPricePence = Math.round(tradePrice * 100);

    const rawRetailVal = Number(cellD?.v ?? 0);
    const hasFormula = Boolean(cellD?.f);
    // Detect unrounded retail value (either formula or >2 decimal places)
    const isUnrounded =
      hasFormula || Math.abs(rawRetailVal * 100 - Math.round(rawRetailVal * 100)) > 1e-6;

    rawRows.push({
      excelRow: r + 1,
      code,
      rawName,
      name,
      barcode: barcode || null,
      rawRetailVal,
      isUnrounded,
      wholesalePackPricePence,
    });
  }

  // Build dynamic map of exact 2-decimal retail prices per trade price from sheet
  const dynamicExactMap = new Map();
  for (const [k, v] of EXACT_RETAIL_BY_TRADE_PENCE.entries()) {
    dynamicExactMap.set(k, new Set(v));
  }
  for (const row of rawRows) {
    if (!row.isUnrounded && row.rawRetailVal > 0) {
      if (!dynamicExactMap.has(row.wholesalePackPricePence)) {
        dynamicExactMap.set(row.wholesalePackPricePence, new Set());
      }
      dynamicExactMap.get(row.wholesalePackPricePence).add(Math.round(row.rawRetailVal * 100));
    }
  }

  const roundingReview = [];
  const parsedRows = rawRows.map((row) => {
    let retailPricePence = Math.round(row.rawRetailVal * 100);

    if (row.isUnrounded) {
      const candidates = Array.from(dynamicExactMap.get(row.wholesalePackPricePence) || []);
      if (candidates.length > 0) {
        const rawPence = row.rawRetailVal * 100;
        candidates.sort((a, b) => Math.abs(a - rawPence) - Math.abs(b - rawPence));
        retailPricePence = candidates[0];
      }
      roundingReview.push({
        code: row.code,
        name: row.name,
        original: row.rawRetailVal.toFixed(4),
        newPrice: (retailPricePence / 100).toFixed(2),
      });
    }

    return {
      ...row,
      retailPricePence,
    };
  });

  // Write data/price-rounding-review.csv
  const csvHeader = 'code,name,original,new';
  const csvLines = roundingReview.map((r) =>
    [r.code, r.name, r.original, r.newPrice].map(csvEscape).join(',')
  );
  fs.writeFileSync(ROUNDING_CSV_PATH, [csvHeader, ...csvLines].join('\n'), 'utf8');

  return { parsedRows, roundingReview };
}

function assignCategorySlug(row) {
  const c = Number(row.code);
  const n = row.name.toLowerCase();

  // Stands/hooks (handled in stands table, not products)
  if (['995', '996', '997'].includes(row.code)) return 'STANDS';

  // Specific rules by code range & item type
  if (c >= 100 && c <= 109) return 'household'; // Baby soother, feed teat, bottle brush
  if (c >= 110 && c <= 119) return 'first-aid'; // Bandages, dressings, strapping
  if (c === 124) return 'cosmetics'; // Cotton buds
  if (c === 155) return 'party'; // Water bomb
  if (c >= 200 && c <= 299) return 'household'; // Shoe laces, sewing kit
  if (c >= 300 && c <= 399) return 'hair-products'; // Hair net, fabric scrunchie
  if (c >= 400 && c <= 429) return 'stationery'; // Geometry set, pencil sharpener, coloured pencils, paper clips, stapler
  if (c >= 430 && c <= 438) return 'party'; // Metallic balloons, punch balloons
  if (c >= 460 && c <= 469) return 'stationery'; // Correction fluid, correction pen
  if (c >= 490 && c <= 499) return 'hardware'; // Keyrings
  if (c >= 500 && c <= 519) return 'hardware'; // USB plugs, UK-US adapter
  if (c >= 520 && c <= 529) return 'diy'; // Bath plug, hat & coat hooks
  if (c >= 530 && c <= 539) return 'kitchenware'; // Cork puller, nut cracker
  if (c >= 540 && c <= 579) {
    if (n.includes('knife')) return 'kitchenware'; // Plastic knife
    if (n.includes('pva glue')) return 'stationery'; // Kids PVA glue
    if (n.includes('suction hooks') || n.includes('door wedge')) return 'household';
    return 'diy'; // Gate hook & eye, magnetic catch, masonry nails, hex nut & bolt, picture wire, wood screws, screw caps, PTFE tape, PVA glue
  }
  if (c >= 599 && c <= 615) {
    if (n.includes('window lock') || n.includes('meter key') || n.includes('rake bolt') || n.includes('electrical connector')) {
      return 'hardware';
    }
    return 'household'; // Clothes pegs, bag clips, pet waste bags
  }
  if (c >= 650 && c <= 659) return 'diy'; // Packing tape, parcel tape, duct tape
  if (c === 670) return 'first-aid'; // First aid kit
  if (c >= 800 && c <= 899) return 'hardware'; // Charging cables, car charger, plug C type
  if (c >= 4000) return 'household'; // Hats, magic gloves

  return 'household';
}

async function main() {
  loadEnvLocal();
  const isExecute = process.argv.includes('--execute');

  const { parsedRows, roundingReview } = parseExcelRows();

  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const [{ data: dbProducts, error: pErr }, { data: dbCategories, error: cErr }, { data: dbStands, error: sErr }] =
    await Promise.all([
      sb.from('products').select('id, code, name, slug, barcode, category_id, description, retail_price_pence, is_active, product_trade_prices(wholesale_pack_price_pence, units_per_pack), product_images(path, alt)'),
      sb.from('categories').select('id, name, slug, parent_id'),
      sb.from('stands').select('*'),
    ]);

  if (pErr) throw new Error(pErr.message);
  if (cErr) throw new Error(cErr.message);
  if (sErr) throw new Error(sErr.message);

  const catBySlug = new Map(dbCategories.map((c) => [c.slug, c]));
  const dbByCode = new Map(dbProducts.map((p) => [String(p.code).trim(), p]));

  // Check Paint Brush 335 vs Paint Brushes 547
  const pb335 = dbByCode.get('335');
  const pb547 = dbByCode.get('547');

  // Simulate Step 1 code mappings in memory for dry-run accuracy
  const codeOverrides = new Map([
    ['139', '138'], // False Nails
    ['340', '530'], // Waiter's Friend Opener
    ['341', '531'], // Potato Peeler
    ['343', '341'], // Thin Pony Loops
    ['335', '547'], // Paint Brush kept as 547 (547 Paint Brushes will be hidden)
  ]);

  const missingFromFileCodes = new Set(['234', '253', '453', '140']);
  const excelByCode = new Map(parsedRows.map((r) => [r.code, r]));

  // Check duplicate codes / barcodes in Excel itself
  const excelCodeSet = new Set();
  const excelBarcodeSet = new Set();
  const duplicateExcelCodes = [];
  const duplicateExcelBarcodes = [];
  for (const r of parsedRows) {
    if (excelCodeSet.has(r.code)) duplicateExcelCodes.push(r.code);
    excelCodeSet.add(r.code);
    if (r.barcode) {
      if (excelBarcodeSet.has(r.barcode)) duplicateExcelBarcodes.push(r.barcode);
      excelBarcodeSet.add(r.barcode);
    }
  }

  // Classify matched vs new vs stands
  const matchedUpdates = [];
  const newProducts = [];
  const standItems = [];

  // Map effective DB product code after Step 1
  const effectiveDbByCode = new Map();
  for (const p of dbProducts) {
    if (p.code === '547') continue; // Old 547 Paint Brushes will be hidden in favour of 335 -> 547
    const effCode = codeOverrides.get(p.code) || p.code;
    effectiveDbByCode.set(effCode, p);
  }

  for (const row of parsedRows) {
    if (['995', '996', '997'].includes(row.code)) {
      standItems.push({
        code: row.code,
        name: row.name,
        retailPricePence: row.retailPricePence,
        wholesalePackPricePence: row.wholesalePackPricePence,
      });
      continue;
    }

    const existing = effectiveDbByCode.get(row.code);
    if (existing) {
      const oldTrade = Array.isArray(existing.product_trade_prices)
        ? existing.product_trade_prices[0]?.wholesale_pack_price_pence
        : existing.product_trade_prices?.wholesale_pack_price_pence;

      matchedUpdates.push({
        id: existing.id,
        oldCode: existing.code,
        newCode: row.code,
        oldName: existing.name,
        newName: row.name,
        oldRetailPence: existing.retail_price_pence,
        newRetailPence: row.retailPricePence,
        oldTradePence: oldTrade ?? null,
        newTradePence: row.wholesalePackPricePence,
        oldBarcode: existing.barcode,
        newBarcode: row.barcode,
      });
    } else {
      const catSlug = assignCategorySlug(row);
      const cat = catBySlug.get(catSlug);
      newProducts.push({
        code: row.code,
        name: row.name,
        slug: `${slugify(row.name)}-${row.code}`.replace(/-+/g, '-'),
        categorySlug: catSlug,
        categoryName: cat?.name || catSlug,
        categoryId: cat?.id || null,
        retailPricePence: row.retailPricePence,
        wholesalePackPricePence: row.wholesalePackPricePence,
        barcode: row.barcode,
      });
    }
  }

  const dryRunSummary = {
    mode: isExecute ? 'EXECUTE' : 'DRY_RUN',
    excelRowCount: parsedRows.length,
    roundingReviewCount: roundingReview.length,
    duplicateExcelCodes,
    duplicateExcelBarcodes,
    paintBrushComparison: {
      pb335: pb335
        ? {
            id: pb335.id,
            name: pb335.name,
            isActive: pb335.is_active,
            descLen: pb335.description?.length || 0,
            image: pb335.product_images?.[0]?.path,
          }
        : null,
      pb547: pb547
        ? {
            id: pb547.id,
            name: pb547.name,
            isActive: pb547.is_active,
            descLen: pb547.description?.length || 0,
            image: pb547.product_images?.[0]?.path,
          }
        : null,
    },
    missingFromFileToHide: Array.from(missingFromFileCodes).map((c) => ({
      code: c,
      name: dbByCode.get(c)?.name || null,
    })),
    matchedUpdatesCount: matchedUpdates.length,
    newProductsCount: newProducts.length,
    standItemsCount: standItems.length,
    standItems,
    existingStandsInDb: dbStands.map((s) => ({ id: s.id, name: s.name, slug: s.slug, fixed_price_pence: s.fixed_price_pence })),
    newProductsAssignments: newProducts.map((p) => ({
      code: p.code,
      name: p.name,
      category: p.categoryName,
      retail: `£${(p.retailPricePence / 100).toFixed(2)}`,
      trade: `£${(p.wholesalePackPricePence / 100).toFixed(2)}`,
      barcode: p.barcode || '',
    })),
    matchedUpdatesSample: matchedUpdates,
  };

  fs.writeFileSync(DRY_RUN_REPORT_PATH, JSON.stringify(dryRunSummary, null, 2), 'utf8');
  console.log('Saved price-rounding-review.csv (' + roundingReview.length + ' rows)');
  console.log('Saved sync-dry-run-report.json');

  if (!isExecute) {
    console.log(
      JSON.stringify(
        {
          excelRowCount: dryRunSummary.excelRowCount,
          roundingReviewCount: dryRunSummary.roundingReviewCount,
          duplicateExcelCodes: dryRunSummary.duplicateExcelCodes,
          duplicateExcelBarcodes: dryRunSummary.duplicateExcelBarcodes,
          paintBrushComparison: dryRunSummary.paintBrushComparison,
          missingFromFileToHide: dryRunSummary.missingFromFileToHide,
          matchedUpdatesCount: dryRunSummary.matchedUpdatesCount,
          newProductsCount: dryRunSummary.newProductsCount,
          standItemsCount: dryRunSummary.standItemsCount,
          existingStandsInDb: dryRunSummary.existingStandsInDb,
        },
        null,
        2
      )
    );
    return;
  }

  // === EXECUTE MODE ===
  const nowIso = new Date().toISOString();

  // Step 1a: Hide 335 Paint Brush (keep 547 Paint Brushes) and hide 4 missing-from-file products (234, 253, 453, 140)
  const codesToHide = ['335', '234', '253', '453', '140'];
  for (const c of codesToHide) {
    const row = dbByCode.get(c);
    if (row) {
      const { error } = await sb
        .from('products')
        .update({
          is_active: false,
          visible_to_public: false,
          visible_to_trade: false,
          updated_at: nowIso,
        })
        .eq('id', row.id);
      if (error) throw new Error(`Failed hiding code ${c}: ${error.message}`);
    }
  }
  console.log('Step 1a: Hid 335 (Paint Brush) and 4 missing-from-file items (234, 253, 453, 140).');

  // Step 1b: Safe two-pass code swaps (only if old code still exists)
  const swapSpecs = [
    { from: '139', to: '138' },
    { from: '340', to: '530' },
    { from: '341', to: '531' },
    { from: '343', to: '341' },
  ];

  const rowsToSwap = [];
  for (const s of swapSpecs) {
    const row = dbByCode.get(s.from);
    if (row) rowsToSwap.push({ id: row.id, to: s.to, from: s.from });
  }

  if (rowsToSwap.length > 0) {
    for (const item of rowsToSwap) {
      const { error } = await sb
        .from('products')
        .update({ code: `TMP-${item.id.slice(-8)}` })
        .eq('id', item.id);
      if (error) throw new Error(`Swap temp pass error (${item.from}): ${error.message}`);
    }
    for (const item of rowsToSwap) {
      const { error } = await sb
        .from('products')
        .update({ code: item.to, updated_at: nowIso })
        .eq('id', item.id);
      if (error) throw new Error(`Swap final pass error (${item.from} -> ${item.to}): ${error.message}`);
    }
    console.log(`Step 1b: Swapped ${rowsToSwap.length} product codes cleanly.`);
  } else {
    console.log('Step 1b: Code swaps already applied (idempotent skip).');
  }

  // Step 2: Update all 119 matched products (name, retail_price_pence, wholesale_pack_price_pence, units_per_pack=6, barcode)
  let updatedCount = 0;
  for (const m of matchedUpdates) {
    const { error: uErr } = await sb
      .from('products')
      .update({
        name: m.newName,
        retail_price_pence: m.newRetailPence,
        barcode: m.newBarcode,
        updated_at: nowIso,
      })
      .eq('id', m.id);
    if (uErr) throw new Error(`Update product ${m.newCode} failed: ${uErr.message}`);

    const { error: tErr } = await sb
      .from('product_trade_prices')
      .update({
        wholesale_pack_price_pence: m.newTradePence,
        units_per_pack: 6,
        updated_at: nowIso,
      })
      .eq('product_id', m.id);
    if (tErr) throw new Error(`Update trade price ${m.newCode} failed: ${tErr.message}`);

    updatedCount++;
  }
  console.log(`Step 2: Updated ${updatedCount} matched products.`);

  // Step 3a: Create 64 new hidden products (idempotent check by code)
  const { data: currentProductsAfterSwap } = await sb.from('products').select('id, code, slug');
  const existingCodesNow = new Set((currentProductsAfterSwap || []).map((p) => String(p.code).trim()));
  const existingSlugsNow = new Set((currentProductsAfterSwap || []).map((p) => p.slug));

  let createdCount = 0;
  for (const np of newProducts) {
    if (existingCodesNow.has(np.code)) continue;

    let finalSlug = np.slug;
    if (existingSlugsNow.has(finalSlug)) {
      finalSlug = `${finalSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    existingSlugsNow.add(finalSlug);

    const newId = crypto.randomUUID();
    const { error: insErr } = await sb.from('products').insert({
      id: newId,
      name: np.name,
      slug: finalSlug,
      code: np.code,
      barcode: np.barcode,
      category_id: np.categoryId,
      short_line: np.name,
      description: '',
      features: [],
      retail_price_pence: np.retailPricePence,
      visible_to_public: false,
      visible_to_trade: false,
      is_best_seller: false,
      is_new_arrival: false,
      is_special_offer: false,
      is_active: false,
      seo_title: `${np.name} | Bits N Bobs`,
    });
    if (insErr) throw new Error(`Insert product ${np.code} failed: ${insErr.message}`);

    const { error: tpErr } = await sb.from('product_trade_prices').insert({
      product_id: newId,
      wholesale_pack_price_pence: np.wholesalePackPricePence,
      units_per_pack: 6,
      min_packs: 1,
    });
    if (tpErr) throw new Error(`Insert trade price ${np.code} failed: ${tpErr.message}`);

    const { error: stErr } = await sb.from('stock').insert({
      product_id: newId,
      packs_in_stock: 100,
      low_stock_at: 10,
    });
    if (stErr) throw new Error(`Insert stock ${np.code} failed: ${stErr.message}`);

    createdCount++;
  }
  console.log(`Step 3a: Created ${createdCount} new hidden products (needs image).`);

  // Step 3b: Upsert 3 trade-only stands / hooks into stands table (is_active: false)
  const standDefs = [
    {
      code: '995',
      name: 'Display Stand 80 Hooks (Trade Only)',
      slug: 'display-stand-80-hooks-995',
      description: '80 hook retail display stand hardware (Trade Only).',
      fixed_price_pence: 10000,
    },
    {
      code: '997',
      name: 'Display Stand 60 Hooks (Trade Only)',
      slug: 'display-stand-60-hooks-997',
      description: '60 hook retail display stand hardware (Trade Only).',
      fixed_price_pence: 8000,
    },
    {
      code: '996',
      name: 'Display Hooks 15cm',
      slug: 'display-hooks-15cm-996',
      description: '15cm replacement display stand hooks (Trade Only).',
      fixed_price_pence: 80,
    },
  ];

  let standsUpserted = 0;
  for (const st of standDefs) {
    const existingStand = dbStands.find((s) => s.slug === st.slug);
    if (existingStand) {
      const { error } = await sb
        .from('stands')
        .update({
          name: st.name,
          fixed_price_pence: st.fixed_price_pence,
          is_active: false,
          updated_at: nowIso,
        })
        .eq('id', existingStand.id);
      if (error) throw new Error(`Stand update ${st.code} failed: ${error.message}`);
    } else {
      const { error } = await sb.from('stands').insert({
        name: st.name,
        slug: st.slug,
        description: st.description,
        image_path: '/images/stand.jpg',
        fixed_price_pence: st.fixed_price_pence,
        is_active: false,
      });
      if (error) throw new Error(`Stand insert ${st.code} failed: ${error.message}`);
    }
    standsUpserted++;
  }
  console.log(`Step 3b: Upserted ${standsUpserted} trade-only stand items in stands table.`);

  // Step 4: Set packs_in_stock = 100 for ALL products (keep low_stock_at as is)
  const { error: stockUpdErr } = await sb
    .from('stock')
    .update({ packs_in_stock: 100, updated_at: nowIso })
    .neq('packs_in_stock', 100);
  if (stockUpdErr) throw new Error(`Stock bulk update failed: ${stockUpdErr.message}`);
  console.log('Step 4: Set packs_in_stock = 100 for all products (low_stock_at preserved).');

  // Final verification
  const { data: finalProducts } = await sb
    .from('products')
    .select('id, code, name, barcode, is_active, visible_to_public, visible_to_trade');

  const finalCodeCounts = new Map();
  const finalBarcodeCounts = new Map();
  for (const p of finalProducts || []) {
    finalCodeCounts.set(p.code, (finalCodeCounts.get(p.code) || 0) + 1);
    if (p.barcode) {
      finalBarcodeCounts.set(p.barcode, (finalBarcodeCounts.get(p.barcode) || 0) + 1);
    }
  }

  const dupCodes = Array.from(finalCodeCounts.entries()).filter(([, c]) => c > 1);
  const dupBarcodes = Array.from(finalBarcodeCounts.entries()).filter(([, c]) => c > 1);

  const finalReport = {
    mode: 'EXECUTE',
    updatedCount,
    createdCount,
    standsUpserted,
    hiddenCount: (finalProducts || []).filter((p) => !p.is_active).length,
    liveCount: (finalProducts || []).filter((p) => p.is_active).length,
    totalProducts: (finalProducts || []).length,
    duplicateCodes: dupCodes,
    duplicateBarcodes: dupBarcodes,
    matchedChanges: matchedUpdates,
  };

  fs.writeFileSync(path.join(DATA_DIR, 'sync-final-report.json'), JSON.stringify(finalReport, null, 2));
  console.log('\n=== FINAL SYNC SUMMARY ===');
  console.log({
    updatedCount: finalReport.updatedCount,
    createdCount: finalReport.createdCount,
    standsUpserted: finalReport.standsUpserted,
    liveCount: finalReport.liveCount,
    hiddenCount: finalReport.hiddenCount,
    totalProducts: finalReport.totalProducts,
    duplicateCodes: finalReport.duplicateCodes,
    duplicateBarcodes: finalReport.duplicateBarcodes,
  });
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
