import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { PaymentOrder, StudioPlanConfig } from '../types/studio';

function tlv(tag: string, value: string): string {
  const len = Buffer.byteLength(value, 'utf8').toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Compute EMVCo CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) uppercase 4-hex checksum.
 */
function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  const buf = Buffer.from(payload, 'utf8');
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildKhqrPayload(input: {
  referenceCode: string;
  amountUsd: number;
  billLabel: string;
}): {
  khqrString: string;
  khqrMd5: string;
  amountKhr: number;
} {
  const merchantAccount =
    (process.env.KHQR_MERCHANT_ID || '').trim() || 'kiriaistudio@abaa';
  const merchantName =
    ((process.env.KHQR_MERCHANT_NAME || '').trim() || 'Kiri AI Studio').slice(0, 25);
  const merchantCity =
    ((process.env.KHQR_MERCHANT_CITY || '').trim() || 'Phnom Penh').slice(0, 15);

  const formattedAmount = input.amountUsd.toFixed(2);
  const amountKhr = Math.round(input.amountUsd * 4100);

  // EMVCo Tag 29: Bakong Individual / Merchant Account Identifier
  const merchantInfo = tlv('00', merchantAccount);
  // EMVCo Tag 62: Additional Data (Bill Number & Reference Label)
  const additionalData =
    tlv('01', input.referenceCode.slice(0, 25)) +
    tlv('05', input.billLabel.slice(0, 25));

  const body =
    tlv('00', '01') + // Payload Format Indicator
    tlv('01', '12') + // Dynamic QR
    tlv('29', merchantInfo) +
    tlv('52', '5999') + // MCC
    tlv('53', '840') + // USD (ISO 4217 numeric 840)
    tlv('54', formattedAmount) +
    tlv('58', 'KH') +
    tlv('59', merchantName) +
    tlv('60', merchantCity) +
    tlv('62', additionalData) +
    '6304';

  const crc = crc16Ccitt(body);
  const khqrString = `${body}${crc}`;
  const khqrMd5 = crypto.createHash('md5').update(khqrString, 'utf8').digest('hex');

  return { khqrString, khqrMd5, amountKhr };
}

export async function renderKhqrSvg(khqrString: string): Promise<string> {
  return QRCode.toString(khqrString, {
    type: 'svg',
    margin: 2,
    width: 240,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B0D12',
      light: '#FFFFFF',
    },
  });
}

export function resolveOrderPackage(
  planId: PaymentOrder['planId'],
  plans: StudioPlanConfig[]
): { amountUsd: number; creditsAdded: number; label: string } | null {
  if (planId === 'credits_500') {
    return { amountUsd: 5, creditsAdded: 500, label: 'Kiri +500 Credits' };
  }
  if (planId === 'credits_2000') {
    return { amountUsd: 15, creditsAdded: 2000, label: 'Kiri +2000 Credits' };
  }
  if (planId === 'pro' || planId === 'business') {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return null;
    return {
      amountUsd: plan.monthlyPriceUsd,
      creditsAdded: plan.monthlyCredits,
      label: `Kiri ${plan.name}`,
    };
  }
  return null;
}

export function isKhqrWebhookConfigured(): boolean {
  return Boolean((process.env.KHQR_WEBHOOK_SECRET || '').trim());
}

/**
 * Verify inbound KHQR Webhook HMAC-SHA256 signature and timestamp replay window (<= 300s).
 * Expected headers:
 *   X-KHQR-Signature: hex HMAC-SHA256 of `${timestamp}.${rawBody}` (or rawBody if timestamp absent)
 *   X-KHQR-Timestamp: unix seconds or ms
 */
export function verifyKhqrWebhookSignature(input: {
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
}): { ok: boolean; statusCode: number; error?: string } {
  const secret = (process.env.KHQR_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      ok: false,
      statusCode: 503,
      error: 'KHQR_WEBHOOK_SECRET is not configured on the server.',
    };
  }

  const sigRaw = (input.signatureHeader || '').trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(sigRaw)) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Missing or malformed X-KHQR-Signature header.',
    };
  }

  const tsRaw = (input.timestampHeader || '').trim();
  if (!tsRaw) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Missing X-KHQR-Timestamp header.',
    };
  }

  const tsNum = Number(tsRaw);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid X-KHQR-Timestamp header.',
    };
  }

  const tsSeconds = tsNum > 1e12 ? Math.floor(tsNum / 1000) : Math.floor(tsNum);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > 300) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Expired KHQR webhook timestamp.',
    };
  }

  const signedPayload = `${tsRaw}.${input.rawBody}`;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const actualBuf = Buffer.from(sigRaw.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid KHQR webhook HMAC signature.',
    };
  }

  return { ok: true, statusCode: 200 };
}
