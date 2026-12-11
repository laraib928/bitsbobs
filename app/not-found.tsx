import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Page Not Found | Bits N Bobs',
  description: "Sorry, we couldn't find the page you were looking for.",
};

export default function NotFound() {
  return (
    <div className="min-h-[70vh] bg-[#F8F8FC] flex items-center justify-center px-4 py-16">
      <div className="max-w-[560px] w-full bg-white border border-line rounded-[24px] p-8 sm:p-12 text-center shadow-sm flex flex-col items-center gap-5">
        <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#FFEC00] text-[#14112E] text-[13px] font-extrabold uppercase tracking-wider">
          404 &bull; Page not found
        </span>
        <h1 className="m-0 text-[32px] sm:text-[40px] font-extrabold font-stretch-110 text-navy-deep leading-tight">
          We couldn&apos;t find that page
        </h1>
        <p className="m-0 text-[16px] text-text-2 leading-relaxed">
          The page you&apos;re looking for may have moved or no longer exists. Use the buttons below to head back home or browse our full product range.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 w-full">
          <Link
            href="/"
            className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-navy-deep hover:bg-brand-navy text-white no-underline font-extrabold text-[15px] transition-colors"
          >
            Back to Home
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-brand-red hover:bg-[#c50410] text-white no-underline font-extrabold text-[15px] transition-colors"
          >
            Browse Shop
          </Link>
        </div>
      </div>
    </div>
  );
}
