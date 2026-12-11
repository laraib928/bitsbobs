import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SITE_CONFIG } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Delivery Information | Bits N Bobs',
  description: 'UK delivery rates, dispatch times, and free trade delivery thresholds for Bits N Bobs.',
};

export default function DeliveryPage() {
  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-8 py-10 sm:py-14 flex flex-col gap-6">
      <p className="m-0 text-[14px] text-muted">
        <Link href="/" className="text-brand-navy hover:text-brand-red no-underline">Home</Link> / Delivery
      </p>
      <h1 className="m-0 text-[34px] sm:text-[42px] font-extrabold font-stretch-110 text-navy-deep">
        Delivery Information
      </h1>
      <div className="bg-white border border-line rounded-[18px] p-6 sm:p-8 flex flex-col gap-5 text-[16px] leading-relaxed text-text-2">
        <section>
          <h2 className="m-0 mb-2 text-[20px] font-extrabold text-navy-deep">Public Online Orders</h2>
          <p className="m-0">
            All public orders are dispatched across the UK. Standard delivery charges are calculated clearly at checkout before you pay, with no minimum order requirement.
          </p>
        </section>
        <section>
          <h2 className="m-0 mb-2 text-[20px] font-extrabold text-navy-deep">Retail &amp; Trade Orders</h2>
          <p className="m-0">
            Approved trade stockists receive <strong>free UK delivery on trade orders of £150 or more</strong> (ex. VAT). Orders below £150 incur a flat trade delivery charge shown in your trade basket and checkout.
          </p>
        </section>
        <section>
          <h2 className="m-0 mb-2 text-[20px] font-extrabold text-navy-deep">Questions about an order?</h2>
          <p className="m-0">
            Call our team on <a href={SITE_CONFIG.telLink} className="text-brand-navy font-bold">{SITE_CONFIG.phone}</a> or email <a href={`mailto:${SITE_CONFIG.email}`} className="text-brand-navy font-bold">{SITE_CONFIG.email}</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
