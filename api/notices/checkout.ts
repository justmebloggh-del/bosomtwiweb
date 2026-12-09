// Vercel Edge Function (same runtime as middleware.ts). Logic: src/lib/server/noticeHandlers.ts
import { handleCheckout } from '../../src/lib/server/noticeHandlers';

export const config = { runtime: 'edge' };
export default function handler(request: Request): Promise<Response> {
  return handleCheckout(request);
}
