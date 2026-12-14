import React from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getProduct, getProducts, getCategories } from '@/lib/data';
import { createClient } from '@/lib/supabase/server';
import { ProductPublicView } from '@/components/product/ProductPublicView';

export const dynamic = 'force-dynamic';

interface ProductPageProps {
  params: {
    slug: string;
  };
}

async function isApprovedTradeSession(): Promise<boolean> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl || supabaseUrl.includes('placeholder')) {
      return false;
    }
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;

    const { data: prof } = await supabase
      .from('profiles')
      .select('role, status')
      .eq('id', user.id)
      .maybeSingle();

    return prof?.role === 'trade' && prof?.status === 'approved';
  } catch {
    return false;
  }
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const product = await getProduct(params.slug);
  if (!product) {
    return {
      title: 'Product Not Found',
    };
  }

  return {
    title: `${product.name} | Bits N Bobs`,
    description: product.description || product.shortLine,
    openGraph: {
      title: `${product.name} | Bits N Bobs`,
      description: product.shortLine || product.name,
      images: [
        {
          url: product.images[0] || '/images/logo.png',
          width: 600,
          height: 600,
          alt: product.name,
        },
      ],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const [product, isTrade, allCategories, allProducts] = await Promise.all([
    getProduct(params.slug),
    isApprovedTradeSession(),
    getCategories(),
    getProducts(),
  ]);

  if (!product) {
    notFound();
  }

  // Enforce channel visibility
  if (isTrade && product.visibleToTrade === false) {
    notFound();
  }
  if (!isTrade && product.visibleToPublic === false) {
    notFound();
  }

  const category = allCategories.find(
    (c) =>
      c.id === product.categoryId ||
      c.slug === product.categoryId ||
      c.subCategoryIds?.includes(product.categoryId)
  );
  const categoryName = category ? category.name : 'Products';
  const categorySlug = category ? category.slug : 'all';

  const visibleProducts = allProducts.filter((p) => {
    if (p.id === product.id) return false;
    return isTrade ? p.visibleToTrade !== false : p.visibleToPublic !== false;
  });

  const sameCategoryProducts = visibleProducts.filter((p) => {
    if (p.categoryId === product.categoryId) return true;
    if (category) {
      return (
        p.categoryId === category.id ||
        p.categoryId === category.slug ||
        Boolean(category.subCategoryIds?.includes(p.categoryId))
      );
    }
    return false;
  });

  const sameCategoryIds = new Set(sameCategoryProducts.map((p) => p.id));
  const otherProducts = visibleProducts.filter((p) => !sameCategoryIds.has(p.id));
  const relatedProducts = [...sameCategoryProducts, ...otherProducts].slice(0, 5);

  // Structured Data (JSON-LD) for SEO
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: product.images.map((img) => `https://bitsnbobs.co${img}`),
    description: product.description,
    sku: product.code,
    offers: {
      '@type': 'Offer',
      url: `https://bitsnbobs.co/products/${product.slug}`,
      priceCurrency: 'GBP',
      price: (product.retailPricePence / 100).toFixed(2),
      availability:
        product.stockPacks > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: "Bits 'N' Bobs",
      },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductPublicView
        product={product}
        categoryName={categoryName}
        categorySlug={categorySlug}
        relatedProducts={relatedProducts}
        isTrade={isTrade}
      />
    </>
  );
}
