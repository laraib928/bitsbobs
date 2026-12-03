export interface AdminTradeApprovalTemplateParams {
  businessName: string;
  contactName: string;
  customerEmail: string;
  phone?: string;
  approvedAt: string;
  approvedBy?: string;
  adminDashboardUrl: string;
  siteName: string;
  siteUrl: string;
}

/**
 * Modern HTML email template for Admin Trade Account Approval Notification.
 * Styled with Bits 'N' Bobs colors: Deep Navy (#1D1650), Brand Red (#E30512), Brand Yellow (#FFEC00).
 */
export function renderAdminTradeApprovalHtml({
  businessName,
  contactName,
  customerEmail,
  phone,
  approvedAt,
  approvedBy,
  adminDashboardUrl,
  siteName,
  siteUrl,
}: AdminTradeApprovalTemplateParams): string {
  const logoUrl = `${siteUrl.replace(/\/+$/, '')}/images/logo.png`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Notification: Trade Account Approved</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5FA; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F5FA; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB; box-shadow: 0 4px 12px rgba(29, 22, 80, 0.06);">
          
          <!-- Header Bar -->
          <tr>
            <td style="background-color: #1D1650; padding: 28px 32px; text-align: center;">
              <a href="${siteUrl}" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="${logoUrl}" alt="${siteName}" width="160" style="display: block; margin: 0 auto; max-width: 160px; height: auto; border: 0;" />
              </a>
              <p style="margin: 8px 0 0 0; font-size: 12px; color: #FFFFFF; letter-spacing: 0.5px; opacity: 0.9; text-transform: uppercase; font-weight: 600;">
                Admin Portal &bull; Account Approval Confirmation
              </p>
            </td>
          </tr>

          <!-- Yellow Brand Strip Accent -->
          <tr>
            <td style="height: 4px; background-color: #FFEC00; line-height: 4px; font-size: 0;">&nbsp;</td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding: 36px 32px 28px 32px;">
              
              <!-- Badge -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 18px;">
                <tr>
                  <td style="background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 9999px; padding: 5px 14px; font-size: 12px; font-weight: 800; color: #065F46; letter-spacing: 0.5px; text-transform: uppercase;">
                    &#10003; Trade Account Approved
                  </td>
                </tr>
              </table>

              <h1 style="margin: 0 0 14px 0; font-size: 22px; font-weight: 800; color: #1D1650; line-height: 1.3;">
                Trade Account Approved
              </h1>

              <p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.6; color: #4B5563;">
                This is an automated confirmation that the following retailer account has been approved and activated for trade ordering:
              </p>

              <!-- Account Details Card -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8F8FC; border: 1px solid #E8E6F7; border-radius: 12px; margin-bottom: 28px; border-collapse: separate;">
                <tr>
                  <td style="padding: 18px 20px;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; width: 140px; vertical-align: top;">Business Name:</td>
                        <td style="padding: 6px 0; font-size: 14px; font-weight: 700; color: #1D1650;">${businessName || 'N/A'}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; vertical-align: top;">Contact Name:</td>
                        <td style="padding: 6px 0; font-size: 14px; color: #1F2937;">${contactName || 'N/A'}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; vertical-align: top;">Registered Email:</td>
                        <td style="padding: 6px 0; font-size: 14px; color: #1F2937;"><a href="mailto:${customerEmail}" style="color: #1D1650; font-weight: 600; text-decoration: underline;">${customerEmail}</a></td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; vertical-align: top;">Telephone / Phone:</td>
                        <td style="padding: 6px 0; font-size: 14px; color: #1F2937;">${phone || 'Not provided'}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; vertical-align: top;">Approved Date:</td>
                        <td style="padding: 6px 0; font-size: 14px; color: #1F2937;">${approvedAt}</td>
                      </tr>
                      ${
                        approvedBy
                          ? `<tr>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #6B7280; vertical-align: top;">Approved By:</td>
                        <td style="padding: 6px 0; font-size: 13px; color: #4B5563;">${approvedBy}</td>
                      </tr>`
                          : ''
                      }
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Action Button -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 24px 0;">
                <tr>
                  <td align="center">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="background-color: #1D1650; border-radius: 9999px;">
                          <a href="${adminDashboardUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; font-size: 15px; font-weight: 700; color: #FFFFFF; text-decoration: none; border-radius: 9999px;">
                            View in Admin Dashboard &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #F9FAFB; border-top: 1px solid #E5E7EB; padding: 20px 32px; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #9CA3AF; line-height: 1.4;">
                This is an automated administrative notification from ${siteName}.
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

/**
 * Plain-text fallback for Admin Trade Approval notification.
 */
export function renderAdminTradeApprovalText({
  businessName,
  contactName,
  customerEmail,
  phone,
  approvedAt,
  approvedBy,
  adminDashboardUrl,
  siteName,
}: AdminTradeApprovalTemplateParams): string {
  return `[ADMIN NOTIFICATION] Trade Account Approved

A retailer trade account has been successfully approved on ${siteName}.

Account Details:
- Business Name: ${businessName || 'N/A'}
- Contact Name: ${contactName || 'N/A'}
- Registered Email: ${customerEmail}
- Telephone / Phone: ${phone || 'Not provided'}
- Approved Date: ${approvedAt}
${approvedBy ? `- Approved By: ${approvedBy}\n` : ''}
Manage accounts in the Admin Dashboard:
${adminDashboardUrl}

--
Automated Admin Notification
${siteName}
`;
}
