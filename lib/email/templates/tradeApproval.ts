import { escapeHtml } from '../escapeHtml';

export interface TradeApprovalTemplateParams {
  customerName: string;
  businessName?: string;
  loginUrl: string;
  siteName: string;
  supportPhone: string;
  supportEmail: string;
  siteUrl: string;
}

/**
 * Modern, branded HTML email template for Trade Account Approval.
 * Styled with Bits 'N' Bobs colors: Deep Navy (#1D1650), Brand Red (#E30512), Brand Yellow (#FFEC00).
 */
export function renderTradeApprovalHtml({
  customerName,
  businessName,
  loginUrl,
  siteName,
  supportPhone,
  supportEmail,
  siteUrl,
}: TradeApprovalTemplateParams): string {
  const displayGreeting = escapeHtml(customerName ? customerName.trim() : 'Customer');
  const safeSiteName = escapeHtml(siteName);
  const safeLoginUrl = escapeHtml(loginUrl);
  const safeSiteUrl = escapeHtml(siteUrl);
  const safeSupportPhone = escapeHtml(supportPhone);
  const safeSupportEmail = escapeHtml(supportEmail);
  const logoUrl = `${siteUrl.replace(/\/+$/, '')}/images/logo.png`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Your Bits N Bobs trade account has been approved</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a { font-family: Arial, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5FA; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; -webkit-text-size-adjust: 100%;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F5FA; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 18px; overflow: hidden; border: 1px solid #E5E7EB; box-shadow: 0 4px 12px rgba(29, 22, 80, 0.06);">
          
          <!-- Header Bar with Deep Navy and Logo -->
          <tr>
            <td style="background-color: #1D1650; padding: 32px 32px 28px 32px; text-align: center;">
              <a href="${siteUrl}" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="${logoUrl}" alt="${siteName}" width="180" style="display: block; margin: 0 auto; max-width: 180px; height: auto; border: 0;" />
              </a>
              <p style="margin: 10px 0 0 0; font-size: 13px; color: #FFFFFF; letter-spacing: 0.5px; opacity: 0.9; text-transform: uppercase; font-weight: 600;">
                Convenience Products &bull; Serving Retailers Since 1994
              </p>
            </td>
          </tr>

          <!-- Yellow Brand Strip Accent -->
          <tr>
            <td style="height: 5px; background-color: #FFEC00; line-height: 5px; font-size: 0;">&nbsp;</td>
          </tr>

          <!-- Email Content Body -->
          <tr>
            <td style="padding: 40px 36px 32px 36px;">
              
              <!-- Approved Badge -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
                <tr>
                  <td style="background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 9999px; padding: 6px 14px; font-size: 12px; font-weight: 800; color: #065F46; letter-spacing: 0.5px; text-transform: uppercase;">
                    &#10003; Trade Account Approved
                  </td>
                </tr>
              </table>

              <!-- Greeting & Good News Heading -->
              <p style="margin: 0 0 8px 0; font-size: 16px; line-height: 1.5; color: #100D22; font-weight: 600;">
                Dear ${displayGreeting},
              </p>
              
              <h1 style="margin: 0 0 18px 0; font-size: 26px; font-weight: 800; color: #1D1650; line-height: 1.25; letter-spacing: -0.3px;">
                Good news!
              </h1>

              <!-- Core Approved Text -->
              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                We are pleased to inform you that your Trade Account registration has been successfully reviewed and approved.
              </p>

              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                Your account is now active. You can log in using your registered email address and password.
              </p>

              <p style="margin: 0 0 26px 0; font-size: 15px; line-height: 1.6; color: #374151;">
                You can now sign in to your trade account and start shopping at trade prices.
              </p>

              <!-- Trade Benefits Box -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8F8FC; border: 1px solid #E8E6F7; border-radius: 14px; margin-bottom: 30px;">
                <tr>
                  <td style="padding: 20px 22px;">
                    <p style="margin: 0 0 12px 0; font-size: 13px; font-weight: 800; color: #1D1650; text-transform: uppercase; letter-spacing: 0.5px;">
                      What you unlock as an approved stockist:
                    </p>
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td style="padding: 4px 0; font-size: 14px; color: #1F2937; line-height: 1.5;">
                          <strong style="color: #E30512;">&#10003;</strong> <strong>Wholesale Pack Pricing:</strong> Buy in trade packs of 6 at trade prices across 300+ lines
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; font-size: 14px; color: #1F2937; line-height: 1.5;">
                          <strong style="color: #E30512;">&#10003;</strong> <strong>Free UK Delivery:</strong> Free standard delivery on all trade orders of &pound;150 or more
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; font-size: 14px; color: #1F2937; line-height: 1.5;">
                          <strong style="color: #E30512;">&#10003;</strong> <strong>Retail Stands Available:</strong> Display stands delivered ready-to-sell for your shop
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Prominent Action Button -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 28px 0;">
                <tr>
                  <td align="center">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="background-color: #E30512; border-radius: 9999px; box-shadow: 0 4px 8px rgba(227, 5, 18, 0.28);">
                          <a href="${safeLoginUrl}" target="_blank" style="display: inline-block; padding: 16px 44px; font-size: 17px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 9999px; letter-spacing: 0.2px;">
                            Sign in &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Alternative plain link fallback -->
              <p style="margin: 0 0 28px 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center; word-break: break-all;">
                Or paste this link into your browser: <br/>
                <a href="${loginUrl}" style="color: #1D1650; text-decoration: underline;">${loginUrl}</a>
              </p>

              <!-- Assistance Note -->
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #4B5563; border-top: 1px solid #F3F4F6; padding-top: 22px;">
                If you have any questions or need assistance, please feel free to contact our team.
              </p>

              <!-- Sign-off -->
              <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #100D22;">
                Kind regards,<br>
                <strong>Customer Support Team</strong><br>
                ${safeSiteName}
              </p>
            </td>
          </tr>

          <!-- Footer Information -->
          <tr>
            <td style="background-color: #F9FAFB; border-top: 1px solid #E5E7EB; padding: 24px 32px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #1D1650;">
                ${safeSiteName}
              </p>
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #6B7280; line-height: 1.5;">
                Phone: <a href="tel:${safeSupportPhone.replace(/\s+/g, '')}" style="color: #1D1650; font-weight: 600; text-decoration: none;">${safeSupportPhone}</a> &bull; 
                Email: <a href="mailto:${safeSupportEmail}" style="color: #1D1650; font-weight: 600; text-decoration: none;">${safeSupportEmail}</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #9CA3AF; line-height: 1.4;">
                This email was sent to your registered trade account address. &copy; ${new Date().getFullYear()} ${safeSiteName}. All rights reserved.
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
 * Plain text alternative for email clients that do not render HTML.
 */
export function renderTradeApprovalText({
  customerName,
  loginUrl,
  siteName,
  supportPhone,
  supportEmail,
}: TradeApprovalTemplateParams): string {
  const displayGreeting = customerName ? customerName.trim() : 'Customer';

  return `Subject: Your Bits N Bobs trade account has been approved

Dear ${displayGreeting},

Good news!

We are pleased to inform you that your Trade Account registration has been successfully reviewed and approved.

Your account is now active. You can sign in using your registered email address and password to start shopping at trade prices.

Sign in:
${loginUrl}

If you have any questions or need assistance, please feel free to contact our team.
Phone: ${supportPhone}
Email: ${supportEmail}

Kind regards,
Customer Support Team
${siteName}
`;
}
