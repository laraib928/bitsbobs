import React from 'react';
import Link from 'next/link';
import { verifyApprovalToken } from '@/lib/email/approvalToken';
import { createAdminClient } from '@/lib/supabase/server';
import { TradeReviewForm } from '@/components/trade/TradeReviewForm';

export const dynamic = 'force-dynamic';

interface TradeReviewPageProps {
  searchParams: {
    token?: string;
  };
}

function formatAddress(addr: unknown): string {
  if (!addr) return '—';
  if (typeof addr === 'string') return addr || '—';
  if (typeof addr === 'object') {
    const obj = addr as Record<string, unknown>;
    if (typeof obj.address === 'string' && obj.address.trim()) {
      return obj.address.trim();
    }
    const parts = [obj.line1, obj.line2, obj.line3, obj.town, obj.postcode]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    return parts.length > 0 ? parts.join(', ') : '—';
  }
  return '—';
}

export default async function TradeReviewPage({ searchParams }: TradeReviewPageProps) {
  const token = searchParams.token || '';
  const verified = verifyApprovalToken(token);

  if (!verified.valid || !verified.payload) {
    return (
      <main className="max-w-[680px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-line rounded-[20px] p-6 sm:p-8 shadow-sm flex flex-col gap-4">
          <h1 className="m-0 text-[24px] sm:text-[28px] font-extrabold text-navy-deep">
            Invalid or Expired Review Link
          </h1>
          <p className="m-0 text-[15px] text-text-2 leading-relaxed">
            {verified.error || 'This trade account review link is invalid or has expired.'}
          </p>
          <Link
            href="/admin/trade-accounts"
            className="self-start h-11 px-6 rounded-full bg-navy-deep text-white font-bold text-[14px] no-underline inline-flex items-center"
          >
            Go to Admin Trade Accounts
          </Link>
        </div>
      </main>
    );
  }

  const { profileId, action } = verified.payload;
  const adminClient = createAdminClient();
  const { data: profile, error } = await adminClient
    .from('profiles')
    .select(
      'id, business_name, contact_name, email, phone, business_type, trading_address, delivery_address, symbol_group, vat_number, company_number, notes, status'
    )
    .eq('id', profileId)
    .maybeSingle();

  if (error || !profile) {
    return (
      <main className="max-w-[680px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-line rounded-[20px] p-6 sm:p-8 shadow-sm flex flex-col gap-4">
          <h1 className="m-0 text-[24px] sm:text-[28px] font-extrabold text-navy-deep">
            Application Not Found
          </h1>
          <p className="m-0 text-[15px] text-text-2">
            We could not find a trade account application matching this link.
          </p>
          <Link
            href="/admin/trade-accounts"
            className="self-start h-11 px-6 rounded-full bg-navy-deep text-white font-bold text-[14px] no-underline inline-flex items-center"
          >
            Go to Admin Trade Accounts
          </Link>
        </div>
      </main>
    );
  }

  const businessName = profile.business_name || 'Trade Applicant';
  const details: Array<[string, string]> = [
    ['Business name', profile.business_name || '—'],
    ['Contact name', profile.contact_name || '—'],
    ['Email', profile.email || '—'],
    ['Telephone', profile.phone || '—'],
    ['Business type', profile.business_type || '—'],
    ['Trading address', formatAddress(profile.trading_address)],
    [
      'Delivery address',
      profile.delivery_address
        ? formatAddress(profile.delivery_address)
        : 'Same as trading address',
    ],
    ['Symbol group', profile.symbol_group || '—'],
    ['VAT number', profile.vat_number || '—'],
    ['Company number', profile.company_number || '—'],
    ['Notes', profile.notes || '—'],
  ];

  const isAlreadyProcessed = profile.status !== 'pending';

  return (
    <main className="max-w-[740px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="bg-white border border-line rounded-[20px] overflow-hidden shadow-sm">
        <div className="bg-navy-deep px-6 sm:px-8 py-6 text-white">
          <p className="m-0 text-[12px] font-bold uppercase tracking-wider text-brand-yellow">
            Trade Account Review
          </p>
          <h1 className="m-0 mt-1 text-[24px] sm:text-[28px] font-extrabold">
            {action === 'approve'
              ? 'Confirm Trade Account Approval'
              : 'Confirm Trade Account Rejection'}
          </h1>
        </div>

        <div className="p-6 sm:p-8 flex flex-col gap-6">
          {isAlreadyProcessed && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[14px] font-medium">
              This trade account is already <strong>{profile.status}</strong>. No action will be taken.
            </div>
          )}

          <div className="border border-line rounded-xl overflow-hidden">
            <table className="w-full border-collapse text-left">
              <tbody>
                {details.map(([label, value], idx) => (
                  <tr
                    key={label}
                    className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8F8FC]'}
                  >
                    <th className="py-2.5 px-4 border-b border-line text-[13px] font-bold text-navy-deep w-[36%] align-top">
                      {label}
                    </th>
                    <td className="py-2.5 px-4 border-b border-line text-[14px] text-ink break-words">
                      {value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isAlreadyProcessed ? (
            <Link
              href="/admin/trade-accounts"
              className="self-start h-11 px-6 rounded-full bg-navy-deep text-white font-bold text-[14px] no-underline inline-flex items-center"
            >
              Back to Admin Trade Accounts
            </Link>
          ) : (
            <TradeReviewForm
              token={token}
              action={action}
              businessName={businessName}
            />
          )}
        </div>
      </div>
    </main>
  );
}
