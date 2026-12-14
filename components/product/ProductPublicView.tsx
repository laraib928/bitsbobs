'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Product } from '@/lib/data/types';
import { formatMoney } from '@/lib/money';
import { useCartStore } from '@/lib/cart/store';
import { ArrowRightIcon, BasketIcon } from '@/components/ui/Icons';

interface ProductPublicViewProps {
  product: Product;
  categoryName: string;
  categorySlug: string;
  relatedProducts: Product[];
  isTrade?: boolean;
}

function ProductImageFallback({ alt }: { alt: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center p-6 select-none">
      <Image
        src="/images/logo.png"
        alt={alt}
        width={120}
        height={36}
        className="w-28 h-auto opacity-30"
      />
      <span className="text-[12px] font-medium text-muted">
        Image coming soon
      </span>
    </div>
  );
}

export function ProductPublicView({
  product,
  categoryName,
  categorySlug,
  relatedProducts,
  isTrade = false,
}: ProductPublicViewProps) {
  const minQty = isTrade ? Math.max(1, product.minPacks || 1) : 1;
  const maxQty = Math.max(0, product.stockPacks);
  const isOutOfStock = maxQty <= 0;
  const isLowStock = !isOutOfStock && maxQty <= product.lowStockAt;

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [quantity, setQuantity] = useState(minQty);
  const [justAdded, setJustAdded] = useState(false);

  const addPublicItem = useCartStore((state) => state.addPublicItem);
  const tradeItems = useCartStore((state) => state.tradeItems);
  const setTradePacks = useCartStore((state) => state.setTradePacks);

  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : [];
  const currentImage = images[selectedImageIndex] || images[0] || '';
  const hasCurrentImage = Boolean(currentImage) && !failedImages[selectedImageIndex];

  const handleQuantityChange = (nextVal: number) => {
    if (isOutOfStock) return;
    const clamped = Math.min(maxQty, Math.max(minQty, nextVal));
    setQuantity(clamped);
  };

  const handleAddToBasket = () => {
    if (isOutOfStock) return;

    if (isTrade) {
      const existing = tradeItems.find((i) => i.productId === product.id);
      const nextPacks = Math.min(maxQty, (existing?.packs || 0) + quantity);
      setTradePacks(
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          image: currentImage || '/images/logo.png',
          sku: product.code,
          packPricePence: product.wholesalePackPricePence,
          retailPricePence: product.retailPricePence,
          unitsPerPack: product.unitsPerPack || 6,
        },
        nextPacks
      );
    } else {
      addPublicItem(
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          image: currentImage || '/images/logo.png',
          pricePence: product.retailPricePence,
        },
        quantity
      );
    }

    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const displayPricePence = isTrade
    ? product.wholesalePackPricePence
    : product.retailPricePence;
  const priceFormatted = formatMoney(displayPricePence, {
    allowPenceOnly: true,
  });

  const shopBase = isTrade ? '/trade/shop' : '/shop';
  const categoryHref =
    categorySlug && categorySlug !== 'all'
      ? `${shopBase}/${categorySlug}`
      : shopBase;

  const trimmedDescription = (product.description || '').trim();

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-16 flex flex-col gap-12 sm:gap-14">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-[13px] sm:text-[14px] text-muted flex items-center gap-1.5 flex-wrap">
        <Link
          href={isTrade ? '/trade/shop' : '/'}
          className="inline-flex items-center gap-1 text-navy-deep hover:text-brand-red no-underline transition-colors"
          aria-label="Home"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z" />
          </svg>
          <span className="sr-only">Home</span>
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href={categoryHref}
          className="text-muted hover:text-brand-red no-underline transition-colors"
        >
          {categoryName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink font-semibold">{product.name}</span>
      </nav>

      {/* Main 2-Column Product Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
        {/* Left: Product Image + Optional Thumbnails */}
        <div className="flex flex-col gap-3.5">
          <div className="bg-[#F8F9FB] border border-line rounded-[20px] p-6 sm:p-10 aspect-square flex items-center justify-center overflow-hidden">
            {hasCurrentImage ? (
              <Image
                src={currentImage}
                alt={product.name}
                width={480}
                height={480}
                priority
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [selectedImageIndex]: true }))
                }
                className="w-full h-full object-contain transition-opacity duration-200"
              />
            ) : (
              <ProductImageFallback alt={product.name} />
            )}
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-3 flex-wrap">
              {images.map((img, idx) => {
                const isSelected = selectedImageIndex === idx;
                return (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    aria-label={`View image ${idx + 1} of ${images.length}`}
                    aria-pressed={isSelected}
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-[12px] bg-white p-1.5 cursor-pointer flex items-center justify-center transition-all ${
                      isSelected
                        ? 'border-2 border-[#FFEC00] ring-2 ring-[#F5B700]/40'
                        : 'border border-line hover:border-muted'
                    }`}
                  >
                    {!failedImages[idx] ? (
                      <Image
                        src={img}
                        alt=""
                        width={80}
                        height={80}
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [idx]: true }))
                        }
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-muted">No image</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Stock Badge, Title, Price, Description, Stepper + CTA, Trust Row */}
        <div className="flex flex-col gap-5 lg:pt-2">
          {/* a. Stock badge */}
          <div>
            {isOutOfStock ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F2F6] text-[#6B7280] text-[13px] font-bold">
                Out of stock
              </span>
            ) : isLowStock ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-[13px] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                Low stock
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-ink text-[13px] font-bold">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-[#D97706]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                In Stock
              </span>
            )}
          </div>

          {/* b. Product name with short yellow underline accent */}
          <div>
            <h1 className="m-0 text-[30px] sm:text-[38px] lg:text-[42px] leading-[1.1] font-extrabold font-stretch-112 text-navy-deep tracking-[-0.01em]">
              {product.name}
            </h1>
            <div className="w-12 h-1 bg-[#FFEC00] rounded-full mt-3" aria-hidden="true" />
          </div>

          {/* c. Price */}
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <strong className="text-[34px] sm:text-[40px] leading-none font-extrabold text-navy-deep">
                {priceFormatted}
              </strong>
              {isTrade ? (
                <span className="text-[15px] text-muted font-medium">
                  (ex. VAT · pack of {product.unitsPerPack || 6})
                </span>
              ) : (
                <span className="text-[15px] text-muted font-medium">
                  (incl. VAT)
                </span>
              )}
            </div>
            {isTrade && (
              <p className="m-0 text-[13px] text-muted">
                RRP {formatMoney(product.retailPricePence, { allowPenceOnly: true })} each
                {minQty > 1 ? ` · Min ${minQty} packs` : ''}
              </p>
            )}
          </div>

          {/* d. Short description (hidden when empty) */}
          {trimmedDescription && (
            <p className="m-0 text-[15px] sm:text-[16px] leading-[1.6] text-text-2 max-w-[52ch]">
              {trimmedDescription}
            </p>
          )}

          {/* e. Quantity stepper + Add to basket button */}
          <div className="flex items-center gap-3 flex-wrap pt-1">
            <div className="inline-grid grid-cols-[44px_52px_44px] h-12 sm:h-[52px] border border-field-border rounded-full overflow-hidden bg-white">
              <button
                type="button"
                disabled={isOutOfStock || quantity <= minQty}
                onClick={() => handleQuantityChange(quantity - 1)}
                aria-label="Decrease quantity"
                className="border-0 bg-transparent text-[20px] font-bold text-navy-deep hover:bg-surface cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
              >
                −
              </button>
              <label className="flex">
                <span className="sr-only">Quantity</span>
                <input
                  type="number"
                  min={minQty}
                  max={isOutOfStock ? minQty : maxQty}
                  disabled={isOutOfStock}
                  value={quantity}
                  onChange={(e) =>
                    handleQuantityChange(parseInt(e.target.value, 10) || minQty)
                  }
                  className="w-full border-0 text-center font-sans font-bold text-[16px] text-ink outline-none bg-transparent disabled:text-muted"
                />
              </label>
              <button
                type="button"
                disabled={isOutOfStock || quantity >= maxQty}
                onClick={() => handleQuantityChange(quantity + 1)}
                aria-label="Increase quantity"
                className="border-0 bg-transparent text-[20px] font-bold text-navy-deep hover:bg-surface cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToBasket}
              className="flex-1 min-w-[200px] h-12 sm:h-[52px] px-6 rounded-full bg-brand-red hover:bg-[#c9000b] text-white font-extrabold text-[16px] border-0 cursor-pointer shadow-sm transition-colors flex items-center justify-center gap-2.5 disabled:bg-[#9CA3AF] disabled:cursor-not-allowed"
            >
              {!isOutOfStock && <BasketIcon size={20} />}
              <span>
                {isOutOfStock
                  ? 'Out of stock'
                  : justAdded
                    ? 'Added to basket'
                    : 'Add to basket'}
              </span>
            </button>
          </div>

          {/* f. Thin row of 3 trust items */}
          <div className="pt-4 mt-1 border-t border-line flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[13px] text-text-2">
            <span className="inline-flex items-center gap-1.5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-navy-deep shrink-0"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>Secure Payment</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-navy-deep shrink-0"
                aria-hidden="true"
              >
                <rect x="1" y="3" width="15" height="13" rx="1" />
                <path d="M16 8h4l3 3v5h-7V8z" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
              <span>Fast Delivery</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-navy-deep shrink-0"
                aria-hidden="true"
              >
                <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
              <span>24/7 Support</span>
            </span>
          </div>
        </div>
      </div>

      {/* You might also need */}
      {relatedProducts.length > 0 && (
        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-[24px] sm:text-[30px] font-extrabold font-stretch-112 text-navy-deep tracking-[-0.01em]">
              You might also need
            </h2>
            <Link
              href={categoryHref}
              className="inline-flex items-center gap-1.5 text-[14px] font-bold text-navy-deep hover:text-brand-red no-underline transition-colors whitespace-nowrap"
            >
              <span>View more</span>
              <ArrowRightIcon size={15} />
            </Link>
          </div>

          <div className="flex overflow-x-auto gap-3 pb-2 snap-x no-scrollbar md:grid md:grid-cols-5 md:gap-4 md:overflow-visible md:pb-0">
            {relatedProducts.map((rel) => {
              const relImg = rel.images?.[0];
              const relPrice = formatMoney(
                isTrade ? rel.wholesalePackPricePence : rel.retailPricePence,
                { allowPenceOnly: true }
              );
              return (
                <Link
                  key={rel.id}
                  href={`/products/${rel.slug}`}
                  className="min-w-[160px] w-[160px] sm:min-w-[180px] sm:w-[180px] md:min-w-0 md:w-auto snap-start rounded-[16px] bg-white border border-line p-3 flex flex-col gap-2.5 no-underline text-ink hover:shadow-md hover:-translate-y-0.5 transition-all"
                >
                  <div className="w-full aspect-square bg-[#F8F9FB] rounded-xl p-2 flex items-center justify-center overflow-hidden">
                    {relImg ? (
                      <Image
                        src={relImg}
                        alt={rel.name}
                        width={160}
                        height={160}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Image
                        src="/images/logo.png"
                        alt={rel.name}
                        width={80}
                        height={24}
                        className="w-16 h-auto opacity-30"
                      />
                    )}
                  </div>
                  <div className="flex flex-col gap-1 mt-auto">
                    <strong className="text-[14px] font-bold text-ink line-clamp-2 leading-snug">
                      {rel.name}
                    </strong>
                    <span className="text-[16px] font-extrabold text-navy-deep">
                      {relPrice}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <p className="m-0 text-[12px] text-muted text-center">
        Images are for illustration only. Colours and designs may vary slightly from the photographs shown.
      </p>
    </main>
  );
}
