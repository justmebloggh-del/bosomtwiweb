// Vercel Edge Function (same runtime as middleware.ts). Logic: src/lib/server/summaryHandlers.ts
import { handleSummarize } from '../src/lib/server/summaryHandlers';

export const config = { runtime: 'edge' };
export default function handler(request: Request): Promise<Response> {
  return handleSummarize(request);
}
