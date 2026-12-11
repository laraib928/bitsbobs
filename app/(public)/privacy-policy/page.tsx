import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SITE_CONFIG } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Privacy Policy | Bits N Bobs',
  description: 'How Bits N Bobs collects, uses, and protects your personal and business data.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-8 py-10 sm:py-14 flex flex-col gap-6">
      <p className="m-0 text-[14px] text-muted">
        <Link href="/" className="text-brand-navy hover:text-brand-red no-underline">Home</Link> / Privacy policy
      </p>
      <h1 className="m-0 text-[34px] sm:text-[42px] font-extrabold font-stretch-110 text-navy-deep">
        Privacy Policy
      </h1>
      <div className="bg-white border border-line rounded-[18px] p-6 sm:p-8 flex flex-col gap-5 text-[16px] leading-relaxed text-text-2">
        <p className="m-0">
          Bits &apos;N&apos; Bobs respects your privacy and handles personal data in accordance with UK GDPR and the Data Protection Act 2018.
        </p>
        <p className="m-0">
          We collect only the contact, delivery, and business details necessary to process orders, review trade stockist applications, and provide customer support. Card payments are processed securely by Stripe; we never store your card details on our servers.
        </p>
        <p className="m-0">
          For data enquiries, please email <a href={`mailto:${SITE_CONFIG.email}`} className="text-brand-navy font-bold">{SITE_CONFIG.email}</a>.
        </p>
      </div>
    </div>
  );
}
