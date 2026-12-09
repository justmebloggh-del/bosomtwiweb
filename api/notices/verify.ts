// Vercel Edge Function (same runtime as middleware.ts). Logic: src/lib/server/noticeHandlers.ts
import { handleVerify } from '../../src/lib/server/noticeHandlers';

export const config = { runtime: 'edge' };
export default function handler(request: Request): Promise<Response> {
  return handleVerify(request);
}
