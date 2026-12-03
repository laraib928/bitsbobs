import { Resend } from 'resend';
import { SITE_CONFIG } from '@/lib/config';
import {
  renderAdminTradeApprovalHtml,
  renderAdminTradeApprovalText,
} from './templates/adminTradeApproval';

export interface SendAdminTradeApprovalOptions {
  businessName: string;
  contactName: string;
  customerEmail: string;
  phone?: string;
  approvedAt?: string;
  approvedBy?: string;
  siteUrl?: string;
}

export interface SendAdminTradeApprovalResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  error?: unknown;
}

/**
 * Sends an administrative notification email when a trade account is approved.
 *
 * Requirements fulfilled:
 * - Sends to ADMIN_NOTIFICATION_EMAIL (defaults to verified testing email: laraibrafique090@gmail.com)
 * - Sent independently of customer email
 * - Awaits Resend API response and logs returned email ID on success
 * - Logs complete Resend error on failure (no silent swallow)
 * - Safe simulation fallback when API key is a placeholder
 */
export async function sendAdminTradeApprovalNotification({
  businessName,
  contactName,
  customerEmail,
  phone,
  approvedAt,
  approvedBy,
  siteUrl,
}: SendAdminTradeApprovalOptions): Promise<SendAdminTradeApprovalResult> {
  const adminEmail =
    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
    'laraibrafique090@gmail.com';

  if (!adminEmail || !adminEmail.includes('@')) {
    const errorMsg = `Invalid admin notification email configured: "${adminEmail}"`;
    console.error(`[AdminNotification] ${errorMsg}`);
    return { success: false, error: errorMsg };
  }

  const rawBaseUrl =
    siteUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://bitsnbobs.co');
  const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  const adminDashboardUrl = `${normalizedBaseUrl}/admin/trade-accounts`;

  const formattedDate = approvedAt
    ? new Date(approvedAt).toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : new Date().toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

  const templateParams = {
    businessName: businessName || 'N/A',
    contactName: contactName || 'N/A',
    customerEmail,
    phone,
    approvedAt: formattedDate,
    approvedBy,
    adminDashboardUrl,
    siteName: SITE_CONFIG.name,
    siteUrl: normalizedBaseUrl,
  };

  const htmlContent = renderAdminTradeApprovalHtml(templateParams);
  const textContent = renderAdminTradeApprovalText(templateParams);
  const subject = `[Admin] Trade Account Approved: ${businessName || contactName || customerEmail}`;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const isKeyConfigured = Boolean(
    apiKey && apiKey !== 're_placeholder' && !apiKey.includes('placeholder')
  );

  if (!isKeyConfigured) {
    const simulatedId = `sim_admin_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    console.info(
      `[AdminNotification:SIMULATION] Resend API key not configured or set to placeholder.\n` +
      `  To: ${adminEmail}\n` +
      `  Business: ${businessName}\n` +
      `  Customer Email: ${customerEmail}\n` +
      `  Simulated ID: ${simulatedId}`
    );
    return {
      success: true,
      simulated: true,
      messageId: simulatedId,
    };
  }

  try {
    const resend = new Resend(apiKey);
    const fromSender =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      `${SITE_CONFIG.name} <onboarding@resend.dev>`;

    console.info(`[AdminNotification] Sending admin trade approval notification to ${adminEmail}...`);

    const result = await resend.emails.send({
      from: fromSender,
      to: adminEmail,
      subject,
      html: htmlContent,
      text: textContent,
    });

    if (result.error) {
      console.error(
        '[AdminNotification] Resend API Error on admin email:',
        JSON.stringify(result.error, null, 2)
      );
      return {
        success: false,
        error: result.error,
      };
    }

    const messageId = result.data?.id;
    console.info(
      `[AdminNotification] Successfully delivered trade approval notification to admin (${adminEmail}). Resend Email ID: ${messageId}`
    );

    return {
      success: true,
      messageId,
    };
  } catch (err: unknown) {
    console.error('[AdminNotification] Unexpected error sending admin trade approval email:', err);
    return {
      success: false,
      error: err,
    };
  }
}
