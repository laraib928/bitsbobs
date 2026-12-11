'use client';

import React, { useState } from 'react';
import { Category } from '@/lib/data/types';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { ChevronDownIcon } from '@/components/ui/Icons';

interface ShopByCategoryGridProps {
  categories: Category[];
  baseHref?: string;
}

export function ShopByCategoryGrid({
  categories,
  baseHref = '/shop',
}: ShopByCategoryGridProps) {
  const [expanded, setExpanded] = useState(false);

  const count = categories.length;
  // Hide the toggle button on breakpoints where every category fits in the first row
  // Mobile (<640px): 2 cols, Tablet (640-1023px): 3 cols, Desktop (>=1024px): 6 cols
  const buttonVisibilityClass =
    count <= 2
      ? 'hidden'
      : count <= 3
        ? 'sm:hidden'
        : count <= 6
          ? 'lg:hidden'
          : '';

  return (
    <div className="flex flex-col gap-6">
      <div
        id="shop-by-category-grid"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4"
      >
        {categories.map((category, idx) => {
          let visibilityClass = '';
          if (!expanded) {
            if (idx >= 6) {
              visibilityClass = 'hidden';
            } else if (idx >= 3) {
              visibilityClass = 'hidden lg:block';
            } else if (idx >= 2) {
              visibilityClass = 'hidden sm:block';
            }
          } else if (idx >= 2) {
            visibilityClass = 'animate-category-reveal';
          }

          return (
            <div key={category.id} className={visibilityClass}>
              <CategoryCard category={category} baseHref={baseHref} />
            </div>
          );
        })}
      </div>

      {count > 2 && (
        <div className={`flex justify-center ${buttonVisibilityClass}`}>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-controls="shop-by-category-grid"
            className="inline-flex items-center justify-center gap-2 h-11 min-h-[44px] px-6 rounded-full border-2 border-navy-deep bg-white hover:bg-navy-deep text-navy-deep hover:text-white font-bold text-[14px] sm:text-[15px] cursor-pointer transition-colors shadow-sm"
          >
            <span>{expanded ? 'See less' : 'See more'}</span>
            <ChevronDownIcon
              size={18}
              className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      )}
    </div>
  );
}
