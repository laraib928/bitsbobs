import { escapeHtml } from '../escapeHtml';

export interface AdminTradeRegistrationTemplateParams {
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
  approveUrl: string;
  rejectUrl: string;
  adminDashboardUrl: string;
  siteName: string;
  siteUrl: string;
}

export function renderAdminTradeRegistrationHtml(
  params: AdminTradeRegistrationTemplateParams
): string {
  const rows: Array<[string, string]> = [
    ['Business name', params.businessName],
    ['Contact name', params.contactName],
    ['Email', params.email],
    ['Telephone', params.telephone],
    ['Business type', params.businessType],
    ['Trading address', params.tradingAddress],
    ['Delivery address', params.deliveryAddress],
    ['Symbol group', params.symbolGroup || '—'],
    ['VAT number', params.vatNumber || '—'],
    ['Company number', params.companyNumber || '—'],
    ['Notes', params.notes || '—'],
  ];

  const rowsHtml = rows
    .map(
      ([label, val], idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? '#FFFFFF' : '#F8F8FC'};">
        <td style="padding: 10px 14px; border-bottom: 1px solid #E5E7EB; font-size: 13px; font-weight: 700; color: #1D1650; width: 38%; vertical-align: top;">
          ${escapeHtml(label)}
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #E5E7EB; font-size: 14px; color: #1F2937; vertical-align: top; word-break: break-word;">
          ${escapeHtml(val)}
        </td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Trade Account Application</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5FA; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F5FA; padding: 28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB;">
          <tr>
            <td style="background-color: #1D1650; padding: 24px 28px; text-align: left;">
              <p style="margin: 0; font-size: 12px; font-weight: 700; color: #FFEC00; text-transform: uppercase; letter-spacing: 0.6px;">
                ${escapeHtml(params.siteName)} &bull; Trade Application
              </p>
              <h1 style="margin: 6px 0 0 0; font-size: 22px; font-weight: 800; color: #FFFFFF; line-height: 1.25;">
                New Trade Account Registration
              </h1>
            </td>
          </tr>
          <tr>
            <td style="height: 4px; background-color: #E30512; line-height: 4px; font-size: 0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <p style="margin: 0 0 18px 0; font-size: 15px; line-height: 1.5; color: #374151;">
                A new retailer has applied for a trade account and is currently <strong>pending review</strong>.
              </p>

              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden; margin-bottom: 24px;">
                ${rowsHtml}
              </table>

              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 18px;">
                <tr>
                  <td align="center" style="padding: 6px;">
                    <a href="${escapeHtml(params.approveUrl)}" target="_blank" style="display: inline-block; background-color: #16A34A; color: #FFFFFF; text-decoration: none; font-weight: 800; font-size: 15px; padding: 13px 28px; border-radius: 9999px; margin-right: 10px;">
                      Approve
                    </a>
                    <a href="${escapeHtml(params.rejectUrl)}" target="_blank" style="display: inline-block; background-color: #E30512; color: #FFFFFF; text-decoration: none; font-weight: 800; font-size: 15px; padding: 13px 28px; border-radius: 9999px;">
                      Reject
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 12px; color: #6B7280; text-align: center; line-height: 1.5;">
                Clicking Approve or Reject opens a confirmation page (links expire in 7 days).<br />
                Or manage in <a href="${escapeHtml(params.adminDashboardUrl)}" style="color: #1D1650; font-weight: 600;">Admin Dashboard</a>.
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

export function renderAdminTradeRegistrationText(
  params: AdminTradeRegistrationTemplateParams
): string {
  return [
    `New Trade Account Registration (${params.siteName})`,
    '',
    `Business name: ${params.businessName}`,
    `Contact name: ${params.contactName}`,
    `Email: ${params.email}`,
    `Telephone: ${params.telephone}`,
    `Business type: ${params.businessType}`,
    `Trading address: ${params.tradingAddress}`,
    `Delivery address: ${params.deliveryAddress}`,
    `Symbol group: ${params.symbolGroup || '—'}`,
    `VAT number: ${params.vatNumber || '—'}`,
    `Company number: ${params.companyNumber || '—'}`,
    `Notes: ${params.notes || '—'}`,
    '',
    `Approve (confirmation page): ${params.approveUrl}`,
    `Reject (confirmation page): ${params.rejectUrl}`,
    `Admin Dashboard: ${params.adminDashboardUrl}`,
  ].join('\n');
}
