// Paystack API wrapper. EVERYTHING Paystack-specific lives in this one file so
// it can be checked against Paystack's current docs in one sitting.
//
// NOT VERIFIED AGAINST THE CURRENT DOCS: when this was written the Paystack docs
// site refused automated access (HTTP 403), so the endpoints, field names and the
// webhook signature scheme below come from Paystack's long-standing public API,
// not from a fresh read of the Ghana mobile money page. Items to confirm are
// marked CHECK-DOCS. Edge-safe: Web fetch + Web Crypto only, no Node APIs.
//
//   https://paystack.com/docs/v2/gh/payments/channels/mobile-money
//   https://paystack.com/docs/api/transaction/
//   https://paystack.com/docs/payments/webhooks/

const API = 'https://api.paystack.co';

export function paystackSecret(): string {
  const key = (typeof process !== 'undefined' && process.env && process.env.PAYSTACK_SECRET_KEY) || '';
  return key;
}

export interface InitResult { authorizationUrl: string; reference: string }

// Hosted checkout restricted to mobile money. The payer picks MTN / Telecel /
// AirtelTigo and approves the prompt on their phone, so no phone numbers or
// card data pass through our code.
// CHECK-DOCS: `channels: ['mobile_money']` on Initialize Transaction, currency 'GHS',
// and that `amount` is in pesewas (1 GHS = 100 pesewas).
export async function initializeTransaction(p: {
  email: string; amountPesewas: number; reference: string; callbackUrl: string; metadata: Record<string, unknown>;
}): Promise<InitResult> {
  const res = await fetch(`${API}/transaction/initialize`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${paystackSecret()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: p.email,
      amount: p.amountPesewas,
      currency: 'GHS',
      reference: p.reference,
      callback_url: p.callbackUrl,
      channels: ['mobile_money'],
      metadata: p.metadata,
    }),
  });
  const json: any = await res.json().catch(() => null);
  if (!res.ok || !json?.status || !json?.data?.authorization_url) {
    throw new Error(json?.message || `Paystack initialize failed (${res.status})`);
  }
  return { authorizationUrl: json.data.authorization_url, reference: json.data.reference || p.reference };
}

export interface VerifyResult { status: string; amount: number; currency: string; reference: string }

// Server-to-server check of a payment. CHECK-DOCS: GET /transaction/verify/:reference
// returns data.status ('success' | 'failed' | 'abandoned' | ...), data.amount, data.currency.
export async function verifyTransaction(reference: string): Promise<VerifyResult | null> {
  const res = await fetch(`${API}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${paystackSecret()}` },
  });
  const json: any = await res.json().catch(() => null);
  if (!res.ok || !json?.status || !json?.data) return null;
  const d = json.data;
  return { status: String(d.status), amount: Number(d.amount), currency: String(d.currency), reference: String(d.reference) };
}

// Webhook authenticity. CHECK-DOCS: Paystack sends the header `x-paystack-signature`,
// the HMAC-SHA512 (hex) of the RAW request body, keyed with the secret key.
export async function isValidWebhookSignature(rawBody: string, signature: string | null): Promise<boolean> {
  const secret = paystackSecret();
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(mac)).map(b => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== signature.length) return false;
  let diff = 0; // constant-time compare
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
