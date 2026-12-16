import crypto from 'crypto';

export type ApprovalAction = 'approve' | 'reject';

export interface ApprovalTokenPayload {
  profileId: string;
  action: ApprovalAction;
  exp: number; // Unix timestamp in ms
}

export interface VerifyApprovalTokenResult {
  valid: boolean;
  payload?: ApprovalTokenPayload;
  error?: string;
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSecret(): string | null {
  const secret = process.env.APPROVAL_TOKEN_SECRET?.trim();
  if (!secret || secret.length < 16 || secret.includes('your-')) {
    return null;
  }
  return secret;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function signApprovalToken(
  profileId: string,
  action: ApprovalAction,
  ttlMs: number = TOKEN_TTL_MS
): string | null {
  const secret = getSecret();
  if (!secret) {
    console.warn('[ApprovalToken] APPROVAL_TOKEN_SECRET is missing or too short.');
    return null;
  }

  const payload: ApprovalTokenPayload = {
    profileId,
    action,
    exp: Date.now() + ttlMs,
  };

  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest();

  return `${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifyApprovalToken(token: string): VerifyApprovalTokenResult {
  const secret = getSecret();
  if (!secret) {
    return { valid: false, error: 'Approval token verification is not configured.' };
  }

  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, error: 'Invalid review link.' };
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: 'Invalid review link.' };
  }

  const [encodedPayload, encodedSig] = parts;

  try {
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest();
    const providedSig = fromBase64Url(encodedSig);

    if (
      providedSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(providedSig, expectedSig)
    ) {
      return { valid: false, error: 'Invalid or tampered review link.' };
    }

    const parsed = JSON.parse(
      fromBase64Url(encodedPayload).toString('utf8')
    ) as Partial<ApprovalTokenPayload>;

    if (
      !parsed.profileId ||
      typeof parsed.profileId !== 'string' ||
      (parsed.action !== 'approve' && parsed.action !== 'reject') ||
      typeof parsed.exp !== 'number'
    ) {
      return { valid: false, error: 'Malformed review token.' };
    }

    if (Date.now() > parsed.exp) {
      return {
        valid: false,
        error: 'This review link has expired (links are valid for 7 days). Please review the application in the admin dashboard.',
      };
    }

    return {
      valid: true,
      payload: {
        profileId: parsed.profileId,
        action: parsed.action,
        exp: parsed.exp,
      },
    };
  } catch {
    return { valid: false, error: 'Invalid review link.' };
  }
}
