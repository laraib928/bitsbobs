import { Resend } from 'resend';
import { SITE_CONFIG } from '@/lib/config';
import { signApprovalToken } from '@/lib/email/approvalToken';
import {
  renderAdminTradeRegistrationHtml,
  renderAdminTradeRegistrationText,
} from './templates/adminTradeRegistration';

export interface SendAdminTradeRegistrationOptions {
  profileId: string;
  businessName: string;
  contactName: string;
  email: string;
  telephone: string;
  businessType: string;
  tradingAddress: string;
  deliveryAddress: string;
  symbolGroup?: string;
  vatNumber?: string;
  companyNumber?: string;
  notes?: string;
}

export async function sendAdminTradeRegistrationNotification(
  options: SendAdminTradeRegistrationOptions
): Promise<{ success: boolean; messageId?: string; simulated?: boolean; error?: string }> {
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  if (!adminEmail || !adminEmail.includes('@')) {
    console.warn('[AdminRegistrationEmail] ADMIN_NOTIFICATION_EMAIL is not configured.');
    return { success: false, error: 'ADMIN_NOTIFICATION_EMAIL is not configured.' };
  }

  const rawBaseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');
  const adminDashboardUrl = `${baseUrl}/admin/trade-accounts`;

  const approveToken = signApprovalToken(options.profileId, 'approve');
  const rejectToken = signApprovalToken(options.profileId, 'reject');

  const approveUrl = approveToken
    ? `${baseUrl}/trade/review?token=${encodeURIComponent(approveToken)}`
    : adminDashboardUrl;
  const rejectUrl = rejectToken
    ? `${baseUrl}/trade/review?token=${encodeURIComponent(rejectToken)}`
    : adminDashboardUrl;

  const templateParams = {
    ...options,
    approveUrl,
    rejectUrl,
    adminDashboardUrl,
    siteName: SITE_CONFIG.name,
    siteUrl: baseUrl,
  };

  const html = renderAdminTradeRegistrationHtml(templateParams);
  const text = renderAdminTradeRegistrationText(templateParams);
  const subject = `[Trade Application] ${options.businessName} (${options.contactName})`;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const isKeyConfigured = Boolean(
    apiKey && apiKey !== 're_placeholder' && !apiKey.includes('placeholder') && !apiKey.includes('your_')
  );

  if (!isKeyConfigured) {
    const simulatedId = `sim_reg_${Date.now()}`;
    console.info(
      `[AdminRegistrationEmail:SIMULATION] RESEND_API_KEY missing or placeholder.\n` +
        `  To: ${adminEmail}\n` +
        `  Subject: ${subject}\n` +
        `  Approve URL: ${approveUrl}\n` +
        `  Reject URL: ${rejectUrl}\n` +
        `  Simulated ID: ${simulatedId}`
    );
    return { success: true, simulated: true, messageId: simulatedId };
  }

  try {
    const resend = new Resend(apiKey);
    const fromSender =
      process.env.RESEND_FROM_EMAIL?.trim() || `${SITE_CONFIG.name} <onboarding@resend.dev>`;

    const result = await resend.emails.send({
      from: fromSender,
      to: adminEmail,
      subject,
      html,
      text,
    });

    if (result.error) {
      console.error('[AdminRegistrationEmail] Resend error:', result.error);
      return { success: false, error: result.error.message || JSON.stringify(result.error) };
    }

    return { success: true, messageId: result.data?.id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unexpected email error';
    console.error('[AdminRegistrationEmail] Unexpected error:', err);
    return { success: false, error: msg };
  }
}
