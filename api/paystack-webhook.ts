// Vercel Edge Function (same runtime as middleware.ts). Logic: src/lib/server/noticeHandlers.ts
import { handleWebhook } from '../src/lib/server/noticeHandlers';

export const config = { runtime: 'edge' };
export default function handler(request: Request): Promise<Response> {
  return handleWebhook(request);
}
