// Run once:  node scripts/generate-vapid.mjs
// Prints the three values to put in Vercel (Project > Settings > Environment Variables).
// The private key must stay secret: never commit it and never give it a VITE_ prefix.
import { webcrypto as crypto } from 'node:crypto';

const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const jwk = await crypto.subtle.exportKey('jwk', privateKey);
const raw = Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url');

console.log('VAPID_PUBLIC_KEY=' + raw);
console.log('VITE_VAPID_PUBLIC_KEY=' + raw + '   # same value; the browser needs it to subscribe');
console.log('VAPID_PRIVATE_KEY=' + jwk.d + '   # SECRET');
console.log('VAPID_SUBJECT=mailto:admin@bosomtwiweb.com');
