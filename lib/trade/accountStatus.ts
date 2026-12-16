import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';
import type { AccountStatus, Database } from '@/lib/supabase/database.types';
import { sendTradeApprovalEmail } from '@/lib/email/sendTradeApproval';
import { sendAdminTradeApprovalNotification } from '@/lib/email/sendAdminTradeApproval';
import { sendTradeRejectionEmail } from '@/lib/email/sendTradeRejection';

export interface ProcessTradeAccountStatusResult {
  success: boolean;
  alreadyProcessed?: boolean;
  previousStatus?: AccountStatus;
  approvalEmailSent?: boolean;
  rejectionEmailSent?: boolean;
  error?: string;
}

/**
 * Shared server-side trade account status transition handler.
 * Used by both the Admin Dashboard action and the signed-token email confirmation flow.
 * Guarantees duplicate emails are never sent and email failures never undo DB updates.
 */
export async function processTradeAccountStatusChange({
  profileId,
  newStatus,
  reason,
  actorId,
  requirePending = false,
}: {
  profileId: string;
  newStatus: AccountStatus;
  reason?: string;
  actorId?: string | null;
  requirePending?: boolean;
}): Promise<ProcessTradeAccountStatusResult> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const isConfigured = supabaseUrl && !supabaseUrl.includes('placeholder');

    if (!isConfigured) {
      return { success: true };
    }

    const adminClient = createAdminClient();

    const { data: existingProfile, error: fetchError } = await adminClient
      .from('profiles')
      .select('id, status, approved_at, notes, email, contact_name, business_name, phone')
      .eq('id', profileId)
      .maybeSingle();

    if (fetchError) {
      console.error('[TradeAccountStatus] Error fetching profile:', fetchError);
      return { success: false, error: 'Failed to load trade account.' };
    }

    if (!existingProfile) {
      return { success: false, error: 'Trade account not found.' };
    }

    const previousStatus = existingProfile.status as AccountStatus;

    if (requirePending && previousStatus !== 'pending') {
      return {
        success: true,
        alreadyProcessed: true,
        previousStatus,
      };
    }

    const wasPending = previousStatus === 'pending';
    const isAlreadyApproved =
      previousStatus === 'approved' || Boolean(existingProfile.approved_at);
    const approvalAlreadySent = Boolean(
      existingProfile.notes?.includes('APPROVAL_EMAIL_SENT')
    );
    const rejectionAlreadySent = Boolean(
      existingProfile.notes?.includes('REJECTION_EMAIL_SENT')
    );

    const shouldSendApprovalEmail =
      newStatus === 'approved' &&
      wasPending &&
      !isAlreadyApproved &&
      !approvalAlreadySent;

    const shouldSendRejectionEmail =
      newStatus === 'rejected' &&
      wasPending &&
      !rejectionAlreadySent;

    const updateData: Database['public']['Tables']['profiles']['Update'] = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    if (newStatus === 'approved') {
      updateData.approved_at = existingProfile.approved_at || new Date().toISOString();
      const isValidUuid =
        typeof actorId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId);
      updateData.approved_by = isValidUuid ? actorId : null;
    }

    const noteAdditions: string[] = [];
    if (reason?.trim()) {
      noteAdditions.push(
        `[${newStatus.toUpperCase()}: ${new Date().toLocaleDateString('en-GB')}] ${reason.trim()}`
      );
    }
    if (shouldSendApprovalEmail) {
      noteAdditions.push(`[APPROVAL_EMAIL_SENT: ${new Date().toISOString()}]`);
    }
    if (shouldSendRejectionEmail) {
      noteAdditions.push(`[REJECTION_EMAIL_SENT: ${new Date().toISOString()}]`);
    }

    if (noteAdditions.length > 0) {
      const existingNotes = existingProfile.notes ? existingProfile.notes.trim() : '';
      updateData.notes = existingNotes
        ? `${existingNotes}\n${noteAdditions.join('\n')}`
        : noteAdditions.join('\n');
    }

    // 1. Commit DB update first
    const { error: updateError } = await adminClient
      .from('profiles')
      .update(updateData)
      .eq('id', profileId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    // Resolve recipient email (profile or Supabase Auth fallback)
    let recipientEmail: string | undefined = existingProfile.email?.trim();
    if (!recipientEmail && (shouldSendApprovalEmail || shouldSendRejectionEmail)) {
      try {
        const { data: authUser } = await adminClient.auth.admin.getUserById(profileId);
        recipientEmail = authUser?.user?.email?.trim();
      } catch (authLookupErr) {
        console.warn('[TradeAccountStatus] Auth email lookup failed:', authLookupErr);
      }
    }

    let approvalEmailSent = false;
    let rejectionEmailSent = false;

    // 2. Send approval emails (only on first transition from pending -> approved)
    if (shouldSendApprovalEmail) {
      if (recipientEmail) {
        try {
          const res = await sendTradeApprovalEmail({
            to: recipientEmail,
            customerName:
              existingProfile.contact_name ||
              existingProfile.business_name ||
              'Valued Retailer',
            businessName: existingProfile.business_name || undefined,
          });
          approvalEmailSent = res.success;
          if (!res.success) {
            console.error('[TradeAccountStatus] Customer approval email failed:', res.error);
          }
        } catch (err) {
          console.error('[TradeAccountStatus] Unexpected customer approval email error:', err);
        }
      }

      try {
        await sendAdminTradeApprovalNotification({
          businessName: existingProfile.business_name || 'N/A',
          contactName: existingProfile.contact_name || 'N/A',
          customerEmail: recipientEmail || existingProfile.email || 'N/A',
          phone: existingProfile.phone || undefined,
          approvedAt: (updateData.approved_at as string | undefined) || undefined,
          approvedBy: (updateData.approved_by as string | undefined) || actorId || 'Admin',
        });
      } catch (err) {
        console.error('[TradeAccountStatus] Unexpected admin approval email error:', err);
      }
    }

    // 3. Send rejection email (only on first transition from pending -> rejected)
    if (shouldSendRejectionEmail && recipientEmail) {
      try {
        const res = await sendTradeRejectionEmail({
          to: recipientEmail,
          customerName:
            existingProfile.contact_name ||
            existingProfile.business_name ||
            'Applicant',
          businessName: existingProfile.business_name || undefined,
          reason: reason?.trim() || undefined,
        });
        rejectionEmailSent = res.success;
        if (!res.success) {
          console.error('[TradeAccountStatus] Customer rejection email failed:', res.error);
        }
      } catch (err) {
        console.error('[TradeAccountStatus] Unexpected customer rejection email error:', err);
      }
    }

    revalidatePath('/admin');
    revalidatePath('/admin/trade-accounts');

    return {
      success: true,
      previousStatus,
      approvalEmailSent,
      rejectionEmailSent,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update account status';
    return { success: false, error: msg };
  }
}
