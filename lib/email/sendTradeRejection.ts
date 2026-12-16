import { Resend } from 'resend';
import { SITE_CONFIG } from '@/lib/config';
import {
  renderTradeRejectionHtml,
  renderTradeRejectionText,
} from './templates/tradeRejection';

export interface SendTradeRejectionEmailOptions {
  to: string;
  customerName: string;
  businessName?: string;
  reason?: string;
}

export async function sendTradeRejectionEmail({
  to,
  customerName,
  businessName,
  reason,
}: SendTradeRejectionEmailOptions): Promise<{
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  error?: string;
}> {
  const cleanEmail = to ? to.trim() : '';
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: `Invalid recipient email: "${to}"` };
  }

  const rawBaseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://bitsnbobs.co');
  const siteUrl = rawBaseUrl.replace(/\/+$/, '');

  const params = {
    customerName: customerName?.trim() || businessName?.trim() || 'Applicant',
    businessName: businessName?.trim() || undefined,
    reason: reason?.trim() || undefined,
    siteName: SITE_CONFIG.name,
    supportPhone: SITE_CONFIG.phone,
    supportEmail: SITE_CONFIG.email,
    siteUrl,
  };

  const html = renderTradeRejectionHtml(params);
  const text = renderTradeRejectionText(params);
  const subject = 'Update on your Bits N Bobs trade account application';

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const isKeyConfigured = Boolean(
    apiKey && apiKey !== 're_placeholder' && !apiKey.includes('placeholder') && !apiKey.includes('your_')
  );

  if (!isKeyConfigured) {
    const simulatedId = `sim_rej_${Date.now()}`;
    console.info(
      `[TradeRejectionEmail:SIMULATION] RESEND_API_KEY missing or placeholder.\n` +
        `  To: ${cleanEmail}\n` +
        `  Subject: ${subject}\n` +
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
      to: cleanEmail,
      subject,
      html,
      text,
    });

    if (result.error) {
      console.error('[TradeRejectionEmail] Resend error:', result.error);
      return { success: false, error: result.error.message || JSON.stringify(result.error) };
    }

    return { success: true, messageId: result.data?.id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unexpected email error';
    console.error('[TradeRejectionEmail] Unexpected error:', err);
    return { success: false, error: msg };
  }
}
