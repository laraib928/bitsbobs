'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { confirmTradeReviewAction } from '@/app/(public)/trade/review/actions';

interface TradeReviewFormProps {
  token: string;
  action: 'approve' | 'reject';
  businessName: string;
}

export function TradeReviewForm({
  token,
  action,
  businessName,
}: TradeReviewFormProps) {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneResult, setDoneResult] = useState<{
    alreadyProcessed?: boolean;
    previousStatus?: string;
  } | null>(null);

  const isApprove = action === 'approve';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || doneResult) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await confirmTradeReviewAction(token, reason);
      if (!res.success) {
        setError(res.error || 'Something went wrong.');
      } else {
        setDoneResult({
          alreadyProcessed: res.alreadyProcessed,
          previousStatus: res.previousStatus,
        });
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (doneResult) {
    if (doneResult.alreadyProcessed) {
      return (
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col gap-3">
          <strong className="text-[16px]">
            Account already {doneResult.previousStatus || 'processed'}
          </strong>
          <p className="m-0 text-[14px]">
            No changes were made and no duplicate email was sent.
          </p>
          <Link
            href="/admin/trade-accounts"
            className="self-start text-[14px] font-bold text-navy-deep hover:underline"
          >
            Go to Admin Trade Accounts →
          </Link>
        </div>
      );
    }

    return (
      <div
        className={`p-5 rounded-2xl border flex flex-col gap-3 ${
          isApprove
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-slate-50 border-slate-200 text-slate-900'
        }`}
      >
        <strong className="text-[17px]">
          {isApprove
            ? `✓ ${businessName} has been approved`
            : `${businessName} has been rejected`}
        </strong>
        <p className="m-0 text-[14px]">
          {isApprove
            ? 'The applicant has been emailed with a Sign in link and can now access trade pricing.'
            : 'The applicant has been sent a polite notification email.'}
        </p>
        <Link
          href="/admin/trade-accounts"
          className="self-start text-[14px] font-bold text-navy-deep hover:underline"
        >
          View in Admin Dashboard →
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {!isApprove && (
        <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
          Reason for rejection (optional)
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isSubmitting}
            placeholder="e.g. Unable to verify retail premises or trade details."
            className="w-full rounded-xl border border-field-border p-3 font-sans text-[14px] text-ink bg-white outline-none focus:border-brand-navy"
          />
        </label>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-danger text-[14px] font-medium">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className={`h-12 px-7 rounded-full font-extrabold text-[15px] text-white border-0 cursor-pointer transition-colors disabled:opacity-60 ${
            isApprove
              ? 'bg-[#16A34A] hover:bg-[#15803D]'
              : 'bg-brand-red hover:bg-[#c9000b]'
          }`}
        >
          {isSubmitting
            ? 'Processing...'
            : isApprove
              ? 'Confirm Approve'
              : 'Confirm Reject'}
        </button>
        <Link
          href="/admin/trade-accounts"
          className="h-12 px-5 rounded-full border border-line bg-white hover:bg-surface text-ink font-bold text-[14px] no-underline inline-flex items-center"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
