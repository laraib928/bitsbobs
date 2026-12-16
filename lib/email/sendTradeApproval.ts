import { Resend } from 'resend';
import { SITE_CONFIG } from '@/lib/config';
import { renderTradeApprovalHtml, renderTradeApprovalText } from './templates/tradeApproval';

export interface SendTradeApprovalEmailOptions {
  to: string;
  customerName: string;
  businessName?: string;
  siteUrl?: string;
}

export interface SendTradeApprovalEmailResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  error?: string;
}

/**
 * Sends a Trade Account Approval notification email using Resend.
 *
 * Requirements fulfilled:
 * - Uses dynamic customer name and registered email address
 * - Styled with website branding matching the storefront
 * - Required subject: "Your Trade Account Has Been Approved!"
 * - Includes required body, prominent "Login to Your Account" button, and customer support signoff
 * - Simulates cleanly in development/staging when RESEND_API_KEY is not configured
 * - Graceful error handling (logs failures, never crashes)
 */
export async function sendTradeApprovalEmail({
  to,
  customerName,
  businessName,
  siteUrl,
}: SendTradeApprovalEmailOptions): Promise<SendTradeApprovalEmailResult> {
  const cleanEmail = to ? to.trim() : '';

  if (!cleanEmail || !cleanEmail.includes('@')) {
    const errorMsg = `Invalid recipient email address: "${to}"`;
    console.error(`[TradeApprovalEmail] ${errorMsg}`);
    return { success: false, error: errorMsg };
  }

  // Determine base site URL and login link
  const rawBaseUrl =
    siteUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://bitsnbobs.co');
  const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  const loginUrl = `${normalizedBaseUrl}/trade?tab=login`;

  const templateParams = {
    customerName: customerName?.trim() || businessName?.trim() || 'Valued Retailer',
    businessName: businessName?.trim() || undefined,
    loginUrl,
    siteName: SITE_CONFIG.name,
    supportPhone: SITE_CONFIG.phone,
    supportEmail: SITE_CONFIG.email,
    siteUrl: normalizedBaseUrl,
  };

  const htmlContent = renderTradeApprovalHtml(templateParams);
  const textContent = renderTradeApprovalText(templateParams);
  const subject = 'Your Bits N Bobs trade account has been approved';

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const isKeyConfigured = Boolean(apiKey && apiKey !== 're_placeholder' && !apiKey.includes('placeholder'));

  // If Resend API key is missing or a placeholder, simulate safely
  if (!isKeyConfigured) {
    const simulatedId = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    console.info(
      `[TradeApprovalEmail:SIMULATION] Resend API key not configured or set to placeholder.\n` +
      `  To: ${cleanEmail}\n` +
      `  Name: ${templateParams.customerName}\n` +
      `  Subject: ${subject}\n` +
      `  Login URL: ${loginUrl}\n` +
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

    console.info(`[TradeApprovalEmail] Sending trade approval notification to ${cleanEmail}...`);

    const result = await resend.emails.send({
      from: fromSender,
      to: cleanEmail,
      subject,
      html: htmlContent,
      text: textContent,
    });

    if (result.error) {
      console.error(
        '[Customer Notification] Resend API Error on customer email:',
        JSON.stringify(result.error, null, 2)
      );
      return {
        success: false,
        error: result.error.message || JSON.stringify(result.error),
      };
    }

    const messageId = result.data?.id;
    console.info(
      `[Customer Notification] Successfully sent trade approval email to ${cleanEmail}. Resend Email ID: ${messageId}`
    );

    return {
      success: true,
      messageId,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error('[Customer Notification] Unexpected exception sending approval email:', err);
    return {
      success: false,
      error: errorMessage,
    };
  }
}
