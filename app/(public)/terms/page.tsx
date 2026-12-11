import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SITE_CONFIG } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Terms & Conditions | Bits N Bobs',
  description: 'Terms and conditions for public and trade orders with Bits N Bobs.',
};

export default function TermsPage() {
  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-8 py-10 sm:py-14 flex flex-col gap-6">
      <p className="m-0 text-[14px] text-muted">
        <Link href="/" className="text-brand-navy hover:text-brand-red no-underline">Home</Link> / Terms
      </p>
      <h1 className="m-0 text-[34px] sm:text-[42px] font-extrabold font-stretch-110 text-navy-deep">
        Terms &amp; Conditions
      </h1>
      <div className="bg-white border border-line rounded-[18px] p-6 sm:p-8 flex flex-col gap-5 text-[16px] leading-relaxed text-text-2">
        <p className="m-0">
          By placing an order or applying for a trade stockist account with Bits &apos;N&apos; Bobs, you agree to these terms. Public retail prices include UK VAT where applicable; trade wholesale prices are shown excluding VAT and are available only to approved trade accounts.
        </p>
        <p className="m-0">
          Product images are for illustration only; colours and designs may vary slightly from the photographs shown. All orders are subject to stock availability.
        </p>
        <p className="m-0">
          If you have any questions, contact us at <a href={`mailto:${SITE_CONFIG.email}`} className="text-brand-navy font-bold">{SITE_CONFIG.email}</a> or <a href={SITE_CONFIG.telLink} className="text-brand-navy font-bold">{SITE_CONFIG.phone}</a>.
        </p>
      </div>
    </div>
  );
}
