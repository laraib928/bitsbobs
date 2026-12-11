'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Product } from '@/lib/data/types';
import { formatMoney } from '@/lib/money';

interface ScrollingProductsStripProps {
  products: Product[];
}

export function ScrollingProductsStrip({ products }: ScrollingProductsStripProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);

  // Duplicate items only when enough products exist for seamless looping
  const shouldLoop = products.length >= 4;
  const displayItems = shouldLoop ? [...products, ...products] : products;

  useEffect(() => {
    const container = trackRef.current;
    if (!container || !shouldLoop || isPaused) return;

    let animId: number;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      if (container.scrollWidth > container.clientWidth) {
        // Slow smooth auto-scroll (~32px/sec)
        container.scrollLeft += (dt / 1000) * 32;
        const halfWidth = container.scrollWidth / 2;
        if (container.scrollLeft >= halfWidth) {
          container.scrollLeft -= halfWidth;
        }
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [shouldLoop, isPaused]);

  if (!products || products.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Popular products strip"
      className="bg-[#F8F8FC] border-y border-line py-7 sm:py-9"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8">
        <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
          <h2 className="m-0 text-[20px] sm:text-[26px] font-extrabold font-stretch-110 text-navy-deep">
            Browse our range
          </h2>
          <Link
            href="/shop"
            className="text-[14px] font-bold text-brand-navy hover:text-brand-red no-underline transition-colors"
          >
            View all products &rarr;
          </Link>
        </div>

        <div
          ref={trackRef}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
          className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 scroll-smooth [scrollbar-width:thin]"
        >
          {displayItems.map((product, idx) => {
            const imgPath =
              product.images?.[0] || '/images/false-nails.jpg';
            const hasOffer =
              product.flags?.specialOffer &&
              typeof product.offerPricePence === 'number' &&
              product.offerPricePence > 0;
            const activePrice = hasOffer
              ? product.offerPricePence!
              : product.retailPricePence;

            return (
              <Link
                key={`${product.id}-${idx}`}
                href={`/products/${product.slug}`}
                className="flex-none w-[160px] sm:w-[190px] bg-white border border-line rounded-[16px] p-3 flex flex-col gap-2.5 no-underline text-ink hover:border-brand-navy hover:shadow-md transition-all group"
              >
                <div className="relative w-full aspect-square bg-white rounded-[12px] overflow-hidden border border-[#F0EFF8] p-2">
                  <Image
                    src={imgPath}
                    alt={product.name}
                    fill
                    sizes="(max-width: 640px) 160px, 190px"
                    className="object-contain p-1.5 group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="flex flex-col gap-1 mt-auto">
                  <span className="text-[13px] sm:text-[14px] font-bold text-ink line-clamp-2 leading-snug group-hover:text-brand-navy">
                    {product.name}
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[15px] font-extrabold text-brand-red">
                      {formatMoney(activePrice)}
                    </span>
                    {hasOffer && (
                      <span className="text-[12px] text-muted line-through">
                        {formatMoney(product.retailPricePence)}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
