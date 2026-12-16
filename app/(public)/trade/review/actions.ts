'use server';

import { verifyApprovalToken } from '@/lib/email/approvalToken';
import { processTradeAccountStatusChange } from '@/lib/trade/accountStatus';

export interface ConfirmTradeReviewResult {
  success: boolean;
  alreadyProcessed?: boolean;
  previousStatus?: string;
  action?: 'approve' | 'reject';
  error?: string;
}

export async function confirmTradeReviewAction(
  token: string,
  reason?: string
): Promise<ConfirmTradeReviewResult> {
  const verified = verifyApprovalToken(token);
  if (!verified.valid || !verified.payload) {
    return {
      success: false,
      error: verified.error || 'Invalid or expired review link.',
    };
  }

  const { profileId, action } = verified.payload;
  const targetStatus = action === 'approve' ? 'approved' : 'rejected';

  const result = await processTradeAccountStatusChange({
    profileId,
    newStatus: targetStatus,
    reason: action === 'reject' ? reason : undefined,
    actorId: null,
    requirePending: true,
  });

  if (!result.success) {
    return {
      success: false,
      error: result.error || 'Failed to process trade account.',
    };
  }

  return {
    success: true,
    alreadyProcessed: result.alreadyProcessed,
    previousStatus: result.previousStatus,
    action,
  };
}
