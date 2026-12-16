import { escapeHtml } from '../escapeHtml';

export interface TradeRejectionTemplateParams {
  customerName: string;
  businessName?: string;
  reason?: string;
  siteName: string;
  supportPhone: string;
  supportEmail: string;
  siteUrl: string;
}

export function renderTradeRejectionHtml({
  customerName,
  businessName,
  reason,
  siteName,
  supportPhone,
  supportEmail,
  siteUrl,
}: TradeRejectionTemplateParams): string {
  const greeting = escapeHtml(customerName?.trim() || businessName?.trim() || 'Applicant');
  const trimmedReason = reason?.trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Update on your Bits N Bobs trade account application</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5FA; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F5FA; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB;">
          <tr>
            <td style="background-color: #1D1650; padding: 28px 32px; text-align: center;">
              <a href="${escapeHtml(siteUrl)}" target="_blank" style="text-decoration: none; color: #FFFFFF; font-size: 22px; font-weight: 800;">
                ${escapeHtml(siteName)}
              </a>
            </td>
          </tr>
          <tr>
            <td style="height: 4px; background-color: #E30512; line-height: 4px; font-size: 0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding: 36px 32px;">
              <p style="margin: 0 0 14px 0; font-size: 16px; color: #14112E; font-weight: 600;">
                Dear ${greeting},
              </p>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                Thank you for applying for a trade account with ${escapeHtml(siteName)}.
              </p>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                Unfortunately, we are unable to approve your trade account application at this time.
              </p>
              ${
                trimmedReason
                  ? `<div style="margin: 18px 0; padding: 14px 16px; background-color: #F8F8FC; border-left: 4px solid #1D1650; border-radius: 6px; font-size: 14px; color: #374151;">
                      <strong style="color: #1D1650;">Note from our team:</strong><br />
                      ${escapeHtml(trimmedReason)}
                    </div>`
                  : ''
              }
              <p style="margin: 0 0 18px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                If you believe this was in error or would like to discuss your application, please call us on
                <a href="tel:${escapeHtml(supportPhone.replace(/\s+/g, ''))}" style="color: #1D1650; font-weight: 700; text-decoration: none;">${escapeHtml(supportPhone)}</a>
                or email
                <a href="mailto:${escapeHtml(supportEmail)}" style="color: #1D1650; font-weight: 700; text-decoration: none;">${escapeHtml(supportEmail)}</a>.
              </p>
              <p style="margin: 0; font-size: 14px; color: #6B7280;">
                Kind regards,<br />
                <strong style="color: #1D1650;">${escapeHtml(siteName)} Trade Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderTradeRejectionText({
  customerName,
  businessName,
  reason,
  siteName,
  supportPhone,
  supportEmail,
}: TradeRejectionTemplateParams): string {
  const greeting = customerName?.trim() || businessName?.trim() || 'Applicant';
  const lines = [
    `Dear ${greeting},`,
    '',
    `Thank you for applying for a trade account with ${siteName}.`,
    'Unfortunately, we are unable to approve your trade account application at this time.',
  ];
  if (reason?.trim()) {
    lines.push('', `Note: ${reason.trim()}`);
  }
  lines.push(
    '',
    `If you have any questions, please call us on ${supportPhone} or email ${supportEmail}.`,
    '',
    'Kind regards,',
    `${siteName} Trade Team`
  );
  return lines.join('\n');
}
