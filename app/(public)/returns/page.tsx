import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SITE_CONFIG } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Returns & Refunds | Bits N Bobs',
  description: 'How to return faulty, damaged, or unwanted items to Bits N Bobs.',
};

export default function ReturnsPage() {
  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-8 py-10 sm:py-14 flex flex-col gap-6">
      <p className="m-0 text-[14px] text-muted">
        <Link href="/" className="text-brand-navy hover:text-brand-red no-underline">Home</Link> / Returns
      </p>
      <h1 className="m-0 text-[34px] sm:text-[42px] font-extrabold font-stretch-110 text-navy-deep">
        Returns &amp; Refunds
      </h1>
      <div className="bg-white border border-line rounded-[18px] p-6 sm:p-8 flex flex-col gap-5 text-[16px] leading-relaxed text-text-2">
        <p className="m-0">
          We pack every order carefully, but if anything arrives damaged, faulty, or incorrect, please contact us within 14 days of delivery with your order number and we will arrange a replacement or refund.
        </p>
        <p className="m-0">
          Unwanted unopened items in their original condition can be returned within 14 days of receipt. Please reach out to our support team before sending items back so we can issue a return reference.
        </p>
        <p className="m-0">
          Contact us on <a href={SITE_CONFIG.telLink} className="text-brand-navy font-bold">{SITE_CONFIG.phone}</a> or <a href={`mailto:${SITE_CONFIG.email}`} className="text-brand-navy font-bold">{SITE_CONFIG.email}</a>.
        </p>
      </div>
    </div>
  );
}
